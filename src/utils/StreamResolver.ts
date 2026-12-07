import { createHash } from 'node:crypto';
import { Mutex } from 'async-mutex';
import bytes from 'bytes';
import { Cacheable, CacheableMemory, Keyv } from 'cacheable';
import { ContentType, Stream } from 'stremio-addon-sdk';
import winston from 'winston';
import { logErrorAndReturnNiceString } from '../error';
import { ExtractorRegistry } from '../extractor';
import { Source } from '../source';
import { Context, CountryCode, Format, UrlResult } from '../types';
import { createKeyvSqlite } from './cache';
import { isResolutionExcluded, showErrors, showExternalUrls } from './config';
import { envGet, envGetAppName } from './env';
import { Id } from './id';
import { flagFromCountryCode } from './language';
import { getClosestResolution } from './resolution';

interface ResolveResponse {
  streams: Stream[];
  ttl?: number;
}

const DEFAULT_STREAM_CACHE_TTL = 3600000; // 1h

export class StreamResolver {
  private readonly logger: winston.Logger;
  private readonly extractorRegistry: ExtractorRegistry;

  private readonly responseCache: Cacheable;

  public constructor(logger: winston.Logger, extractorRegistry: ExtractorRegistry) {
    this.logger = logger;
    this.extractorRegistry = extractorRegistry;

    this.responseCache = new Cacheable({
      nonBlocking: true,
      primary: new Keyv({ store: new CacheableMemory({ lruSize: 1024 }) }),
      secondary: createKeyvSqlite('stream-cache'),
      stats: true,
    });
  }

  /* istanbul ignore next */
  public stats() {
    return {
      responseCache: this.responseCache.stats,
    };
  };

  /**
   * Resolves streams, answering from a response cache when the same title was fully resolved
   * with the same config recently. The cache lifetime is STREAM_CACHE_TTL (ms, default 1h, 0 disables),
   * capped by the TTL of the returned URLs so cached responses never contain expired links.
   */
  public async resolve(ctx: Context, sources: Source[], type: ContentType, id: Id): Promise<ResolveResponse> {
    const maxCacheTtl = this.determineMaxCacheTtl();
    if (maxCacheTtl === 0 || sources.length === 0) {
      return this.resolveUncached(ctx, sources, type, id);
    }

    const cacheKey = this.determineCacheKey(ctx, type, id);

    const cached = await this.responseCache.getRaw<Stream[]>(cacheKey);
    if (cached?.value && cached.expires) {
      const ttl = cached.expires - Date.now();

      /* istanbul ignore else */
      if (ttl > 0) {
        this.logger.info(`Got ${cached.value.length} streams from response cache`, ctx);

        return { streams: cached.value, ttl };
      }
    }

    const response = await this.resolveUncached(ctx, sources, type, id);

    // only complete responses have a ttl, partial ones (errors, deadline reached) are never cached
    if (response.ttl) {
      await this.responseCache.set<Stream[]>(cacheKey, response.streams, Math.min(maxCacheTtl, response.ttl));
    }

    return response;
  };

  private determineMaxCacheTtl(): number {
    const ttl = parseInt(envGet('STREAM_CACHE_TTL') ?? '');

    return ttl >= 0 ? ttl : DEFAULT_STREAM_CACHE_TTL;
  }

  private determineCacheKey(ctx: Context, type: ContentType, id: Id): string {
    const config = Object.keys(ctx.config).sort().map(key => [key, ctx.config[key as keyof typeof ctx.config]]);
    const configHash = createHash('sha1').update(JSON.stringify(config)).digest('hex');

    // responses contain URLs pointing to the add-on itself (lazy extraction, HLS relay), so they depend on the host it was reached by
    return `${type}_${id.toString()}_${configHash}_${ctx.hostUrl.host}`;
  }

  private async resolveUncached(ctx: Context, sources: Source[], type: ContentType, id: Id): Promise<ResolveResponse> {
    if (sources.length === 0) {
      return {
        streams: [
          {
            name: 'WebStreamr',
            title: '⚠️ No sources found. Please re-configure the plugin.',
            externalUrl: ctx.hostUrl.href,
          },
        ],
      };
    }

    const streams: Stream[] = [];

    let sourceErrorCount = 0;
    const sourceErrorCountMutex = new Mutex();

    const urlResults: UrlResult[] = [];

    const urlResultsCountByCountryCode = new Map<CountryCode, number>();
    const urlResultsCountByCountryCodeMutex = new Mutex();

    const skippedFallbackSources: Source[] = [];

    const handleSource = async (source: Source, countUrlResultsByCountryCode: boolean) => {
      try {
        const sourceResults = await source.handle(ctx, type, id);
        const sourceUrlResults = await Promise.all(
          sourceResults.map(({ url, meta }) => this.extractorRegistry.handle(ctx, url, { sourceLabel: source.label, sourceId: source.id, priority: source.priority, ...meta }, true)),
        );

        for (const urlResult of sourceUrlResults.flat()) {
          urlResults.push(urlResult);

          if (urlResult.error || !countUrlResultsByCountryCode) {
            continue;
          }

          await urlResultsCountByCountryCodeMutex.runExclusive(() => {
            urlResult.meta?.countryCodes?.forEach((countryCode) => {
              urlResultsCountByCountryCode.set(countryCode, (urlResultsCountByCountryCode.get(countryCode) ?? 0) + 1);
            });
          });
        }
      } catch (error) {
        await sourceErrorCountMutex.runExclusive(() => {
          sourceErrorCount++;
        });

        if (showErrors(ctx.config)) {
          streams.push({
            name: envGetAppName(),
            title: [`🔗 ${source.label}`, logErrorAndReturnNiceString(ctx, this.logger, source.id, error)].join('\n'),
            externalUrl: source.baseUrl,
          });
        }
      }
    };

    const resolveAll = async () => {
      // Resolve non-fallback sources in parallel extracting all their results
      const sourcePromises = sources.map(async (source) => {
        if (!source.contentTypes.includes(type)) {
          return;
        }

        if (source.useOnlyWithMaxUrlsFound !== undefined) {
          skippedFallbackSources.push(source);
          return;
        }

        await handleSource(source, true);
      });
      await Promise.all(sourcePromises);

      // Resolve fallback sources if we didn't get enough reliable results already
      const skippedFallbackSourcePromises = skippedFallbackSources.map(async (skippedFallbackSource) => {
        const resultCount = urlResults.reduce((accumulator, urlResult) => accumulator + Number(!urlResult.meta?.unreliable && this.arraysIntersect(skippedFallbackSource.countryCodes, /* istanbul ignore next */ urlResult.meta?.countryCodes ?? [])), 0);
        if (resultCount > (skippedFallbackSource.useOnlyWithMaxUrlsFound as number)) {
          return;
        }

        await handleSource(skippedFallbackSource, false);
      });
      await Promise.all(skippedFallbackSourcePromises);
    };

    // Optionally answer with what is ready after a deadline. Slower sources keep running
    // in the background and fill the caches, so their results show up on the next request.
    const timedOut = await this.raceDeadline(ctx, resolveAll());

    const readyUrlResults = [...urlResults];
    const readyStreams = [...streams];

    readyUrlResults.sort((a, b) => {
      if (a.error || b.error) {
        return a.error ? -1 : 1;
      }

      if (a.isExternal || b.isExternal) {
        return a.isExternal ? 1 : -1;
      }

      if (!a.meta?.unreliable !== !b.meta?.unreliable) {
        return a.meta?.unreliable ? 1 : -1;
      }

      const slowComparison = Number(!!a.meta?.slow) - Number(!!b.meta?.slow);
      if (slowComparison !== 0) {
        return slowComparison;
      }

      const heightComparison = (b.meta?.height ?? 0) - (a.meta?.height ?? 0);
      if (heightComparison !== 0) {
        return heightComparison;
      }

      const bytesComparison = (b.meta?.bytes ?? 0) - (a.meta?.bytes ?? 0);
      if (bytesComparison !== 0) {
        return bytesComparison;
      }

      const extractorPriorityComparison = (b.meta?.extractorPriority ?? 0) - (a.meta?.extractorPriority ?? 0);
      if (extractorPriorityComparison !== 0) {
        return extractorPriorityComparison;
      }

      const priorityComparison = (b.meta?.priority ?? 0) - (a.meta?.priority ?? 0);
      if (priorityComparison !== 0) {
        return priorityComparison;
      }

      return a.label.localeCompare(b.label);
    });

    const errorCount = readyUrlResults.reduce((count, urlResult) => urlResult.error ? count + 1 : count, sourceErrorCount);
    this.logger.info(`Got ${readyUrlResults.length} url results, including ${errorCount} errors${timedOut ? ' (deadline reached)' : ''}`, ctx);

    readyStreams.push(
      ...readyUrlResults.filter(urlResult => (!urlResult.error || showErrors(ctx.config)) && !isResolutionExcluded(ctx.config, getClosestResolution(urlResult.meta?.height)))
        .filter((urlResult, index, self) =>
          // Remove duplicate URLs
          index === self.findIndex(t => t.url.href === urlResult.url.href),
        )
        .map(urlResult => ({
          ...this.buildUrl(urlResult),
          name: this.buildName(ctx, urlResult),
          title: this.buildTitle(ctx, urlResult),
          ...(urlResult.subtitles?.length && {
            subtitles: urlResult.subtitles.map((subtitle, index) => ({ id: `${subtitle.lang}-${index}`, url: subtitle.url.href, lang: subtitle.lang })),
          }),
          behaviorHints: {
            bingeGroup: `webstreamr-${urlResult.meta?.sourceId}-${urlResult.meta?.extractorId}-${urlResult.meta?.countryCodes?.join('_')}`,
            ...(urlResult.format !== Format.mp4 && { notWebReady: true }),
            ...(urlResult.requestHeaders !== undefined && {
              notWebReady: true,
              proxyHeaders: { request: urlResult.requestHeaders },
            }),
            ...(urlResult.meta?.bytes && { videoSize: urlResult.meta.bytes }),
          },
        })),
    );

    // partial results must not be cached by clients
    const ttl = sourceErrorCount === 0 && !timedOut ? this.determineTtl(readyUrlResults) : undefined;

    return {
      streams: readyStreams,
      ...(ttl && { ttl }),
    };
  };

  /** Resolves to true if the deadline from STREAM_RESOLVE_TIMEOUT (ms) passed before the work finished. */
  private async raceDeadline(ctx: Context, work: Promise<void>): Promise<boolean> {
    const deadline = parseInt(envGet('STREAM_RESOLVE_TIMEOUT') ?? '');
    if (!(deadline > 0)) {
      await work;
      return false;
    }

    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(true), deadline);
    });

    const timedOut = await Promise.race([work.then(() => false), timeout]);
    clearTimeout(timer);

    if (timedOut) {
      this.logger.info(`Stream resolve deadline of ${deadline}ms reached, continuing slow sources in background`, ctx);
    }

    return timedOut;
  }

  private arraysIntersect<T>(arr1: T[], arr2: T[]): boolean {
    return arr1.filter(item => arr2.includes(item)).length > 0;
  }

  private determineTtl(urlResults: UrlResult[]): number | undefined {
    if (!urlResults.length) {
      return 900000; // 15m
    }

    return Math.min(...urlResults.map(urlResult => urlResult.ttl as number));
  };

  private buildUrl(urlResult: UrlResult): { externalUrl: string } | { url: string } | { ytId: string } {
    /* istanbul ignore if */
    if (urlResult.ytId) {
      return { ytId: urlResult.ytId };
    }

    if (!urlResult.isExternal) {
      return { url: urlResult.url.href };
    }

    return { externalUrl: urlResult.url.href };
  };

  private buildName(ctx: Context, urlResult: UrlResult): string {
    let name = envGetAppName();

    urlResult.meta?.countryCodes?.forEach((countryCode) => {
      name += ` ${flagFromCountryCode(countryCode)}`;
    });

    if (urlResult.meta?.height) {
      name += ` ${getClosestResolution(urlResult.meta.height)}`;
    }

    if (urlResult.isExternal && showExternalUrls(ctx.config)) {
      name += ` ⚠️ external`;
    }

    return name;
  };

  private buildTitle(ctx: Context, urlResult: UrlResult): string {
    const titleLines = [];

    if (urlResult.meta?.title) {
      titleLines.push(urlResult.meta.title);
    }

    const titleDetailsLine = [];
    if (urlResult.meta?.bytes) {
      titleDetailsLine.push(`💾 ${bytes.format(urlResult.meta.bytes, { unitSeparator: ' ' })}`);
    }
    const sourceLabel = urlResult.meta?.sourceLabel;
    if (sourceLabel && sourceLabel !== urlResult.label) {
      titleDetailsLine.push(`🔗 ${urlResult.label} from ${urlResult.meta?.sourceLabel}`);
    } else {
      titleDetailsLine.push(`🔗 ${urlResult.label}`);
    }
    titleLines.push(titleDetailsLine.join(' '));

    if (urlResult.meta?.unreliable) {
      titleLines.push('⚠️ May fail when the hoster download quota is exceeded');
    }

    if (urlResult.meta?.slow) {
      titleLines.push('🐢 Slow hoster, may buffer');
    }

    if (urlResult.error) {
      titleLines.push(logErrorAndReturnNiceString(ctx, this.logger, urlResult.meta?.sourceId ?? '', urlResult.error));
    }

    return titleLines.join('\n');
  };
}
