import * as cheerio from 'cheerio';
import levenshtein from 'fast-levenshtein';
import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Fetcher, getTmdbId, getTmdbNameAndYear, Id } from '../utils';
import { Source, SourceResult } from './Source';

// file names list languages either spelled out ("Malayalam") or abbreviated ("[Mal + Tam + Tel + Kan]")
const languagePatterns: [RegExp, CountryCode][] = [
  [/\b(mal|malayalam)\b/i, CountryCode.ml],
  [/\b(tam|tamil)\b/i, CountryCode.ta],
  [/\b(tel|telugu)\b/i, CountryCode.te],
  [/\b(kan|kannada)\b/i, CountryCode.kn],
  [/\b(hin|hindi)\b/i, CountryCode.hi],
  [/\b(eng|english)\b/i, CountryCode.en],
];

// download pages also list hosts we don't play (gofile, gdflix, link shorteners), only keep the ones with extractors
const SUPPORTED_HOSTS = /pixeldrain|hubcloud/;

export class MalluMV extends Source {
  public readonly id = 'mallumv';

  public readonly label = 'MalluMV';

  // series are only offered as whole-season files, which can't be mapped to episodes
  public readonly contentTypes: ContentType[] = ['movie'];

  public readonly countryCodes: CountryCode[] = [CountryCode.ml, CountryCode.ta, CountryCode.te, CountryCode.kn, CountryCode.hi];

  public readonly baseUrl = 'https://mallumv.study';

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const tmdbId = await getTmdbId(ctx, this.fetcher, id);

    const [name, year] = await getTmdbNameAndYear(ctx, this.fetcher, tmdbId, 'en');

    const pageUrls = await this.searchPageUrls(ctx, name, year);

    const results = await Promise.all(pageUrls.map(pageUrl => this.extractFromPage(ctx, pageUrl)));

    return results.flat();
  }

  private async searchPageUrls(ctx: Context, name: string, year: number): Promise<URL[]> {
    const searchUrl = new URL(`/search.php?q=${encodeURIComponent(name.replace(/[:\-–]/g, ' ').replace(/\s+/g, ' ').trim())}`, this.baseUrl);

    const html = await this.fetcher.text(ctx, searchUrl);
    const $ = cheerio.load(html);

    return $('a.search-result-link[href^="/movie/"]')
      .map((_i, el) => {
        // e.g. "» Drishyam 3 (2026)"
        const label = $(el).find('b').first().text().replace(/^\s*»\s*/, '').trim();
        const titleMatch = label.match(/^(.*?)\s*\((\d{4})\)/);
        if (!titleMatch) {
          return undefined;
        }

        const [, title, titleYear] = titleMatch as [string, string, string];
        if (Math.abs(parseInt(titleYear) - year) > 1) {
          return undefined;
        }

        if (levenshtein.get(normalizeTitle(title), normalizeTitle(name), { useCollator: true }) >= 3) {
          return undefined;
        }

        return new URL($(el).attr('href') as string, this.baseUrl);
      })
      .toArray()
      .filter((url): url is URL => url !== undefined);
  }

  private async extractFromPage(ctx: Context, pageUrl: URL): Promise<SourceResult[]> {
    const html = await this.fetcher.text(ctx, pageUrl);
    const $ = cheerio.load(html);

    const downloads = $('a.mv-download-link')
      .map((_i, el) => ({
        url: new URL($(el).attr('href') as string, this.baseUrl),
        title: $(el).find('.mv-download-name').text().trim(),
      }))
      .toArray();

    const results = await Promise.all(downloads.map(async ({ url, title }): Promise<SourceResult[]> => {
      const downloadHtml = await this.fetcher.text(ctx, url, { headers: { Referer: pageUrl.href } });
      const $download = cheerio.load(downloadHtml);

      const countryCodes = languagePatterns
        .filter(([pattern]) => pattern.test(title))
        .map(([, countryCode]) => countryCode);

      return $download('a[href^="http"]')
        .map((_i, el) => new URL($download(el).attr('href') as string))
        .toArray()
        .filter(hostUrl => SUPPORTED_HOSTS.test(hostUrl.host))
        .map(hostUrl => ({ url: hostUrl, meta: { countryCodes, referer: `${this.baseUrl}/`, title } }));
    }));

    return results.flat();
  }
}

const normalizeTitle = (title: string): string => title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
