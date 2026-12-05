import { Context } from '../types';

export interface HlsSegment {
  data: Buffer;
  contentType: string;
}

export type HlsSegmentFetcher = (ctx: Context, url: URL, headers: Record<string, string>) => Promise<HlsSegment | undefined>;

export interface HlsSegmentCacheOptions {
  maxBytes: number;
  ttl: number;
  prefetchCount: number;
  maxPlaylistSegments: number;
}

interface CacheEntry {
  segment: HlsSegment;
  expires: number;
}

interface Successors {
  urls: URL[];
  headers: Record<string, string>;
}

const defaultOptions: HlsSegmentCacheOptions = {
  maxBytes: 150 * 1024 * 1024,
  ttl: 300000, // 5m
  prefetchCount: 3,
  maxPlaylistSegments: 50000,
};

/**
 * Keeps relayed HLS segments in memory and fetches the next segments of a playlist before the player asks for them.
 * Hosters refusing requests at random then cost a retry in the background instead of a stall in playback.
 */
export class HlsSegmentCache {
  private readonly fetchSegment: HlsSegmentFetcher;
  private readonly options: HlsSegmentCacheOptions;

  // Map keeps insertion order, re-inserting on access makes the first entry the least recently used one
  private readonly entries = new Map<string, CacheEntry>();
  private readonly inFlight = new Map<string, Promise<HlsSegment | undefined>>();
  private readonly successors = new Map<string, Successors>();
  private bytes = 0;

  public constructor(fetchSegment: HlsSegmentFetcher, options: Partial<HlsSegmentCacheOptions> = {}) {
    this.fetchSegment = fetchSegment;
    this.options = { ...defaultOptions, ...options };
  }

  /**
   * Remembers the playback order of a media playlist, so requesting a segment can prefetch the following ones.
   */
  public rememberPlaylist(segmentUrls: URL[], headers: Record<string, string>): void {
    segmentUrls.forEach((url, index) => {
      this.successors.delete(url.href);
      this.successors.set(url.href, { urls: segmentUrls.slice(index + 1, index + 1 + this.options.prefetchCount), headers });
    });

    for (const key of this.successors.keys()) {
      if (this.successors.size <= this.options.maxPlaylistSegments) {
        break;
      }
      this.successors.delete(key);
    }
  }

  public async get(ctx: Context, url: URL, headers: Record<string, string>): Promise<HlsSegment | undefined> {
    const segment = this.load(ctx, url, headers);

    const successors = this.successors.get(url.href);
    successors?.urls.forEach(nextUrl => void this.load(ctx, nextUrl, successors.headers));

    return segment;
  }

  private load(ctx: Context, url: URL, headers: Record<string, string>): Promise<HlsSegment | undefined> {
    const key = url.href;

    const entry = this.entries.get(key);
    if (entry) {
      this.entries.delete(key);
      if (entry.expires >= Date.now()) {
        this.entries.set(key, entry);
        return Promise.resolve(entry.segment);
      }
      this.bytes -= entry.segment.data.length;
    }

    let pending = this.inFlight.get(key);
    if (!pending) {
      pending = this.fetchSegment(ctx, url, headers)
        .catch(() => undefined)
        .then((segment) => {
          this.inFlight.delete(key);
          if (segment) {
            this.store(key, segment);
          }

          return segment;
        });
      this.inFlight.set(key, pending);
    }

    return pending;
  }

  private store(key: string, segment: HlsSegment): void {
    if (segment.data.length > this.options.maxBytes) {
      return;
    }

    this.entries.set(key, { segment, expires: Date.now() + this.options.ttl });
    this.bytes += segment.data.length;

    for (const [oldKey, oldEntry] of this.entries) {
      if (this.bytes <= this.options.maxBytes) {
        break;
      }
      this.entries.delete(oldKey);
      this.bytes -= oldEntry.segment.data.length;
    }
  }
}
