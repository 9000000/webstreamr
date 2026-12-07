import { Cacheable, CacheableMemory, Keyv } from 'cacheable';
import winston from 'winston';
import { Context, Format, Meta, UrlResult } from '../types';
import { createKeyvSqlite, isExtractorDisabled } from '../utils';
import { Extractor } from './Extractor';

export class ExtractorRegistry {
  private readonly logger: winston.Logger;
  private readonly extractors: Extractor[];

  private readonly urlResultCache: Cacheable;
  private readonly lazyUrlResultCache: Cacheable;

  private readonly revalidating = new Set<string>();

  public constructor(logger: winston.Logger, extractors: Extractor[]) {
    this.logger = logger;
    this.extractors = extractors;

    this.urlResultCache = new Cacheable({
      nonBlocking: true,
      primary: new Keyv({ store: new CacheableMemory({ lruSize: 1024 }) }),
      secondary: createKeyvSqlite('extractor-cache'),
      stats: true,
    });

    this.lazyUrlResultCache = new Cacheable({
      nonBlocking: true,
      primary: new Keyv({ store: new CacheableMemory({ lruSize: 1024 }) }),
      secondary: createKeyvSqlite('extractor-lazy-cache'),
      stats: true,
    });
  }

  public stats() {
    return {
      urlResultCache: this.urlResultCache.stats,
      lazyUrlResultCache: this.lazyUrlResultCache.stats,
    };
  };

  public async handle(ctx: Context, url: URL, meta?: Meta, allowLazy?: boolean): Promise<UrlResult[]> {
    const extractor = this.extractors.find(extractor => !isExtractorDisabled(ctx.config, extractor) && extractor.supports(ctx, url));
    if (!extractor) {
      return [];
    }

    const normalizedUrl = extractor.normalize(url);
    const cacheKey = this.determineCacheKey(ctx, extractor, normalizedUrl);

    const storedDataRaw = await this.urlResultCache.getRaw<UrlResult[]>(cacheKey);
    const expires = storedDataRaw?.expires;
    if (storedDataRaw && expires) {
      const ttl = expires - Date.now();

      /* istanbul ignore if */
      if (ttl > 0) {
        return (storedDataRaw.value as UrlResult[]).map(urlResult => ({ ...urlResult, ttl, url: new URL(urlResult.url) }));
      }
    }

    const lazyUrlResults = await this.lazyUrlResultCache.get<UrlResult[]>(normalizedUrl.href) ?? [];

    /* istanbul ignore next */
    if (
      lazyUrlResults.length && allowLazy && !extractor.viaMediaFlowProxy
      && lazyUrlResults.every(urlResult => urlResult.format !== Format.hls) // related to Android issues, e.g. https://github.com/Stremio/stremio-bugs/issues/1574 or https://github.com/Stremio/stremio-bugs/issues/1579
    ) {
      // Lazy results can be up to a month old and hosters drop files in the meantime, which then fail with a 404 when played.
      // Re-extract in the background so dead links are gone from the next response, fresh ones are served directly meanwhile.
      this.revalidateInBackground(ctx, extractor, url, normalizedUrl, cacheKey, meta);

      // generate lazy extract urls
      return lazyUrlResults.map((urlResult, index) => {
        // use the host this request reached the add-on by, e.g. LAN address at home vs. public address for friends
        const extractUrl = new URL('/extract/', ctx.hostUrl);

        extractUrl.searchParams.set('index', `${index}`);
        extractUrl.searchParams.set('url', url.href);
        extractUrl.searchParams.set('label', urlResult.label);

        return { ...urlResult, url: extractUrl };
      });
    }

    return await this.extractAndCache(ctx, extractor, url, normalizedUrl, cacheKey, lazyUrlResults, meta);
  };

  /* istanbul ignore next */
  private revalidateInBackground(ctx: Context, extractor: Extractor, url: URL, normalizedUrl: URL, cacheKey: string, meta: Meta | undefined): void {
    if (this.revalidating.has(cacheKey)) {
      return;
    }
    this.revalidating.add(cacheKey);

    void (async () => {
      try {
        const lazyUrlResults = await this.lazyUrlResultCache.get<UrlResult[]>(normalizedUrl.href) ?? [];
        await this.extractAndCache(ctx, extractor, url, normalizedUrl, cacheKey, lazyUrlResults, meta);
      } catch (error) {
        this.logger.warn(`Background revalidation of ${url} failed: ${error}`, ctx);
      } finally {
        this.revalidating.delete(cacheKey);
      }
    })();
  }

  private async extractAndCache(ctx: Context, extractor: Extractor, url: URL, normalizedUrl: URL, cacheKey: string, lazyUrlResults: UrlResult[], meta: Meta | undefined): Promise<UrlResult[]> {
    this.logger.info(`Extract ${url} using ${extractor.id} extractor`, ctx);

    const mergedMeta: Meta = { ...meta, ...lazyUrlResults[0]?.meta };
    const urlResults = await extractor.extract(ctx, normalizedUrl, { extractorId: extractor.id, ...mergedMeta });

    if (!Object.keys(mergedMeta).length || urlResults.some(urlResult => urlResult.error)) {
      await this.urlResultCache.delete(cacheKey);
      await this.lazyUrlResultCache.delete(normalizedUrl.href);

      return urlResults;
    }

    const ttl = urlResults.length ? Math.min(...urlResults.map(urlResult => urlResult.ttl)) : 43200000; // 12h

    await this.urlResultCache.set<UrlResult[]>(cacheKey, urlResults, ttl);

    if (extractor.id !== 'external') {
      await this.lazyUrlResultCache.set<UrlResult[]>(normalizedUrl.href, urlResults, 2629800000); // 1 month
    }

    return urlResults;
  };

  private determineCacheKey(ctx: Context, extractor: Extractor, url: URL): string {
    let suffix = '';
    if (extractor.viaMediaFlowProxy) {
      suffix += `_${ctx.config.mediaFlowProxyUrl}`;
    }
    if (extractor.viaHlsProxy) {
      suffix += `_${ctx.hostUrl.host}`;
    }
    if (extractor.cacheVersion) {
      suffix += `_${extractor.cacheVersion}`;
    }

    return `${extractor.id}_${url}${suffix}`;
  }
}
