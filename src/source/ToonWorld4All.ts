import * as cheerio from 'cheerio';
import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode, Meta } from '../types';
import { Fetcher, findCountryCodes, getTmdbId, getTmdbNameAndYear, Id, TmdbId } from '../utils';
import { Source, SourceResult } from './Source';

interface SearchResultPartial {
  title: string;
  url: string;
  subtype: string;
}

interface ArchivePropsPartial {
  data: {
    data: {
      metadata: { show: string; season: number; episode: number };
      encodes: {
        resolution: string;
        size: string;
        readable: { codec: string };
        files: { host: string; link: string }[];
      }[];
    };
  };
}

interface RedirectPropsPartial {
  link?: { domain: string; hidden: string };
}

export class ToonWorld4All extends Source {
  public readonly id = 'toonworld4all';

  public readonly label = 'ToonWorld4All';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi, CountryCode.hi, CountryCode.ta, CountryCode.te];

  public readonly baseUrl = 'https://toonworld4all.me';

  private readonly archiveUrl = 'https://archive.toonworld4all.me';

  // the archive also lists GDFlix, Filepress, MEGA and AppDrive links, which we do not extract
  private readonly supportedHosts = /hubcloud/i;

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const tmdbId = await getTmdbId(ctx, this.fetcher, id);

    const postUrls = await this.fetchPostUrls(ctx, tmdbId);

    const archiveUrls = (await Promise.all(postUrls.map(postUrl => this.fetchArchiveUrl(ctx, postUrl, tmdbId))))
      .filter((archiveUrl): archiveUrl is { url: URL; meta: Meta } => archiveUrl !== undefined);

    const uniqueArchiveUrls = [...new Map(archiveUrls.map(archiveUrl => [archiveUrl.url.href, archiveUrl])).values()];

    return (await Promise.all(uniqueArchiveUrls.map(({ url, meta }) => this.handleArchive(ctx, url, meta)))).flat();
  };

  private readonly fetchPostUrls = async (ctx: Context, tmdbId: TmdbId): Promise<URL[]> => {
    const [name, year] = await getTmdbNameAndYear(ctx, this.fetcher, tmdbId, 'en');

    const searchUrl = new URL('/wp-json/wp/v2/search', this.baseUrl);
    searchUrl.searchParams.set('search', name);
    searchUrl.searchParams.set('per_page', '20');

    const searchResults = await this.fetcher.json(ctx, searchUrl) as SearchResultPartial[];

    const normalizedName = this.normalize(name);
    const seasonPattern = new RegExp(`\\bSeason\\s*0*${tmdbId.season}\\b`, 'i');

    return searchResults
      .filter(searchResult => searchResult.subtype === 'post')
      .filter((searchResult) => {
        const title = cheerio.load(searchResult.title).text();

        if (tmdbId.season) {
          const seasonIndex = title.search(/\bSeason\s*\d+/i);
          if (seasonIndex === -1 || !seasonPattern.test(title)) {
            return false;
          }

          return this.normalize(title.slice(0, seasonIndex).replace(/\(\d{4}\)/, '')) === normalizedName;
        }

        const yearMatch = title.match(/^(.*?)\((\d{4})\)/);
        if (!yearMatch || /\bSeason\s*\d+/i.test(title)) {
          return false;
        }

        return this.normalize(yearMatch[1] as string) === normalizedName && Math.abs(parseInt(yearMatch[2] as string) - year) <= 1;
      })
      .map(searchResult => new URL(searchResult.url));
  };

  private readonly fetchArchiveUrl = async (ctx: Context, postUrl: URL, tmdbId: TmdbId): Promise<{ url: URL; meta: Meta } | undefined> => {
    const html = await this.fetcher.text(ctx, postUrl);
    const $ = cheerio.load(html);

    const meta: Meta = {
      countryCodes: [...new Set([CountryCode.multi, ...findCountryCodes($('h1').first().text())])],
      referer: postUrl.href,
    };

    const archiveHrefs = $(`a[href^="${this.archiveUrl}/"]`).map((_i, el) => $(el).attr('href') as string).toArray();

    if (!tmdbId.season) {
      const movieHref = archiveHrefs.find(href => href.includes('/movie/'));

      return movieHref ? { url: new URL(movieHref), meta } : undefined;
    }

    // episode links look like https://archive.toonworld4all.me/episode/<slug>-<season>x<episode>
    const episodes = [...new Set(archiveHrefs)]
      .map(href => ({ href, match: href.match(/\/episode\/.+-(\d+)x(\d+)$/) }))
      .filter(({ match }) => match && parseInt(match[1] as string) === tmdbId.season)
      .map(({ href, match }) => ({ href, episode: parseInt((match as RegExpMatchArray)[2] as string) }))
      .sort((a, b) => a.episode - b.episode);

    let episode = episodes.find(episode => episode.episode === tmdbId.episode);

    // some seasons continue the absolute episode numbering (e.g. Bleach S05 starts at 92)
    if (!episode && episodes.length && (episodes[0] as { episode: number }).episode > 1) {
      episode = episodes[(tmdbId.episode as number) - 1];
    }

    return episode ? { url: new URL(episode.href), meta } : undefined;
  };

  private readonly handleArchive = async (ctx: Context, archiveUrl: URL, meta: Meta): Promise<SourceResult[]> => {
    const html = await this.fetcher.text(ctx, archiveUrl, { headers: { Referer: meta.referer as string } });
    const props = this.parseProps<ArchivePropsPartial>(html);
    if (!props) {
      return [];
    }

    const { metadata, encodes } = props.data.data;

    const files = encodes.flatMap(encode => encode.files
      .filter(file => this.supportedHosts.test(file.host))
      .map(file => ({ encode, file })));

    const results = await Promise.all(files.map(async ({ encode, file }): Promise<SourceResult | undefined> => {
      const redirectUrl = new URL(file.link, archiveUrl);
      const redirectHtml = await this.fetcher.text(ctx, redirectUrl, { headers: { Referer: archiveUrl.href } });
      const link = this.parseProps<RedirectPropsPartial>(redirectHtml)?.link;
      if (!link) {
        return undefined;
      }

      const episodeSuffix = metadata.episode ? ` S${String(metadata.season).padStart(2, '0')}E${String(metadata.episode).padStart(2, '0')}` : '';

      return {
        url: new URL(`${link.domain}${link.hidden}`),
        meta: {
          ...meta,
          bytes: parseInt(encode.size),
          height: parseInt(encode.resolution),
          referer: archiveUrl.href,
          title: `${metadata.show}${episodeSuffix} ${encode.readable.codec}`,
        },
      };
    }));

    return results.filter((result): result is SourceResult => result !== undefined);
  };

  private readonly parseProps = <T>(html: string): T | undefined => {
    const match = html.match(/window\.__PROPS__\s*=\s*(\{.*?\});\s*<\/script>/s);

    return match ? JSON.parse(match[1] as string) as T : undefined;
  };

  private readonly normalize = (value: string): string => value
    .normalize('NFKD')
    .replace(/&/g, 'and')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}
