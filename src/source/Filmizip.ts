import * as cheerio from 'cheerio';
import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Fetcher, getTmdbId, getTmdbNameAndYear, Id } from '../utils';
import { Source, SourceResult } from './Source';

interface SearchResult {
  url: URL;
  title: string;
  year: number;
  season: number | undefined;
}

const normalize = (value: string): string => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

export class Filmizip extends Source {
  public readonly id = 'filmizip';

  public readonly label = 'Filmizip';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi];

  public readonly baseUrl = 'https://filmizip.com';

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const tmdbId = await getTmdbId(ctx, this.fetcher, id);

    const [name, year] = await getTmdbNameAndYear(ctx, this.fetcher, tmdbId);

    const results = (await this.search(ctx, name)).filter(result => normalize(result.title) === normalize(name));

    const result = tmdbId.season
      ? results.find(result => result.url.pathname.startsWith('/seriali/') && result.season === tmdbId.season)
      : results.find(result => result.url.pathname.startsWith('/filmi/') && Math.abs(result.year - year) <= 1);
    if (!result) {
      return [];
    }

    const title = tmdbId.season ? `${name} ${tmdbId.season}x${tmdbId.episode}` : `${name} (${year})`;

    const html = await this.fetcher.text(ctx, result.url);
    const $ = cheerio.load(html);

    const userHash = html.match(/dle_login_hash = '([a-f0-9]+)'/)?.[1] ?? /* istanbul ignore next */ '';
    const newsId = (result.url.pathname.split('/').at(-1) as string).split('-')[0] as string;

    let links: string[];
    if (tmdbId.season) {
      const source = $(`.tabs-block__series span[data-tv_link="${tmdbId.episode}"]`).attr('data-source');
      if (!source) {
        return [];
      }

      links = source.split(',').map(num => `video${num.trim()}`);
    } else {
      links = $('.tabs-block__select span[data-link]').map((_i, el) => $(el).attr('data-link') as string).toArray();
    }

    const embedUrls = await Promise.all(links.map(async (link) => {
      const playerUrl = new URL('/player.html', this.baseUrl);
      playerUrl.searchParams.set('link', link);
      if (tmdbId.season) {
        playerUrl.searchParams.set('tv', `${tmdbId.episode}`);
      }
      playerUrl.searchParams.set('news_id', newsId);
      playerUrl.searchParams.set('user_hash', userHash);

      const playerHtml = await this.fetcher.text(ctx, playerUrl, { headers: { Referer: result.url.href } });

      return cheerio.load(playerHtml)('iframe[src]').attr('src');
    }));

    return [...new Set(embedUrls.filter((url): url is string => !!url && /^https?:\/\//.test(url)))]
      .map(url => ({ url: new URL(url), meta: { countryCodes: [CountryCode.multi], referer: result.url.href, title } }));
  };

  private async search(ctx: Context, keyword: string): Promise<SearchResult[]> {
    const searchUrl = new URL('/index.php', this.baseUrl);
    searchUrl.searchParams.set('do', 'search');
    searchUrl.searchParams.set('subaction', 'search');
    searchUrl.searchParams.set('story', keyword);

    const $ = cheerio.load(await this.fetcher.text(ctx, searchUrl));

    return $('.poster > a[href]')
      .map((_i, el) => {
        const seasonMatch = $('.poster__season', el).text().match(/(\d+)/);

        return {
          url: new URL($(el).attr('href') as string, this.baseUrl),
          title: $('img[alt]', el).attr('alt') as string,
          year: parseInt($('.poster__info', el).text()),
          season: seasonMatch ? parseInt(seasonMatch[1] as string) : undefined,
        };
      })
      .toArray()
      .filter(result => result.title);
  }
}
