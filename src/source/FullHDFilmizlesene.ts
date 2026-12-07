import * as cheerio from 'cheerio';
import levenshtein from 'fast-levenshtein';
import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Fetcher, getTmdbId, getTmdbNameAndYear, Id } from '../utils';
import { Source, SourceResult } from './Source';

interface ScxEntry {
  sx?: { t?: string[] | Record<string, string> };
}

const rot13 = (value: string): string => value.replace(/[a-z]/gi, (char) => {
  const base = char <= 'Z' ? 65 : 97;

  return String.fromCharCode(((char.charCodeAt(0) - base + 13) % 26) + base);
});

export class FullHDFilmizlesene extends Source {
  public readonly id = 'fullhdfilmizlesene';

  public readonly label = 'FullHDFilmizlesene';

  public readonly contentTypes: ContentType[] = ['movie'];

  public readonly countryCodes: CountryCode[] = [CountryCode.tr];

  public readonly baseUrl = 'https://www.fullhdfilmizlesene.now';

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const tmdbId = await getTmdbId(ctx, this.fetcher, id);

    const [name, year] = await getTmdbNameAndYear(ctx, this.fetcher, tmdbId, 'en');

    const pageUrls = await this.searchPageUrls(ctx, name, year);

    const results = await Promise.all(pageUrls.map(pageUrl => this.extractFromPage(ctx, pageUrl, name, year)));

    return results.flat();
  }

  private async searchPageUrls(ctx: Context, name: string, year: number): Promise<URL[]> {
    const html = await this.fetcher.text(ctx, new URL(`/arama/${encodeURIComponent(name)}`, this.baseUrl));
    const $ = cheerio.load(html);

    return $('li.film')
      .filter((_i, el) => {
        if (Math.abs(parseInt($(el).find('.film-yil').text()) - year) > 1) {
          return false;
        }

        // "kt" holds the original title next to the Turkish one, it's missing if both are the same
        const titles = [$(el).find('.kt').text(), $(el).find('.film-title').text()].filter(title => title);

        return titles.some(title => levenshtein.get(normalizeName(title), normalizeName(name), { useCollator: true }) < 3);
      })
      .map((_i, el) => new URL($(el).find('a').first().attr('href') as string))
      .toArray();
  }

  private async extractFromPage(ctx: Context, pageUrl: URL, name: string, year: number): Promise<SourceResult[]> {
    const html = await this.fetcher.text(ctx, pageUrl);

    const scxMatch = html.match(/scx = (.*?);/);
    if (!scxMatch) {
      return [];
    }

    const scx = JSON.parse(scxMatch[1] as string) as Record<string, ScxEntry>;

    // server links are base64 encoded after rot13
    return Object.values(scx)
      .flatMap(entry => Object.values(entry.sx?.t ?? {}))
      .map(value => new URL(Buffer.from(rot13(value), 'base64').toString('utf8')))
      .map(url => ({ url, meta: { countryCodes: [CountryCode.tr], referer: `${this.baseUrl}/`, title: `${name} (${year})` } }));
  }
}

const normalizeName = (name: string): string => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
