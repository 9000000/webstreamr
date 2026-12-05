import { createTestContext } from '../test';
import { HlsSegment, HlsSegmentCache } from './hls-segment-cache';

const ctx = createTestContext();
const headers = { Referer: 'https://hoster.example/' };
const urls = Array.from({ length: 6 }, (_, i) => new URL(`https://cdn.example/seg${i}.ts`));
const segment = (size: number): HlsSegment => ({ data: Buffer.alloc(size), contentType: 'video/mp2t' });
const flush = () => new Promise(resolve => setImmediate(resolve));

describe('HlsSegmentCache', () => {
  test('fetches the requested segment and prefetches the following ones', async () => {
    const fetchSegment = jest.fn().mockImplementation(async () => segment(10));
    const cache = new HlsSegmentCache(fetchSegment, { prefetchCount: 2 });
    cache.rememberPlaylist(urls, headers);

    expect(await cache.get(ctx, urls[0] as URL, headers)).toStrictEqual(segment(10));
    await flush();
    expect(fetchSegment.mock.calls.map(call => (call[1] as URL).href)).toStrictEqual([urls[0], urls[1], urls[2]].map(url => url?.href));
    expect(fetchSegment).toHaveBeenCalledWith(ctx, urls[1], headers);

    // prefetched segments are served from memory, only the next missing one is fetched
    await cache.get(ctx, urls[1] as URL, headers);
    await flush();
    expect(fetchSegment).toHaveBeenCalledTimes(4);
    expect(fetchSegment).toHaveBeenLastCalledWith(ctx, urls[3], headers);
  });

  test('shares requests for a segment which is still being fetched', async () => {
    let resolveFetch: (value: HlsSegment) => void = () => undefined;
    const fetchSegment = jest.fn().mockImplementation(() => new Promise((resolve) => {
      resolveFetch = resolve;
    }));
    const cache = new HlsSegmentCache(fetchSegment);

    const first = cache.get(ctx, urls[0] as URL, headers);
    const second = cache.get(ctx, urls[0] as URL, headers);
    resolveFetch(segment(5));

    expect(await first).toStrictEqual(segment(5));
    expect(await second).toStrictEqual(segment(5));
    expect(fetchSegment).toHaveBeenCalledTimes(1);
  });

  test('does not cache failures', async () => {
    const fetchSegment = jest.fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue(segment(5));
    const cache = new HlsSegmentCache(fetchSegment);

    expect(await cache.get(ctx, urls[0] as URL, headers)).toBeUndefined();
    expect(await cache.get(ctx, urls[0] as URL, headers)).toBeUndefined();
    expect(await cache.get(ctx, urls[0] as URL, headers)).toStrictEqual(segment(5));
    expect(fetchSegment).toHaveBeenCalledTimes(3);
  });

  test('fetches again after the segment expired', async () => {
    const fetchSegment = jest.fn().mockImplementation(async () => segment(5));
    const cache = new HlsSegmentCache(fetchSegment, { ttl: 1000 });

    await cache.get(ctx, urls[0] as URL, headers);
    await cache.get(ctx, urls[0] as URL, headers);
    expect(fetchSegment).toHaveBeenCalledTimes(1);

    jest.spyOn(Date, 'now').mockImplementation(() => 639837296000 + 1001);
    await cache.get(ctx, urls[0] as URL, headers);
    expect(fetchSegment).toHaveBeenCalledTimes(2);
  });

  test('drops least recently used segments beyond the size limit and never keeps oversized ones', async () => {
    const fetchSegment = jest.fn().mockImplementation(async (_ctx, url: URL) => segment(url.href.endsWith('seg5.ts') ? 31 : 10));
    const cache = new HlsSegmentCache(fetchSegment, { maxBytes: 30 });

    await cache.get(ctx, urls[0] as URL, headers);
    await cache.get(ctx, urls[1] as URL, headers);
    await cache.get(ctx, urls[2] as URL, headers);
    await cache.get(ctx, urls[0] as URL, headers); // seg0 is now the most recently used
    await cache.get(ctx, urls[3] as URL, headers); // evicts seg1
    expect(fetchSegment).toHaveBeenCalledTimes(4);

    await cache.get(ctx, urls[0] as URL, headers);
    await cache.get(ctx, urls[1] as URL, headers);
    expect(fetchSegment).toHaveBeenCalledTimes(5);

    await cache.get(ctx, urls[5] as URL, headers);
    await cache.get(ctx, urls[5] as URL, headers);
    expect(fetchSegment).toHaveBeenCalledTimes(7);
  });

  test('forgets the oldest playlist segments beyond the limit', async () => {
    const fetchSegment = jest.fn().mockImplementation(async () => segment(1));
    const cache = new HlsSegmentCache(fetchSegment, { maxPlaylistSegments: 3, prefetchCount: 1 });
    cache.rememberPlaylist(urls, headers);

    await cache.get(ctx, urls[0] as URL, headers);
    await flush();
    expect(fetchSegment).toHaveBeenCalledTimes(1);

    await cache.get(ctx, urls[3] as URL, headers);
    await flush();
    expect(fetchSegment).toHaveBeenLastCalledWith(ctx, urls[4], headers);
  });
});
