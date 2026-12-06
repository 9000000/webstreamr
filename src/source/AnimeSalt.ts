import * as cheerio from 'cheerio';
import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Fetcher, getTmdbId, getTmdbNameAndYear, Id } from '../utils';
import { Source, SourceResult } from './Source';

// search results carry the available dubs as category-<language> classes
const categoryCountryCodes: Record<string, CountryCode> = {
  english: CountryCode.en,
  hindi: CountryCode.hi,
  japanese: CountryCode.ja,
  kannada: CountryCode.kn,
  malayalam: CountryCode.ml,
  tamil: CountryCode.ta,
  telugu: CountryCode.te,
};

export class AnimeSalt extends Source {
  public readonly id = 'animesalt';

  public readonly label = 'AnimeSalt';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi, CountryCode.hi, CountryCode.ta, CountryCode.te];

  public readonly baseUrl = 'https://animesalt.cx';

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const tmdbId = await getTmdbId(ctx, this.fetcher, id);
    const [name, , originalName] = await getTmdbNameAndYear(ctx, this.fetcher, tmdbId, 'en');

    const searchUrl = new URL(`/?s=${encodeURIComponent(name)}`, this.baseUrl);
    const $search = cheerio.load(await this.fetcher.text(ctx, searchUrl));

    const names = [this.normalize(name), this.normalize(originalName)];
    const pathPrefix = tmdbId.season ? '/series/' : '/movies/';

    const result = $search('li[id^="post-"]')
      .filter((_i, el) => names.includes(this.normalize($search('.entry-title', el).text())))
      .filter((_i, el) => new URL($search('a.lnk-blk', el).attr('href') as string, this.baseUrl).pathname.startsWith(pathPrefix))
      .first();

    if (!result.length) {
      return [];
    }

    let pageUrl = new URL($search('a.lnk-blk', result).attr('href') as string, this.baseUrl);
    if (tmdbId.season) {
      // episodes live at /episode/<series slug>-<season>x<episode>/
      const slug = pageUrl.pathname.split('/').filter(part => part).at(-1) as string;
      pageUrl = new URL(`/episode/${slug}-${tmdbId.season}x${tmdbId.episode}/`, this.baseUrl);
    }

    const countryCodes = [
      CountryCode.multi,
      ...(result.attr('class') as string).split(' ')
        .map(className => categoryCountryCodes[className.replace(/^category-/, '')])
        .filter(countryCode => countryCode !== undefined),
    ];

    const $ = cheerio.load(await this.fetcher.text(ctx, pageUrl));
    const title = $('title').first().text().trim();

    // the other player (abyssplayer) is not supported, ravok serves all dubs in one multi-audio stream
    const embedUrls = $('iframe')
      .map((_i, el) => $(el).attr('data-src'))
      .toArray()
      .filter(src => /\/\/[^/]*ravok\.[a-z]+\/video\//.test(src));

    return [...new Set(embedUrls)].map(embedUrl => ({
      url: new URL(embedUrl),
      meta: { countryCodes, referer: pageUrl.href, title },
    }));
  }

  private readonly normalize = (value: string): string => value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}
