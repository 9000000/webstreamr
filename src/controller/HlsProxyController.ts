import { Agent as HttpAgent } from 'node:http';
import { Agent as HttpsAgent } from 'node:https';
import axios, { AxiosInstance, AxiosResponse } from 'axios';
import { Request, Response, Router } from 'express';
import winston from 'winston';
import { Context } from '../types';
import { cachedLookup, contextFromRequestAndResponse, HlsSegment, HlsSegmentCache, listHlsMediaSegments, parseHlsProxyToken, rewriteHlsPlaylist, stripHlsSegmentDisguise } from '../utils';

const MAX_ATTEMPTS = 5;
const RETRY_DELAY = 250;
const TIMEOUT = 20000;

/**
 * Relays HLS streams of hosters which players on some devices cannot play directly:
 * required request headers are added, randomly refused requests are retried and disguised segments are unwrapped.
 * Upcoming segments are fetched ahead, so retries happen before the player needs the segment.
 */
export class HlsProxyController {
  public readonly router: Router;

  private readonly logger: winston.Logger;
  private readonly axios: AxiosInstance;
  private readonly segmentCache: HlsSegmentCache;

  public constructor(logger: winston.Logger) {
    this.router = Router();

    this.logger = logger;
    this.axios = axios.create({
      httpAgent: new HttpAgent({ keepAlive: true, lookup: cachedLookup }),
      httpsAgent: new HttpsAgent({ keepAlive: true, lookup: cachedLookup }),
      timeout: TIMEOUT,
      validateStatus: () => true,
    });
    this.segmentCache = new HlsSegmentCache(this.fetchSegment.bind(this));

    this.router.get('/hls/:token/:signature/playlist.m3u8', this.playlist.bind(this));
    this.router.get('/hls/:token/:signature/segment.ts', this.segment.bind(this));
  }

  private async playlist(req: Request, res: Response) {
    const target = parseHlsProxyToken(req.params['token'] as string, req.params['signature'] as string);
    if (!target) {
      res.status(403).send('Invalid signature');
      return;
    }

    const ctx = contextFromRequestAndResponse(req, res);

    const response = await this.fetchWithRetry(ctx, target.url, target.headers, 'text', res);
    if (!response) {
      res.status(502).send('Upstream unavailable');
      return;
    }

    const playlistUrl = new URL(response.request?.res?.responseUrl ?? target.url.href);
    this.segmentCache.rememberPlaylist(listHlsMediaSegments(response.data as string, playlistUrl), target.headers);

    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.setHeader('Cache-Control', 'no-cache');
    res.send(rewriteHlsPlaylist(response.data as string, playlistUrl, ctx.hostUrl, target.headers));
  };

  private async segment(req: Request, res: Response) {
    const target = parseHlsProxyToken(req.params['token'] as string, req.params['signature'] as string);
    if (!target) {
      res.status(403).send('Invalid signature');
      return;
    }

    const segment = await this.segmentCache.get(contextFromRequestAndResponse(req, res), target.url, target.headers);
    // the player may have gone away meanwhile, e.g. after seeking
    if (res.destroyed) {
      return;
    }

    if (!segment) {
      res.status(502).send('Upstream unavailable');
      return;
    }

    res.setHeader('Content-Type', segment.contentType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(segment.data);
  };

  // shared by the requesting player and prefetching, so it is not aborted when the player goes away
  private async fetchSegment(ctx: Context, url: URL, headers: Record<string, string>): Promise<HlsSegment | undefined> {
    const response = await this.fetchWithRetry(ctx, url, headers, 'arraybuffer');
    if (!response) {
      return undefined;
    }

    const data = stripHlsSegmentDisguise(Buffer.from(response.data as ArrayBuffer));
    const isTransportStream = data[0] === 0x47;

    return { data, contentType: isTransportStream ? 'video/mp2t' : `${response.headers['content-type'] ?? 'application/octet-stream'}` };
  };

  private async fetchWithRetry(ctx: Context, url: URL, headers: Record<string, string>, responseType: 'text' | 'arraybuffer', res?: Response): Promise<AxiosResponse | undefined> {
    const abortController = new AbortController();
    // stop fetching (and retrying) when the player went away, e.g. after seeking
    res?.on('close', () => {
      if (!res.writableFinished) {
        abortController.abort();
      }
    });

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        const response = await this.axios.get(url.href, { headers, responseType, signal: abortController.signal });
        if (response.status >= 200 && response.status < 300) {
          return response;
        }

        this.logger.info(`HLS relay got ${response.status} for ${url} (attempt ${attempt})`, ctx);

        // 4xx other than refusals will not change on retry
        if (response.status >= 400 && response.status < 500 && ![403, 408, 429].includes(response.status)) {
          return undefined;
        }
      } catch (error) {
        if (abortController.signal.aborted) {
          return undefined;
        }

        this.logger.info(`HLS relay error ${error} for ${url} (attempt ${attempt})`, ctx);
      }

      await new Promise(resolve => setTimeout(resolve, RETRY_DELAY * attempt));
    }

    return undefined;
  };
}
