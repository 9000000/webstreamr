import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Fetcher, getTmdbId, getTmdbNameAndYear, Id } from '../utils';
import { Source, SourceResult } from './Source';

interface SearchResult {
  title: string;
  url: string;
}

const normalize = (value: string): string => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

const pad = (value: number): string => `${value}`.padStart(2, '0');

const decodeBase64 = (value: string): string => Buffer.from(value, 'base64').toString();

// players are framed as /?rtp=<url, reversed and base64 encoded twice>
const decodeRtp = (rtp: string): string => decodeBase64(decodeBase64(decodeURIComponent(rtp).split('').reverse().join(''))).split('').reverse().join('');

export class Filmi2k extends Source {
  public readonly id = 'filmi2k';

  public readonly label = 'Filmi2k';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi, CountryCode.bg];

  public readonly baseUrl = 'https://www.filmi2k.com';

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const tmdbId = await getTmdbId(ctx, this.fetcher, id);

    const [name, year] = await getTmdbNameAndYear(ctx, this.fetcher, tmdbId);

    let result: SearchResult | undefined;
    let title: string;
    if (tmdbId.season) {
      const episodeTag = `S${pad(tmdbId.season)}E${pad(tmdbId.episode as number)}`;
      result = (await this.search(ctx, `${name} ${episodeTag}`))
        .find(result => normalize(result.title.split(' / ')[0] as string) === normalize(`${name} ${episodeTag}`));
      title = `${name} ${tmdbId.season}x${tmdbId.episode}`;
    } else {
      // e.g. "Inception / Генезис (2010) BG Audio"
      result = (await this.search(ctx, name)).find((result) => {
        const yearMatch = result.title.match(/\((\d{4})\)/);

        return normalize(result.title.split(' / ')[0] as string) === normalize(name)
          && !!yearMatch && Math.abs(parseInt(yearMatch[1] as string) - year) <= 1;
      });
      title = `${name} (${year})`;
    }

    if (!result) {
      return [];
    }

    const countryCodes = /BG Audio/i.test(result.title) ? [CountryCode.bg] : [CountryCode.multi];

    const html = await this.fetcher.text(ctx, new URL(result.url));

    return [...new Set(html.matchAll(/[?&]rtp=([^"&]+)/g).map(match => decodeRtp(match[1] as string)))]
      .filter(url => /^https?:\/\//.test(url))
      .map(url => ({ url: new URL(url), meta: { countryCodes, referer: result.url, title } }));
  };

  private async search(ctx: Context, keyword: string): Promise<SearchResult[]> {
    const searchUrl = new URL('/wp-json/wp/v2/search', this.baseUrl);
    searchUrl.searchParams.set('search', keyword);
    searchUrl.searchParams.set('per_page', '20');

    return await this.fetcher.json(ctx, searchUrl) as SearchResult[];
  }
}
