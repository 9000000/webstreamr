import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { AnimeMapping, Fetcher, getAnimeMapping, Id, parseJsonParseLiteral } from '../utils';
import { Source, SourceResult } from './Source';

interface AniZoneSearchItemPartial {
  url: string;
  main_title: string;
  title_list: Record<string, string>;
  type: string;
  start_year: number | null;
}

export class AniZone extends Source {
  public readonly id = 'anizone';

  public readonly label = 'AniZone';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  // multi-audio HLS, Japanese audio plus dubs when available, softsubs in many languages
  public readonly countryCodes: CountryCode[] = [CountryCode.multi, CountryCode.ja, CountryCode.en];

  public readonly baseUrl = 'https://anizone.to';

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, type: ContentType, id: Id): Promise<SourceResult[]> {
    const mapping = await getAnimeMapping(ctx, this.fetcher, id);
    if (!mapping) {
      return [];
    }

    const item = await this.findItem(ctx, type, mapping);
    if (!item) {
      return [];
    }

    // movies are listed with a single episode
    const pageUrl = new URL(`${new URL(item.url).pathname}/${mapping.episode ?? 1}`, this.baseUrl);
    const title = mapping.episode ? `${item.main_title} - Episode ${mapping.episode}` : item.main_title;

    return [{ url: pageUrl, meta: { countryCodes: [CountryCode.multi], referer: `${this.baseUrl}/`, title } }];
  }

  private async findItem(ctx: Context, type: ContentType, mapping: AnimeMapping): Promise<AniZoneSearchItemPartial | undefined> {
    const titles = new Set(mapping.titles.map(normalizeTitle));

    for (const query of buildQueries(mapping.titles)) {
      const searchUrl = new URL(`/anime?search=${encodeURIComponent(query)}`, this.baseUrl);
      const items = (parseJsonParseLiteral(await this.fetcher.text(ctx, searchUrl), 'items: ') ?? []) as AniZoneSearchItemPartial[];

      const scoredItems = items
        .filter(item => (item.type === 'Movie') === (type === 'movie'))
        .map(item => ({ item, score: scoreItem(item, titles, mapping.year) }))
        .filter(({ score }) => score >= 2)
        .sort((a, b) => b.score - a.score);

      if (scoredItems.length) {
        return (scoredItems[0] as { item: AniZoneSearchItemPartial }).item;
      }
    }

    return undefined;
  }
}

const normalizeTitle = (title: string): string => title.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

// AniZone search is a plain substring match which breaks on punctuation (e.g. "Journey's" vs "Journey`s") and season suffixes,
// so the titles are also tried cut down to their leading part
const buildQueries = (titles: string[]): string[] => [...new Set(
  titles
    .filter(title => /^[\x20-\x7e’]+$/.test(title))
    .slice(0, 3)
    .flatMap((title) => {
      const withoutSeason = title.replace(/\s+(\d+(st|nd|rd|th)\s+season|season\s+\d+|part\s+\d+)$/i, '').trim();

      return [withoutSeason, (withoutSeason.split(/[:'’`!?.,(]/)[0] as string).trim()];
    })
    .filter(query => query.length >= 3),
)].slice(0, 4);

// an exact title match is worth 2, the start year 2 (or 1 when off by one): sequels share titles with the first season, the year tells them apart
const scoreItem = (item: AniZoneSearchItemPartial, titles: Set<string>, year: number | undefined): number => {
  const titleScore = Object.values(item.title_list).some(title => titles.has(normalizeTitle(title))) ? 2 : 0;

  if (year === undefined || item.start_year === null) {
    return titleScore;
  }

  const yearDiff = Math.abs(item.start_year - year);

  return yearDiff === 0 ? titleScore + 2 : yearDiff === 1 ? titleScore + 1 : 0;
};
