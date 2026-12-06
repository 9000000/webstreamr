import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Fetcher, getImdbId, getTmdbId, getTmdbNameAndYear, Id, ImdbId } from '../utils';
import { Source, SourceResult } from './Source';

interface KinoKingServer {
  id: string;
  name: string;
  is_group: boolean;
  mirrors: string[];
}

interface KinoKingEpisode {
  season_number: number;
  episode_number: number;
  video_links: string | null;
}

const MAX_CANDIDATES = 3;
const MAX_URLS = 20;

export class KinoKing extends Source {
  public readonly id = 'kinoking';

  public readonly label = 'KinoKing';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.de];

  public readonly baseUrl = 'https://kinoking.cc';

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const imdbId = await getImdbId(ctx, this.fetcher, id);
    const tmdbId = await getTmdbId(ctx, this.fetcher, id);

    const [name, year] = await getTmdbNameAndYear(ctx, this.fetcher, tmdbId, 'de');

    const page = await this.fetchPage(ctx, name, imdbId);
    if (!page) {
      return [];
    }

    const title = imdbId.season ? `${name} ${imdbId.season}x${imdbId.episode}` : `${name} (${year})`;

    const urls = imdbId.season
      ? await this.findEpisodeUrls(ctx, page.url, imdbId)
      : this.findMovieUrls(page.html);

    return [...new Set(urls)]
      .slice(0, MAX_URLS)
      .map(url => ({ url: new URL(url), meta: { countryCodes: [CountryCode.de], referer: page.url.href, title } }));
  };

  private readonly fetchPage = async (ctx: Context, keyword: string, imdbId: ImdbId): Promise<{ url: URL; html: string } | undefined> => {
    const searchHtml = await this.fetcher.text(ctx, new URL(`/index.php?search=${encodeURIComponent(keyword)}`, this.baseUrl));

    const pageType = imdbId.season ? 'series' : 'movie';
    const paths = [...new Set(
      Array.from(searchHtml.matchAll(/trackHistoryAndGo\(this, '([a-z]+)\.php\?id=(\d+)'\)/g))
        .filter(match => match[1] === pageType)
        .map(match => `/${match[1]}.php?id=${match[2]}`),
    )].slice(0, MAX_CANDIDATES);

    for (const path of paths) {
      const url = new URL(path, this.baseUrl);
      const html = await this.fetcher.text(ctx, url);
      if (html.includes(imdbId.id)) {
        return { url, html };
      }
    }

    return undefined;
  };

  private readonly findMovieUrls = (html: string): string[] => {
    const servers = this.parseJsonArray<KinoKingServer>(html, 'const SERVERS');

    return servers
      // ungrouped entries are the curated primary/live mirrors, groups are only trusted when tagged German
      .filter(server => (!server.is_group || server.name.includes('(DE)')) && !server.name.includes('HLS'))
      .flatMap(server => server.mirrors)
      .filter(url => this.isHosterUrl(url));
  };

  private readonly findEpisodeUrls = async (ctx: Context, seriesUrl: URL, imdbId: ImdbId): Promise<string[]> => {
    const seasonUrl = new URL(seriesUrl);
    seasonUrl.searchParams.set('season', `${imdbId.season}`);

    const html = await this.fetcher.text(ctx, seasonUrl);

    const episode = this.parseJsonArray<KinoKingEpisode>(html, 'allEpisodesData')
      .find(episode => episode.season_number === imdbId.season && episode.episode_number === imdbId.episode);

    return (episode?.video_links ?? '')
      .split(',')
      .map(url => url.trim())
      .filter(url => this.isHosterUrl(url));
  };

  private readonly isHosterUrl = (url: string): boolean => {
    // other add-on sources (meinecloud) and multi-server aggregators are handled elsewhere or unsupported
    return /^https?:\/\//.test(url) && !/meinecloud|vidsync|cinesrc|kinoking|rb\.gy|bit\.ly|is\.gd/.test(url);
  };

  private readonly parseJsonArray = <T>(html: string, variable: string): T[] => {
    const match = html.match(new RegExp(`${variable}\\s*=\\s*(\\[.*\\]);\\s*$`, 'm')) as RegExpMatchArray;

    return JSON.parse(match[1] as string) as T[];
  };
}
