import * as cheerio from 'cheerio';
import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Fetcher, getImdbId, getTmdbId, getTmdbNameAndYear, Id, ImdbId } from '../utils';
import { Source, SourceResult } from './Source';

const MAX_CANDIDATES = 3;

export class Movie2k extends Source {
  public readonly id = 'movie2k';

  public readonly label = 'Movie2k';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.de];

  public readonly baseUrl = 'https://movie2k.cx';

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const imdbId = await getImdbId(ctx, this.fetcher, id);
    const tmdbId = await getTmdbId(ctx, this.fetcher, id);

    const [name, year] = await getTmdbNameAndYear(ctx, this.fetcher, tmdbId, 'de');

    const pageUrl = await this.fetchPageUrl(ctx, name, imdbId);
    if (!pageUrl) {
      return [];
    }

    const title = imdbId.season ? `${name} ${imdbId.season}x${imdbId.episode}` : `${name} (${year})`;

    const html = await this.fetcher.text(ctx, pageUrl);
    const $ = cheerio.load(html);

    let $mirrors;
    if (imdbId.season) {
      const episodeId = $('option[value]')
        .filter((_i, el) => $(el).text().trim().startsWith(`E${imdbId.episode}:`))
        .attr('value');
      if (!episodeId) {
        return [];
      }

      $mirrors = $(`[data-episode-id="${episodeId}"] a[onclick]`);
    } else {
      $mirrors = $('#movie-quality-section a[onclick]');
    }

    return [...new Set(
      $mirrors
        .map((_i, el) => ($(el).attr('onclick') as string).match(/loadMirror\('([^']+)'\)/)?.[1])
        .toArray()
        .filter(url => /^https?:\/\//.test(url)),
    )].map(url => ({ url: new URL(url), meta: { countryCodes: [CountryCode.de], referer: pageUrl.href, title } }));
  };

  private readonly fetchPageUrl = async (ctx: Context, keyword: string, imdbId: ImdbId): Promise<URL | undefined> => {
    const searchHtml = await this.fetcher.text(ctx, new URL(`/search?q=${encodeURIComponent(keyword)}`, this.baseUrl));

    const $ = cheerio.load(searchHtml);

    const paths = [...new Set(
      $('a[href^="/stream/"]')
        .map((_i, el) => $(el).attr('href') as string)
        .toArray()
        .filter(href => href.includes('type=series') === !!imdbId.season)
        .map(href => href.split('?')[0] as string),
    )];

    if (imdbId.season) {
      // series slugs end with a base64 encoded "<imdb id>-<hash>"
      const path = paths.find(path => Buffer.from(path.split('-').pop() as string, 'base64').toString().startsWith(`${imdbId.id}-`));
      if (!path) {
        return undefined;
      }

      const url = new URL(path, this.baseUrl);
      url.searchParams.set('type', 'series');
      url.searchParams.set('season', `${imdbId.season}`);
      url.searchParams.set('episode', `${imdbId.episode}`);

      return url;
    }

    for (const path of paths.slice(0, MAX_CANDIDATES)) {
      const url = new URL(path, this.baseUrl);
      if ((await this.fetcher.text(ctx, url)).includes(imdbId.id)) {
        return url;
      }
    }

    return undefined;
  };
}
