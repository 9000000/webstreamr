import * as cheerio from 'cheerio';
import levenshtein from 'fast-levenshtein';
import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Fetcher, getTmdbId, getTmdbNameAndYear, Id, TmdbId } from '../utils';
import { Source, SourceResult } from './Source';

interface WpSearchResult {
  link: string;
  title: { rendered: string };
}

const languageCountryCodes: Record<string, CountryCode> = {
  english: CountryCode.en,
  hindi: CountryCode.hi,
  kannada: CountryCode.kn,
  malayalam: CountryCode.ml,
  tamil: CountryCode.ta,
  telugu: CountryCode.te,
};

export class TamilYogi extends Source {
  public readonly id = 'tamilyogi';

  public readonly label = 'TamilYogi';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.ta, CountryCode.hi];

  public readonly baseUrl = 'https://tamilyogi.futbol';

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const tmdbId = await getTmdbId(ctx, this.fetcher, id);

    const [name, year] = await getTmdbNameAndYear(ctx, this.fetcher, tmdbId, 'en');

    const pageUrls = await this.searchPageUrls(ctx, tmdbId, name, year);

    const results = await Promise.all(pageUrls.map(pageUrl => this.extractFromPage(ctx, tmdbId, pageUrl)));

    return results.flat();
  }

  private async searchPageUrls(ctx: Context, tmdbId: TmdbId, name: string, year: number): Promise<URL[]> {
    const postType = tmdbId.season ? 'tvshows' : 'movies';
    const searchUrl = new URL(`/wp-json/wp/v2/${postType}?search=${encodeURIComponent(name.replace(/[:\-–]/g, ' ').trim())}&_fields=link,title&per_page=20`, this.baseUrl);

    const searchResults = await this.fetcher.json(ctx, searchUrl) as WpSearchResult[];

    return searchResults
      .filter(({ title }) => {
        const rendered = cheerio.load(title.rendered).text();

        const titleYear = parseInt(rendered.match(/\b(19|20)\d{2}\b/)?.[0] ?? '');
        if (!tmdbId.season && titleYear && Math.abs(titleYear - year) > 1) {
          return false;
        }

        if (tmdbId.season) {
          const titleSeason = parseInt(rendered.match(/season\s*0*(\d+)/i)?.[1] ?? '');
          if (titleSeason && titleSeason !== tmdbId.season) {
            return false;
          }
        }

        const cleanTitle = rendered
          .replace(/\s*\(?\b(19|20)\d{2}\b.*$/, '') // "Invictus (2009)", "Hope 2026 Season 01 (Tamil Dubbed)"
          .replace(/\s*season\s*\d+.*$/i, '')
          .trim();

        return levenshtein.get(cleanTitle.toLowerCase(), name.toLowerCase(), { useCollator: true }) < 3;
      })
      .map(({ link }) => new URL(link));
  }

  private async extractFromPage(ctx: Context, tmdbId: TmdbId, pageUrl: URL): Promise<SourceResult[]> {
    const html = await this.fetcher.text(ctx, pageUrl);

    const $ = cheerio.load(html);

    if (!tmdbId.season) {
      const tmdbLink = $('a[href*="themoviedb.org/movie/"]').attr('href');
      if (tmdbLink && !tmdbLink.match(new RegExp(`/movie/${tmdbId.id}(\\D|$)`))) {
        return [];
      }
    }

    const title = $('h1').first().text().trim();

    let $servers = $('button.cpx-server[data-url]');
    if (tmdbId.season) {
      const episodeServers = $servers.filter((_i, el) => $(el).attr('data-ep') === `s${tmdbId.season}e${tmdbId.episode}`);

      $servers = episodeServers.length
        ? episodeServers
        : $servers.filter((_i, el) => {
            const serverName = String($(el).attr('data-server-name'));

            return parseInt(serverName.match(/\bep(?:i|isode)?\.?\s*0*(\d+)/i)?.[1] ?? '') === tmdbId.episode;
          });
    }

    const languageOf = (el: Parameters<typeof $>[0]) => String($(el).attr('data-lang')).toLowerCase();

    return $servers
      .filter((_i, el) => languageOf(el) in languageCountryCodes)
      .map((_i, el) => {
        return {
          url: new URL($(el).attr('data-url') as string),
          meta: {
            countryCodes: [languageCountryCodes[languageOf(el)] as CountryCode],
            referer: pageUrl.href,
            title: tmdbId.season ? `${title} ${tmdbId.formatSeasonAndEpisode()}` : title,
          },
        };
      })
      .toArray();
  }
}
