import * as cheerio from 'cheerio';
import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Fetcher, getTmdbId, getTmdbNameAndYear, Id } from '../utils';
import { Source, SourceResult } from './Source';

const normalize = (value: string): string => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

export class Filmifen extends Source {
  public readonly id = 'filmifen';

  public readonly label = 'Filmifen';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi];

  public readonly baseUrl = 'https://filmifen.com';

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const tmdbId = await getTmdbId(ctx, this.fetcher, id);

    const [name, year] = await getTmdbNameAndYear(ctx, this.fetcher, tmdbId);

    const label = tmdbId.season ? `${name} - Season ${tmdbId.season} Episode ${tmdbId.episode}` : name;

    const $ = cheerio.load(await this.search(ctx, tmdbId.season ? `${name} season ${tmdbId.season} episode ${tmdbId.episode}` : name));

    const pageUrl = $('a.item-poster[href]')
      .filter((_i, el) => normalize(($(el).attr('aria-label') as string).replace(/^Преглед на /, '')) === normalize(label))
      .filter((_i, el) => {
        if (tmdbId.season) {
          return true;
        }

        const yearMatch = ($('img[alt]', el).attr('alt') as string).match(/\((\d{4})\)/);

        return !!yearMatch && Math.abs(parseInt(yearMatch[1] as string) - year) <= 1;
      })
      .attr('href');
    if (!pageUrl) {
      return [];
    }

    const title = tmdbId.season ? `${name} ${tmdbId.season}x${tmdbId.episode}` : `${name} (${year})`;

    const html = await this.fetcher.text(ctx, new URL(pageUrl));

    // e.g. {trailer:"https://www.youtube.com/embed/…",vdn:"https://vidon.to/e/…",voe:"https://voe.sx/e/…",ytb:""}
    const players = html.match(/\{trailer:("[^"]*"[^}]*)\}/)?.[1] ?? /* istanbul ignore next */ '';

    return [...new Set(players.matchAll(/(\w+):"(https?:\/\/[^"]+)"/g).map(match => match[2] as string))]
      .map(url => ({ url: new URL(url), meta: { countryCodes: [CountryCode.multi], referer: pageUrl, title } }));
  };

  private async search(ctx: Context, keyword: string): Promise<string> {
    const form = new URLSearchParams();
    form.append('do', 'search');
    form.append('subaction', 'search');
    form.append('story', keyword);

    return await this.fetcher.textPost(ctx, new URL('/index.php?do=search', this.baseUrl), form.toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Referer': `${this.baseUrl}/` },
    });
  }
}
