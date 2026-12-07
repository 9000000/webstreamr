import { Agent as HttpAgent } from 'node:http';
import { Agent as HttpsAgent } from 'node:https';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import axios, { AxiosInstance, AxiosResponse } from 'axios';
import { Request, Response, Router } from 'express';
import winston from 'winston';
import { Context } from '../types';
import {
  cachedLookup,
  contextFromRequestAndResponse,
  HLS_SEGMENT_SNIFF_LENGTH,
  HlsProxyTarget,
  isHlsSegmentDisguised,
  listHlsSegmentUrls,
  parseHlsProxyToken,
  rewriteHlsPlaylist,
  stripHlsSegmentDisguise,
} from '../utils';

const MAX_ATTEMPTS = 5;
const RETRY_DELAY = 250;
const TIMEOUT = 20000;

// Hosters throttle every connection to a few Mbps, often barely above the bitrate of the video. Fetching the next segments
// while the current one is still downloading adds up the bandwidth of several connections, so playback stays ahead.
const PREFETCH_COUNT = 2;
const PREFETCH_TTL = 120000;
const MAX_PREFETCHED_SEGMENTS = 12;
const MAX_KNOWN_SEGMENTS = 50000;

interface Segment {
  data: Buffer;
  contentType: string;
}

interface PrefetchEntry {
  promise: Promise<Segment | undefined>;
  expires: number;
}

/**
 * Relays HLS streams of hosters which players on some devices cannot play directly:
 * required request headers are added, randomly refused requests are retried and disguised segments are unwrapped.
 * Segments are passed through while they download and the following ones are prefetched in parallel.
 */
export class HlsProxyController {
  public readonly router: Router;

  private readonly logger: winston.Logger;
  private readonly axios: AxiosInstance;

  // segment URL -> the segment after it, learned from relayed media playlists
  private readonly nextSegments = new Map<string, HlsProxyTarget>();
  private readonly prefetched = new Map<string, PrefetchEntry>();

  public constructor(logger: winston.Logger) {
    this.router = Router();

    this.logger = logger;
    this.axios = axios.create({
      httpAgent: new HttpAgent({ keepAlive: true, lookup: cachedLookup }),
      httpsAgent: new HttpsAgent({ keepAlive: true, lookup: cachedLookup }),
      timeout: TIMEOUT,
      validateStatus: () => true,
    });

    this.router.get('/hls/:token/:signature/playlist.m3u8', this.playlist.bind(this));
    this.router.get('/hls/:token/:signature/segment.ts', this.segment.bind(this));
    this.router.get('/hls/:token/:signature/subtitle.vtt', this.subtitle.bind(this));
  }

  private async playlist(req: Request, res: Response) {
    const target = parseHlsProxyToken(req.params['token'] as string, req.params['signature'] as string);
    if (!target) {
      res.status(403).send('Invalid signature');
      return;
    }

    const ctx = contextFromRequestAndResponse(req, res);

    const response = await this.fetchWithRetry(ctx, target.url, target.headers, 'text', this.abortOnClose(res).signal);
    if (!response) {
      res.status(502).send('Upstream unavailable');
      return;
    }

    const content = response.data as string;
    const playlistUrl = new URL(response.request?.res?.responseUrl ?? target.url.href);
    this.rememberSegmentOrder(listHlsSegmentUrls(content, playlistUrl), target.headers);

    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.setHeader('Cache-Control', 'no-cache');
    res.send(rewriteHlsPlaylist(content, playlistUrl, ctx.hostUrl, target.headers));
  };

  /** Subtitle files of hosters which need headers that players cannot send, e.g. a Referer. */
  private async subtitle(req: Request, res: Response) {
    const target = parseHlsProxyToken(req.params['token'] as string, req.params['signature'] as string);
    if (!target) {
      res.status(403).send('Invalid signature');
      return;
    }

    const ctx = contextFromRequestAndResponse(req, res);

    const response = await this.fetchWithRetry(ctx, target.url, target.headers, 'text', this.abortOnClose(res).signal);
    if (!response) {
      res.status(502).send('Upstream unavailable');
      return;
    }

    res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(response.data as string);
  };

  private async segment(req: Request, res: Response) {
    const target = parseHlsProxyToken(req.params['token'] as string, req.params['signature'] as string);
    if (!target) {
      res.status(403).send('Invalid signature');
      return;
    }

    const ctx = contextFromRequestAndResponse(req, res);

    this.prefetchFollowing(ctx, target);

    const prefetched = await this.takePrefetched(target.url.href);
    if (prefetched) {
      this.sendSegment(res, prefetched);
      return;
    }

    const response = await this.fetchWithRetry(ctx, target.url, target.headers, 'stream', this.abortOnClose(res).signal);
    if (!response) {
      if (!res.headersSent && !res.destroyed) {
        res.status(502).send('Upstream unavailable');
      }
      return;
    }

    try {
      await pipeline(response.data as Readable, this.createSegmentPassThrough(res, response.headers['content-type']), res);
    } catch (error) {
      // the player went away (e.g. seeking) or the hoster dropped the connection, the player requests the segment again
      this.logger.info(`HLS relay stream ended early for ${target.url}: ${error}`, ctx);
    }
  };

  /** Sets the headers from the first bytes and passes the segment through, disguised segments are unwrapped as a whole. */
  private createSegmentPassThrough(res: Response, upstreamContentType: unknown): Transform {
    let head: Buffer | undefined = Buffer.alloc(0);
    let disguisedParts: Buffer[] | undefined;

    const setHeaders = (segment: Segment) => {
      res.setHeader('Content-Type', segment.contentType);
      res.setHeader('Cache-Control', 'public, max-age=3600');
    };

    return new Transform({
      transform: (chunk: Buffer, _encoding, callback) => {
        if (disguisedParts) {
          disguisedParts.push(chunk);
          callback();
          return;
        }

        if (head === undefined) {
          callback(null, chunk);
          return;
        }

        head = Buffer.concat([head, chunk]);
        if (head.length < HLS_SEGMENT_SNIFF_LENGTH) {
          callback();
          return;
        }

        if (isHlsSegmentDisguised(head)) {
          disguisedParts = [head];
          head = undefined;
          callback();
          return;
        }

        const data = head;
        head = undefined;
        setHeaders(this.toSegment(data, upstreamContentType));
        callback(null, data);
      },
      flush: (callback) => {
        const data = disguisedParts ? Buffer.concat(disguisedParts) : head;
        if (data === undefined) {
          callback();
          return;
        }

        const segment = this.toSegment(data, upstreamContentType);
        setHeaders(segment);
        callback(null, segment.data);
      },
    });
  }

  private toSegment(data: Buffer, upstreamContentType: unknown): Segment {
    const stripped = stripHlsSegmentDisguise(data);
    if (stripped[0] === 0x47) {
      return { data: stripped, contentType: 'video/mp2t' };
    }

    // fragmented MP4 segments start with a box like "moof", hosters serve them as images too
    if (['moof', 'ftyp', 'styp', 'sidx'].includes(stripped.subarray(4, 8).toString('latin1'))) {
      return { data: stripped, contentType: 'video/mp4' };
    }

    return { data: stripped, contentType: `${upstreamContentType ?? 'application/octet-stream'}` };
  }

  private sendSegment(res: Response, segment: Segment) {
    res.setHeader('Content-Type', segment.contentType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(segment.data);
  }

  private rememberSegmentOrder(segmentUrls: URL[], headers: Record<string, string>) {
    for (let i = 0; i < segmentUrls.length - 1; i++) {
      const href = (segmentUrls[i] as URL).href;
      // re-insert so recently relayed playlists are evicted last
      this.nextSegments.delete(href);
      this.nextSegments.set(href, { url: segmentUrls[i + 1] as URL, headers });
    }

    for (const href of this.nextSegments.keys()) {
      if (this.nextSegments.size <= MAX_KNOWN_SEGMENTS) {
        break;
      }
      this.nextSegments.delete(href);
    }
  }

  private prefetchFollowing(ctx: Context, target: HlsProxyTarget) {
    const now = Date.now();
    for (const [href, entry] of this.prefetched) {
      if (entry.expires < now) {
        this.prefetched.delete(href);
      }
    }

    let next = this.nextSegments.get(target.url.href);
    for (let i = 0; i < PREFETCH_COUNT && next && this.prefetched.size < MAX_PREFETCHED_SEGMENTS; i++) {
      if (!this.prefetched.has(next.url.href)) {
        this.prefetched.set(next.url.href, { promise: this.prefetch(ctx, next), expires: now + PREFETCH_TTL });
      }
      next = this.nextSegments.get(next.url.href);
    }
  }

  private async prefetch(ctx: Context, target: HlsProxyTarget): Promise<Segment | undefined> {
    const response = await this.fetchWithRetry(ctx, target.url, target.headers, 'arraybuffer', new AbortController().signal);

    return response ? this.toSegment(Buffer.from(response.data as ArrayBuffer), response.headers['content-type']) : undefined;
  }

  /** Waits for a prefetch of the segment, also one still downloading, so it is not fetched twice. */
  private async takePrefetched(href: string): Promise<Segment | undefined> {
    const entry = this.prefetched.get(href);
    if (!entry) {
      return undefined;
    }

    this.prefetched.delete(href);

    return await entry.promise;
  }

  private abortOnClose(res: Response): AbortController {
    const abortController = new AbortController();
    // stop fetching (and retrying) when the player went away, e.g. after seeking
    res.on('close', () => {
      if (!res.writableFinished) {
        abortController.abort();
      }
    });

    return abortController;
  }

  private async fetchWithRetry(ctx: Context, url: URL, headers: Record<string, string>, responseType: 'text' | 'arraybuffer' | 'stream', signal: AbortSignal): Promise<AxiosResponse | undefined> {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        const response = await this.axios.get(url.href, { headers, responseType, signal });
        if (response.status >= 200 && response.status < 300) {
          return response;
        }

        if (responseType === 'stream') {
          (response.data as Readable).destroy();
        }

        this.logger.info(`HLS relay got ${response.status} for ${url} (attempt ${attempt})`, ctx);

        // 4xx other than refusals will not change on retry
        if (response.status >= 400 && response.status < 500 && ![403, 408, 429].includes(response.status)) {
          return undefined;
        }
      } catch (error) {
        if (signal.aborted) {
          return undefined;
        }

        this.logger.info(`HLS relay error ${error} for ${url} (attempt ${attempt})`, ctx);
      }

      await new Promise(resolve => setTimeout(resolve, RETRY_DELAY * attempt));
    }

    return undefined;
  };
}
