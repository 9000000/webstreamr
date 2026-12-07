import * as cheerio from 'cheerio';
import levenshtein from 'fast-levenshtein';
import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Fetcher, getTmdbId, getTmdbNameAndYear, Id, TmdbId } from '../utils';
import { Source, SourceResult } from './Source';

interface WpSearchResult {
  title: string;
  url: string;
}

interface ParsedTitle {
  name: string;
  year: number | undefined;
  season: number | undefined;
  episode: number | undefined;
  dubbed: boolean;
}

const SEASON_ORDINALS: Record<string, number> = {
  الاول: 1,
  الثاني: 2,
  الثالث: 3,
  الرابع: 4,
  الخامس: 5,
  السادس: 6,
  السابع: 7,
  الثامن: 8,
  التاسع: 9,
  العاشر: 10,
};

// besides MyCima's own MP4 player, posts embed hosters we have extractors for
const SUPPORTED_HOSTS = /filemoon|vidhide|mixdrop|mxdrop/;

export class MyCima extends Source {
  public readonly id = 'mycima';

  public readonly label = 'MyCima';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  // most titles keep their original audio with burned-in Arabic subtitles, which is how the site is watched
  public readonly countryCodes: CountryCode[] = [CountryCode.ar];

  public readonly baseUrl = 'https://mycima.house';

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const tmdbId = await getTmdbId(ctx, this.fetcher, id);

    const [name, year] = await getTmdbNameAndYear(ctx, this.fetcher, tmdbId, 'en');

    const posts = await this.searchPosts(ctx, tmdbId, name, year);

    const results = await Promise.all(posts.map(({ url, parsedTitle }) => this.extractFromPost(ctx, tmdbId, url, parsedTitle, name, year)));

    return results.flat();
  }

  private async searchPosts(ctx: Context, tmdbId: TmdbId, name: string, year: number): Promise<{ url: URL; parsedTitle: ParsedTitle }[]> {
    const query = tmdbId.season ? `${name} الحلقة ${tmdbId.episode}` : name;
    const searchUrl = new URL(`/wp-json/wp/v2/search?search=${encodeURIComponent(query)}&per_page=50`, this.baseUrl);

    const searchResults = await this.fetcher.json(ctx, searchUrl) as WpSearchResult[];

    return searchResults
      .map(({ title, url }) => ({ url: new URL(url), parsedTitle: parseTitle(cheerio.load(title).text()) }))
      .filter((post): post is { url: URL; parsedTitle: ParsedTitle } => {
        const { parsedTitle } = post;
        if (!parsedTitle) {
          return false;
        }

        if (tmdbId.season) {
          if (parsedTitle.season !== tmdbId.season || parsedTitle.episode !== tmdbId.episode) {
            return false;
          }
        } else if (parsedTitle.episode !== undefined || (parsedTitle.year && Math.abs(parsedTitle.year - year) > 1)) {
          return false;
        }

        return levenshtein.get(normalizeName(parsedTitle.name), normalizeName(name), { useCollator: true }) < 3;
      });
  }

  private async extractFromPost(ctx: Context, tmdbId: TmdbId, url: URL, parsedTitle: ParsedTitle, name: string, year: number): Promise<SourceResult[]> {
    const html = await this.fetcher.text(ctx, url);
    const $ = cheerio.load(html);

    const title = [
      tmdbId.season ? `${name} ${tmdbId.formatSeasonAndEpisode()}` : `${name} (${year})`,
      parsedTitle.dubbed ? 'Arabic dub' : 'Arabic subs',
    ].join(' · ');

    return $('[data-watch]')
      .map((_i, el) => new URL($(el).attr('data-watch') as string))
      .toArray()
      .filter(watchUrl => watchUrl.searchParams.has('edn_player') || SUPPORTED_HOSTS.test(watchUrl.host))
      .map(watchUrl => ({ url: watchUrl, meta: { countryCodes: [CountryCode.ar], referer: `${this.baseUrl}/`, title } }));
  }
}

// e.g. "مشاهدة فيلم Mulan 1998 مترجم", "مسلسل لعبة الحبار Squid Game الموسم الثاني الحلقة 1 مترجمة"
const parseTitle = (title: string): ParsedTitle | undefined => {
  const latinMatch = title.match(/[A-Za-z0-9][A-Za-z0-9 :'’&.,!?-]*[A-Za-z0-9!?]/);
  if (!latinMatch) {
    return undefined;
  }

  const yearMatch = latinMatch[0].match(/\s((?:19|20)\d{2})$/);
  const name = yearMatch ? latinMatch[0].slice(0, -yearMatch[0].length) : latinMatch[0];

  const episodeMatch = title.match(/الحلقة\s*(\d+)/);
  const seasonMatch = title.replace(/[أإ]/g, 'ا').match(/الموسم\s+(\d+|ال\S+)/);
  const season = seasonMatch ? parseInt(seasonMatch[1] as string) || SEASON_ORDINALS[seasonMatch[1] as string] : 1;

  return {
    name,
    year: yearMatch ? parseInt(yearMatch[1] as string) : undefined,
    season: episodeMatch ? season : undefined,
    episode: episodeMatch ? parseInt(episodeMatch[1] as string) : undefined,
    dubbed: /مدبلج/.test(title),
  };
};

const normalizeName = (name: string): string => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
