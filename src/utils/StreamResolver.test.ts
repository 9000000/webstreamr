import { ContentType } from 'stremio-addon-sdk';
import winston from 'winston';
import { BlockedError, HttpError, NotFoundError, QueueIsFullError, TimeoutError, TooManyRequestsError, TooManyTimeoutsError } from '../error';
import { createExtractors, Extractor, ExtractorRegistry } from '../extractor';
import { HubCloud } from '../extractor/HubCloud';
import { RgShows as RgShowsExtractor } from '../extractor/RgShows';
import { VidSrc as VidSrcExtractor } from '../extractor/VidSrc';
import { VixSrc as VixSrcExtractor } from '../extractor/VixSrc';
import { Source, SourceResult } from '../source';
import { FourKHDHub } from '../source/FourKHDHub';
import { MeineCloud } from '../source/MeineCloud';
import { MostraGuarda } from '../source/MostraGuarda';
import { RgShows } from '../source/RgShows';
import { VidSrc } from '../source/VidSrc';
import { VixSrc } from '../source/VixSrc';
import { createTestContext } from '../test';
import { BlockedReason, CountryCode, Format, Meta, UrlResult } from '../types';
import { FetcherMock } from './FetcherMock';
import { ImdbId, TmdbId } from './id';
import { StreamResolver } from './StreamResolver';

const logger = winston.createLogger({ transports: [new winston.transports.Console({ level: 'nope' })] });
const fetcher = new FetcherMock(`${__dirname}/__fixtures__/StreamResolver`);
const ctx = createTestContext({ de: 'on', it: 'on' });

const fourKhdHub = new FourKHDHub(fetcher);
const meineCloud = new MeineCloud(fetcher);
const mostraGuarda = new MostraGuarda(fetcher);
const vidSrc = new VidSrc();

describe('resolve', () => {
  test('returns info as stream if no sources were configured', async () => {
    const streamResolver = new StreamResolver(logger, new ExtractorRegistry(logger, createExtractors(fetcher)));

    const streams = await streamResolver.resolve(ctx, [], 'movie', new ImdbId('tt123456789', undefined, undefined));

    expect(streams).toMatchSnapshot();
  });

  test('returns source errors as stream', async () => {
    const fetcherSpy = jest.spyOn(fetcher, 'text').mockRejectedValue('ups, an error occurred.');
    const streamResolver = new StreamResolver(logger, new ExtractorRegistry(logger, createExtractors(fetcher)));

    const streams = await streamResolver.resolve(ctx, [meineCloud], 'movie', new ImdbId('tt123456789', undefined, undefined));
    expect(streams).toMatchSnapshot();

    const streamsWithShowErrors = await streamResolver.resolve({ ...ctx, config: { ...ctx.config, showErrors: 'on' } }, [meineCloud], 'movie', new ImdbId('tt123456789', undefined, undefined));
    expect(streamsWithShowErrors).toMatchSnapshot();

    fetcherSpy.mockRestore();
  });

  test('returns empty array if no source found anything', async () => {
    const streamResolver = new StreamResolver(logger, new ExtractorRegistry(logger, createExtractors(fetcher)));

    const streams = await streamResolver.resolve(ctx, [meineCloud, mostraGuarda], 'movie', new ImdbId('tt12345678', undefined, undefined));

    expect(streams).toMatchSnapshot();
  });

  test('returns empty array if no source supported the type', async () => {
    const streamResolver = new StreamResolver(logger, new ExtractorRegistry(logger, createExtractors(fetcher)));

    const streams = await streamResolver.resolve(ctx, [meineCloud, mostraGuarda], 'series', new ImdbId('tt12345678', 1, 1));

    expect(streams).toMatchSnapshot();
  });

  test('returns sorted results', async () => {
    const streamResolver = new StreamResolver(logger, new ExtractorRegistry(logger, createExtractors(fetcher)));

    const streams = await streamResolver.resolve(ctx, [meineCloud, mostraGuarda], 'movie', new ImdbId('tt29141112', undefined, undefined));
    expect(streams.ttl).not.toBeUndefined();
    expect(streams.streams).toMatchSnapshot();

    const streamsWithExternalUrls = await streamResolver.resolve({ ...ctx, config: { ...ctx.config, includeExternalUrls: 'on' } }, [meineCloud, mostraGuarda], 'movie', new ImdbId('tt29141112', undefined, undefined));
    expect(streamsWithExternalUrls.ttl).not.toBeUndefined();
    expect(streamsWithExternalUrls.streams).toMatchSnapshot();
  });

  test('skips fallback sources if possible', async () => {
    const streamResolver = new StreamResolver(logger, new ExtractorRegistry(logger, [new HubCloud(fetcher), new VidSrcExtractor(fetcher, ['vidsrc-embed.ru'])]));

    const streams = await streamResolver.resolve(createTestContext(), [fourKhdHub, vidSrc], 'movie', new TmdbId(812583, undefined, undefined));
    expect(streams.streams).toMatchSnapshot();
  });

  test('keeps fallback sources if needed', async () => {
    const streamResolver = new StreamResolver(logger, new ExtractorRegistry(logger, [new HubCloud(fetcher), new VidSrcExtractor(fetcher, ['vidsrc-embed.ru'])]));

    const streams = await streamResolver.resolve(createTestContext(), [vidSrc], 'movie', new TmdbId(812583, undefined, undefined));
    expect(streams.streams).toMatchSnapshot();
  });

  test('uses priority for sorting', async () => {
    const streamResolver = new StreamResolver(logger, new ExtractorRegistry(logger, [new RgShowsExtractor(fetcher), new VixSrcExtractor(fetcher)]));

    const streams = await streamResolver.resolve(createTestContext(), [new RgShows(fetcher), new VixSrc(fetcher)], 'series', new TmdbId(2190, 26, 2));
    expect(streams.streams).toMatchSnapshot();
  });

  test('uses extractor priority before source priority for sorting', async () => {
    class MockSource extends Source {
      public readonly id = 'mocksource';

      public readonly label = 'MockSource';

      public readonly contentTypes: ContentType[] = ['movie'];

      public readonly countryCodes: CountryCode[] = [CountryCode.de];

      public readonly baseUrl = 'https://example.com';

      public readonly handleInternal = async (): Promise<SourceResult[]> => {
        return [{ url: new URL('https://example.com'), meta: { countryCodes: [CountryCode.de] } }];
      };
    }

    class MockExtractor extends Extractor {
      public readonly id = 'mockextractor';

      public readonly label = 'MockExtractor';

      public readonly supports = (): boolean => true;

      protected readonly extractInternal = async (): Promise<UrlResult[]> =>
        [
          {
            url: new URL('https://slow.example.com'),
            format: Format.unknown,
            label: 'slow',
            ttl: 1,
            meta: { countryCodes: [CountryCode.de], height: 1080, bytes: 100, priority: 5, extractorPriority: -1 },
          },
          {
            url: new URL('https://fast.example.com'),
            format: Format.unknown,
            label: 'fast',
            ttl: 1,
            meta: { countryCodes: [CountryCode.de], height: 1080, bytes: 100, priority: 0, extractorPriority: 0 },
          },
        ];
    }

    const streamResolver = new StreamResolver(logger, new ExtractorRegistry(logger, [new MockExtractor(fetcher)]));

    const streams = await streamResolver.resolve(ctx, [new MockSource()], 'movie', new ImdbId('tt123456789', undefined, undefined));
    expect(streams.streams.map(stream => stream.url)).toStrictEqual(['https://fast.example.com/', 'https://slow.example.com/']);
  });

  test('passes subtitles on', async () => {
    class MockSource extends Source {
      public readonly id = 'mocksource';

      public readonly label = 'MockSource';

      public readonly contentTypes: ContentType[] = ['movie'];

      public readonly countryCodes: CountryCode[] = [CountryCode.de];

      public readonly baseUrl = 'https://example.com';

      public readonly handleInternal = async (): Promise<SourceResult[]> => {
        return [{ url: new URL('https://example.com'), meta: { countryCodes: [CountryCode.de] } }];
      };
    }

    class MockExtractor extends Extractor {
      public readonly id = 'mockextractor';

      public readonly label = 'MockExtractor';

      public readonly supports = (): boolean => true;

      protected readonly extractInternal = async (): Promise<UrlResult[]> =>
        [
          {
            url: new URL('https://subs.example.com/video.m3u8'),
            format: Format.hls,
            label: 'subs',
            ttl: 1,
            meta: { countryCodes: [CountryCode.de] },
            subtitles: [{ url: new URL('https://subs.example.com/eng.vtt'), lang: 'eng' }],
          },
        ];
    }

    const streamResolver = new StreamResolver(logger, new ExtractorRegistry(logger, [new MockExtractor(fetcher)]));

    const streams = await streamResolver.resolve(ctx, [new MockSource()], 'movie', new ImdbId('tt123456789', undefined, undefined));
    expect(streams.streams[0]?.subtitles).toStrictEqual([{ id: 'eng-0', url: 'https://subs.example.com/eng.vtt', lang: 'eng' }]);
  });

  test('adds error info', async () => {
    class MockSource extends Source {
      public readonly id = 'mocksource';

      public readonly label = 'MockSource';

      public readonly contentTypes: ContentType[] = ['movie'];

      public readonly countryCodes: CountryCode[] = [CountryCode.de];

      public readonly baseUrl = 'https://example.com';

      public readonly handleInternal = async (): Promise<SourceResult[]> => {
        return [{ url: new URL('https://example.com'), meta: { countryCodes: [CountryCode.de] } }];
      };
    }

    class MockExtractor extends Extractor {
      public readonly id = 'mockextractor';

      public readonly label = 'MockExtractor';

      public override readonly ttl = 1;

      public readonly supports = (): boolean => true;

      protected readonly extractInternal = async (): Promise<UrlResult[]> =>
        [
          {
            url: new URL('https://example1.com'),
            format: Format.unknown,
            isExternal: true,
            label: 'hoster.com',
            ttl: this.ttl,
            meta: {
              countryCodes: [CountryCode.de],
            },
          },
          {
            url: new URL('https://example2.com'),
            format: Format.unknown,
            isExternal: true,
            error: new BlockedError(new URL('https://example2.com'), BlockedReason.cloudflare_challenge, {}),
            label: 'hoster.com',
            ttl: this.ttl,
            meta: {
              countryCodes: [CountryCode.de],
            },
          },
          {
            url: new URL('https://example3.com'),
            format: Format.unknown,
            isExternal: true,
            error: new BlockedError(new URL('https://example3.com'), BlockedReason.cloudflare_censor, {}),
            label: 'hoster.com',
            ttl: this.ttl,
            meta: {
              countryCodes: [CountryCode.de],
            },
          },
          {
            url: new URL('https://example4.com'),
            format: Format.unknown,
            isExternal: true,
            error: new BlockedError(new URL('https://example4.com'), BlockedReason.media_flow_proxy_auth, {}),
            label: 'hoster.com',
            ttl: this.ttl,
            meta: {
              countryCodes: [CountryCode.de],
            },
          },
          {
            url: new URL('https://example5.com'),
            format: Format.unknown,
            isExternal: true,
            error: new BlockedError(new URL('https://example5.com'), BlockedReason.unknown, {}),
            label: 'hoster.com',
            ttl: this.ttl,
            meta: {
              countryCodes: [CountryCode.de],
            },
          },
          {
            url: new URL('https://example6.com'),
            format: Format.unknown,
            label: 'working1',
            ttl: this.ttl,
            meta: {
              countryCodes: [CountryCode.de],
            },
          },
          {
            url: new URL('https://example7.com'),
            format: Format.unknown,
            isExternal: true,
            error: new TooManyRequestsError(new URL('https://example7.com'), 10),
            label: 'hoster.com',
            ttl: this.ttl,
            meta: {
              countryCodes: [CountryCode.de],
            },
          },
          {
            url: new URL('https://example8.com'),
            format: Format.unknown,
            isExternal: true,
            error: new TooManyTimeoutsError(new URL('https://example8.com')),
            label: 'hoster.com',
            ttl: this.ttl,
            meta: {
              countryCodes: [CountryCode.de],
            },
          },
          {
            url: new URL('https://example9.com'),
            format: Format.unknown,
            label: 'working2',
            ttl: this.ttl,
            meta: {
              countryCodes: [CountryCode.de],
            },
          },
          {
            url: new URL('https://example10.com'),
            format: Format.unknown,
            isExternal: true,
            error: new TypeError(),
            label: 'hoster.com',
            ttl: this.ttl,
            meta: {
              countryCodes: [CountryCode.de],
            },
          },
          {
            url: new URL('https://example11.com'),
            format: Format.unknown,
            isExternal: true,
            error: new TimeoutError(new URL('https://example11.com')),
            label: 'hoster.com',
            ttl: this.ttl,
            meta: {
              countryCodes: [CountryCode.de],
            },
          },
          {
            url: new URL('https://example12.com'),
            format: Format.unknown,
            isExternal: true,
            error: new QueueIsFullError(new URL('https://example12.com')),
            label: 'hoster.com',
            ttl: this.ttl,
            meta: {
              countryCodes: [CountryCode.de],
            },
          },
          {
            url: new URL('https://example13.com'),
            format: Format.unknown,
            isExternal: true,
            error: new HttpError(new URL('https://example13.com'), 500, 'Internal Server Error', { 'x-foo': 'bar' }),
            label: 'hoster.com',
            ttl: this.ttl,
            meta: {
              countryCodes: [CountryCode.de],
            },
          },
          {
            url: new URL('https://example14.com'),
            format: Format.unknown,
            isExternal: true,
            error: new HttpError(new URL('https://example14.com'), 418, 'I\'m a tea pot', { 'x-foo': 'bar' }),
            label: 'hoster.com',
            ttl: this.ttl,
            meta: {
              countryCodes: [CountryCode.de],
            },
          },
        ];
    }

    const streamResolver = new StreamResolver(logger, new ExtractorRegistry(logger, [new MockExtractor(fetcher)]));

    const streams = await streamResolver.resolve(ctx, [new MockSource()], 'movie', new ImdbId('tt11655566', undefined, undefined));
    expect(streams).toMatchSnapshot();

    const streamsWithShowErrors = await streamResolver.resolve({ ...ctx, config: { ...ctx.config, showErrors: 'on' } }, [new MockSource()], 'movie', new ImdbId('tt11655566', undefined, undefined));
    expect(streamsWithShowErrors).toMatchSnapshot();
  });

  test('ignores not found errors', async () => {
    class MockSource extends Source {
      public readonly id = 'mocksource';

      public readonly label = 'MockSource';

      public readonly contentTypes: ContentType[] = ['movie'];

      public readonly countryCodes: CountryCode[] = [CountryCode.de];

      public readonly baseUrl = 'https://example.com';

      public readonly handleInternal = async (): Promise<SourceResult[]> => {
        throw new NotFoundError();
      };
    }

    const streamResolver = new StreamResolver(logger, new ExtractorRegistry(logger, createExtractors(fetcher)));

    const streams = await streamResolver.resolve(ctx, [new MockSource()], 'movie', new ImdbId('tt12345678', undefined, undefined));

    expect(streams).toMatchSnapshot();
  });

  describe('STREAM_RESOLVE_TIMEOUT', () => {
    class DelayedSource extends Source {
      public readonly label: string;

      public readonly contentTypes: ContentType[] = ['movie'];

      public readonly countryCodes: CountryCode[] = [CountryCode.de];

      public readonly baseUrl = 'https://example.com';

      public constructor(public readonly id: string, private readonly delay: number) {
        super();
        this.label = id;
      }

      public readonly handleInternal = async (): Promise<SourceResult[]> => {
        await new Promise(resolve => setTimeout(resolve, this.delay));

        return [{ url: new URL(`https://${this.id}.example.com`), meta: { countryCodes: [CountryCode.de] } }];
      };
    }

    class PassThroughExtractor extends Extractor {
      public readonly id = 'passthrough';

      public readonly label = 'PassThrough';

      public readonly supports = (): boolean => true;

      protected readonly extractInternal = async (_ctx: unknown, url: URL): Promise<UrlResult[]> =>
        [{ url, format: Format.mp4, label: url.host, ttl: this.ttl, meta: { countryCodes: [CountryCode.de] } }];
    }

    afterEach(() => {
      delete process.env['STREAM_RESOLVE_TIMEOUT'];
    });

    test('returns only results that are ready before the deadline', async () => {
      process.env['STREAM_RESOLVE_TIMEOUT'] = '100';
      const streamResolver = new StreamResolver(logger, new ExtractorRegistry(logger, [new PassThroughExtractor(fetcher)]));

      const result = await streamResolver.resolve(ctx, [new DelayedSource('fastsource', 0), new DelayedSource('slowsource', 500)], 'movie', new ImdbId('tt87654321', undefined, undefined));

      expect(result.streams.map(stream => stream.url)).toStrictEqual(['https://fastsource.example.com/']);
      expect(result.ttl).toBeUndefined();
    });

    test('returns everything with cache ttl if all sources finish before the deadline', async () => {
      process.env['STREAM_RESOLVE_TIMEOUT'] = '1000';
      const streamResolver = new StreamResolver(logger, new ExtractorRegistry(logger, [new PassThroughExtractor(fetcher)]));

      const result = await streamResolver.resolve(ctx, [new DelayedSource('fastsource2', 0), new DelayedSource('slowsource2', 10)], 'movie', new ImdbId('tt87654322', undefined, undefined));

      expect(result.streams.map(stream => stream.url).sort()).toStrictEqual(['https://fastsource2.example.com/', 'https://slowsource2.example.com/']);
      expect(result.ttl).toBeDefined();
    });
  });
  describe('unreliable results', () => {
    class MetaSource extends Source {
      public readonly label: string;

      public readonly contentTypes: ContentType[] = ['movie'];

      public readonly countryCodes: CountryCode[] = [CountryCode.de];

      public readonly baseUrl = 'https://example.com';

      public override readonly useOnlyWithMaxUrlsFound: number | undefined;

      public constructor(public readonly id: string, private readonly results: { host: string; height: number; unreliable?: boolean; slow?: boolean }[], useOnlyWithMaxUrlsFound?: number) {
        super();
        this.label = id;
        this.useOnlyWithMaxUrlsFound = useOnlyWithMaxUrlsFound;
      }

      public readonly handleInternal = async (): Promise<SourceResult[]> => this.results.map(({ host, height, unreliable, slow }) => ({
        url: new URL(`https://${host}.example.com`),
        meta: { countryCodes: [CountryCode.de], height, ...(unreliable && { unreliable }), ...(slow && { slow }) },
      }));
    }

    class MetaPassThroughExtractor extends Extractor {
      public readonly id = 'metapassthrough';

      public readonly label = 'MetaPassThrough';

      public readonly supports = (): boolean => true;

      protected readonly extractInternal = async (_ctx: unknown, url: URL, meta: Meta): Promise<UrlResult[]> =>
        [{ url, format: Format.unknown, label: url.host, ttl: this.ttl, meta }];
    }

    test('ranks unreliable results after reliable ones regardless of height and adds a warning', async () => {
      const streamResolver = new StreamResolver(logger, new ExtractorRegistry(logger, [new MetaPassThroughExtractor(fetcher)]));

      const result = await streamResolver.resolve(ctx, [
        new MetaSource('unreliablesource', [{ host: 'quota4k', height: 2160, unreliable: true }, { host: 'quota1080', height: 1080, unreliable: true }]),
        new MetaSource('reliablesource', [{ host: 'stable720', height: 720 }]),
      ], 'movie', new ImdbId('tt22220001', undefined, undefined));

      expect(result.streams.map(stream => stream.url)).toStrictEqual(['https://stable720.example.com/', 'https://quota4k.example.com/', 'https://quota1080.example.com/']);
      expect(result.streams[0]?.title).not.toContain('⚠️');
      expect(result.streams[1]?.title).toContain('⚠️ May fail when the hoster download quota is exceeded');
    });

    test('ranks slow results after fast ones regardless of height and adds a note', async () => {
      const streamResolver = new StreamResolver(logger, new ExtractorRegistry(logger, [new MetaPassThroughExtractor(fetcher)]));

      const result = await streamResolver.resolve(ctx, [
        new MetaSource('slowsource', [{ host: 'slow4k', height: 2160, slow: true }, { host: 'fast1080', height: 1080 }]),
        new MetaSource('quotasource', [{ host: 'quotaslow720', height: 720, unreliable: true, slow: true }, { host: 'quota480', height: 480, unreliable: true }]),
        new MetaSource('fastsource', [{ host: 'fast720', height: 720 }, { host: 'slow480', height: 480, slow: true }]),
      ], 'movie', new ImdbId('tt22220005', undefined, undefined));

      expect(result.streams.map(stream => stream.url)).toStrictEqual([
        'https://fast1080.example.com/',
        'https://fast720.example.com/',
        'https://slow4k.example.com/',
        'https://slow480.example.com/',
        'https://quota480.example.com/',
        'https://quotaslow720.example.com/',
      ]);
      expect(result.streams[0]?.title).not.toContain('🐢');
      expect(result.streams[2]?.title).toContain('🐢 Slow hoster, may buffer');
    });

    test('uses fallback sources if only unreliable results were found', async () => {
      const streamResolver = new StreamResolver(logger, new ExtractorRegistry(logger, [new MetaPassThroughExtractor(fetcher)]));

      const result = await streamResolver.resolve(ctx, [
        new MetaSource('onlyunreliablesource', [{ host: 'quotaonly', height: 2160, unreliable: true }]),
        new MetaSource('fallbacksource', [{ host: 'fallbackhls', height: 1080 }], 0),
      ], 'movie', new ImdbId('tt22220002', undefined, undefined));

      expect(result.streams.map(stream => stream.url)).toStrictEqual(['https://fallbackhls.example.com/', 'https://quotaonly.example.com/']);
    });

    test('skips fallback sources if reliable results were found', async () => {
      const streamResolver = new StreamResolver(logger, new ExtractorRegistry(logger, [new MetaPassThroughExtractor(fetcher)]));

      const result = await streamResolver.resolve(ctx, [
        new MetaSource('mixedsource', [{ host: 'quotamixed', height: 2160, unreliable: true }, { host: 'stablemixed', height: 1080 }]),
        new MetaSource('skippedfallbacksource', [{ host: 'skippedhls', height: 1080 }], 0),
      ], 'movie', new ImdbId('tt22220003', undefined, undefined));

      expect(result.streams.map(stream => stream.url)).toStrictEqual(['https://stablemixed.example.com/', 'https://quotamixed.example.com/']);
    });
  });

  describe('response cache', () => {
    class StaticSource extends Source {
      public readonly label = 'static';

      public readonly contentTypes: ContentType[] = ['movie'];

      public readonly countryCodes: CountryCode[] = [CountryCode.de];

      public readonly baseUrl = 'https://example.com';

      public constructor(public readonly id: string, private readonly fail = false) {
        super();
      }

      public readonly handleInternal = async (): Promise<SourceResult[]> => {
        if (this.fail) {
          throw new Error('source failed');
        }

        return [{ url: new URL(`https://${this.id}.example.com`), meta: { countryCodes: [CountryCode.de] } }];
      };
    }

    class PassThroughExtractor extends Extractor {
      public readonly id = 'passthrough';

      public readonly label = 'PassThrough';

      public override readonly ttl = 7200000; // 2h

      public readonly supports = (): boolean => true;

      protected readonly extractInternal = async (_ctx: unknown, url: URL): Promise<UrlResult[]> =>
        [{ url, format: Format.mp4, label: url.host, ttl: this.ttl, meta: { countryCodes: [CountryCode.de] } }];
    }

    afterEach(() => {
      delete process.env['STREAM_CACHE_TTL'];
      jest.restoreAllMocks();
    });

    test('answers repeated requests from cache without checking sources', async () => {
      const extractorRegistry = new ExtractorRegistry(logger, [new PassThroughExtractor(fetcher)]);
      const handleSpy = jest.spyOn(extractorRegistry, 'handle');
      const streamResolver = new StreamResolver(logger, extractorRegistry);
      const source = new StaticSource('cachedsource');
      const handleSourceSpy = jest.spyOn(source, 'handle');
      const id = new ImdbId('tt11110001', undefined, undefined);

      const first = await streamResolver.resolve(ctx, [source], 'movie', id);
      const second = await streamResolver.resolve(ctx, [source], 'movie', id);

      expect(second.streams).toStrictEqual(first.streams);
      expect(second.ttl).toBeLessThanOrEqual(3600000);
      expect(second.ttl).toBeGreaterThan(0);
      expect(handleSourceSpy).toHaveBeenCalledTimes(1);
      expect(handleSpy).toHaveBeenCalledTimes(1);
    });

    test('uses separate cache entries per config', async () => {
      const streamResolver = new StreamResolver(logger, new ExtractorRegistry(logger, [new PassThroughExtractor(fetcher)]));
      const source = new StaticSource('configsource');
      const handleSourceSpy = jest.spyOn(source, 'handle');
      const id = new ImdbId('tt11110002', undefined, undefined);

      await streamResolver.resolve(ctx, [source], 'movie', id);
      await streamResolver.resolve(createTestContext({ de: 'on' }), [source], 'movie', id);

      expect(handleSourceSpy).toHaveBeenCalledTimes(2);
    });

    test('uses separate cache entries per add-on host', async () => {
      const streamResolver = new StreamResolver(logger, new ExtractorRegistry(logger, [new PassThroughExtractor(fetcher)]));
      const source = new StaticSource('hostsource');
      const handleSourceSpy = jest.spyOn(source, 'handle');
      const id = new ImdbId('tt11110005', undefined, undefined);

      await streamResolver.resolve({ ...ctx, hostUrl: new URL('http://192.168.0.2:51546') }, [source], 'movie', id);
      await streamResolver.resolve({ ...ctx, hostUrl: new URL('http://addon.example:51546') }, [source], 'movie', id);
      await streamResolver.resolve({ ...ctx, hostUrl: new URL('http://addon.example:51546') }, [source], 'movie', id);

      expect(handleSourceSpy).toHaveBeenCalledTimes(2);
    });

    test('does not cache partial responses', async () => {
      const streamResolver = new StreamResolver(logger, new ExtractorRegistry(logger, [new PassThroughExtractor(fetcher)]));
      const failingSource = new StaticSource('failingsource', true);
      const handleSourceSpy = jest.spyOn(failingSource, 'handle');
      const id = new ImdbId('tt11110003', undefined, undefined);

      await streamResolver.resolve(ctx, [new StaticSource('oksource'), failingSource], 'movie', id);
      await streamResolver.resolve(ctx, [new StaticSource('oksource'), failingSource], 'movie', id);

      expect(handleSourceSpy).toHaveBeenCalledTimes(2);
    });

    test('can be disabled with STREAM_CACHE_TTL=0', async () => {
      process.env['STREAM_CACHE_TTL'] = '0';
      const streamResolver = new StreamResolver(logger, new ExtractorRegistry(logger, [new PassThroughExtractor(fetcher)]));
      const source = new StaticSource('uncachedsource');
      const handleSourceSpy = jest.spyOn(source, 'handle');
      const id = new ImdbId('tt11110004', undefined, undefined);

      await streamResolver.resolve(ctx, [source], 'movie', id);
      await streamResolver.resolve(ctx, [source], 'movie', id);

      expect(handleSourceSpy).toHaveBeenCalledTimes(2);
    });
  });
});
