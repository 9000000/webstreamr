import { ContentType } from 'stremio-addon-sdk';
import { NotFoundError } from '../error';
import { Context, CountryCode } from '../types';
import { Fetcher, getImdbId, getTmdbId, getTmdbNameAndYear, Id, ImdbId } from '../utils';
import { Source, SourceResult } from './Source';

const MAX_CANDIDATES = 3;

interface Filmi9Record {
  title: string;
  year: number;
  type: 'movie' | 'series';
  slug: string;
}

interface Filmi9Source {
  url: string;
}

interface Filmi9Episode {
  episodeNumber: number;
  videoUrl: string;
  sources: Filmi9Source[];
}

interface Filmi9Movie {
  imdb_id: string;
  videoUrl: string;
  sources: Filmi9Source[];
  episodes: Filmi9Episode[];
}

const normalize = (value: string): string => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

// Next.js streams its data in self.__next_f.push([1,"..."]) chunks, joined they contain plain JSON
const extractPayload = (html: string): string => html
  .matchAll(/self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g)
  .map(match => JSON.parse(`"${match[1]}"`) as string)
  .toArray()
  .join('');

// returns the JSON value (object or array) starting at the first char after `key`
const extractJsonValue = <T>(payload: string, key: string): T => {
  const start = payload.indexOf(key);
  /* istanbul ignore if */
  if (start === -1) {
    throw new NotFoundError();
  }

  let depth = 0;
  let inString = false;
  for (let i = start + key.length - 1; i < payload.length; i++) {
    const char = payload[i];
    if (inString) {
      if (char === '\\') {
        i++;
      } else if (char === '"') {
        inString = false;
      }
    } else if (char === '"') {
      inString = true;
    } else if (char === '{' || char === '[') {
      depth++;
    } else if (char === '}' || char === ']') {
      depth--;
      if (depth === 0) {
        return JSON.parse(payload.slice(start + key.length - 1, i + 1)) as T;
      }
    }
  }

  /* istanbul ignore next */
  throw new NotFoundError();
};

/** filmi9.com and vsichkifilmi.net share the same catalogue and backend. */
export class Filmi9 extends Source {
  public readonly id = 'filmi9';

  public readonly label = 'Filmi9';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi];

  public readonly baseUrl = 'https://filmi9.com';

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const imdbId = await getImdbId(ctx, this.fetcher, id);
    const tmdbId = await getTmdbId(ctx, this.fetcher, id);

    const [name, year] = await getTmdbNameAndYear(ctx, this.fetcher, tmdbId);

    const records = await this.search(ctx, name);

    if (imdbId.season) {
      return this.handleSeries(ctx, records, name, imdbId);
    }

    const title = `${name} (${year})`;

    const candidates = records
      .filter(record => record.type === 'movie' && Math.abs(record.year - year) <= 1)
      .filter(record => normalize(record.title.split(' / ')[0] as string) === normalize(name))
      .slice(0, MAX_CANDIDATES);

    for (const candidate of candidates) {
      const pageUrl = new URL(`/film/${candidate.slug}`, this.baseUrl);
      const movie = extractJsonValue<Filmi9Movie>(extractPayload(await this.fetcher.text(ctx, pageUrl)), '"movie":{');
      // older entries carry no imdb id
      if (movie.imdb_id && movie.imdb_id !== imdbId.id) {
        continue;
      }

      return this.buildResults(movie, pageUrl, title);
    }

    return [];
  };

  private async handleSeries(ctx: Context, records: Filmi9Record[], name: string, imdbId: ImdbId): Promise<SourceResult[]> {
    const prefix = normalize(`${name} Season ${imdbId.season}`);

    const record = records.find(record => record.type === 'series' && normalize(record.title.split(' / ')[0] as string) === prefix);
    if (!record) {
      return [];
    }

    const pageUrl = new URL(`/serial/${record.slug}`, this.baseUrl);
    const serial = extractJsonValue<Filmi9Movie>(extractPayload(await this.fetcher.text(ctx, pageUrl)), '"serial":{');

    const episode = serial.episodes.find(episode => episode.episodeNumber === imdbId.episode);
    if (!episode) {
      return [];
    }

    return this.buildResults(episode, pageUrl, `${name} ${imdbId.season}x${imdbId.episode}`);
  }

  private buildResults(item: Filmi9Movie | Filmi9Episode, pageUrl: URL, title: string): SourceResult[] {
    return [...new Set([...item.sources.map(source => source.url), item.videoUrl])]
      .filter(url => /^https?:\/\//.test(url))
      .map(url => ({ url: new URL(url), meta: { countryCodes: [CountryCode.multi], referer: pageUrl.href, title } }));
  }

  private async search(ctx: Context, keyword: string): Promise<Filmi9Record[]> {
    const html = await this.fetcher.text(ctx, new URL(`/search?term=${encodeURIComponent(keyword)}`, this.baseUrl));

    return extractJsonValue<Filmi9Record[]>(extractPayload(html), '"results":[');
  }
}
