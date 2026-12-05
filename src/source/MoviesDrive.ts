import * as cheerio from 'cheerio';
import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode, Meta } from '../types';
import { Fetcher, findCountryCodes, getImdbId, Id, ImdbId } from '../utils';
import { Source, SourceResult } from './Source';

interface SearchResponsePartial {
  hits: {
    document: {
      imdb_id: string;
      permalink: string;
      post_title: string;
    };
  }[];
}

export class MoviesDrive extends Source {
  public readonly id = 'moviesdrive';

  public readonly label = 'MoviesDrive';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi, CountryCode.hi, CountryCode.ta, CountryCode.te];

  public readonly baseUrl = 'https://new5.moviesdrive.cyou';

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const imdbId = await getImdbId(ctx, this.fetcher, id);

    const pageUrls = await this.fetchPageUrls(ctx, imdbId);

    return (await Promise.all(pageUrls.map(pageUrl => this.handlePage(ctx, pageUrl, imdbId)))).flat();
  };

  private readonly handlePage = async (ctx: Context, pageUrl: URL, imdbId: ImdbId): Promise<SourceResult[]> => {
    const html = await this.fetcher.text(ctx, pageUrl);
    const $ = cheerio.load(html);

    // each quality is a heading describing the release, followed by a heading linking to its archive page
    const archives = $('h5 a[href*="/archive/"]')
      .filter((_i, el) => !imdbId.episode || !/zip/i.test($(el).text()))
      .map((_i, el) => {
        const releaseTitle = $(el).closest('h5').prevAll('h5').first().text();

        return {
          url: new URL($(el).attr('href') as string, pageUrl),
          meta: { countryCodes: [CountryCode.multi, ...findCountryCodes(releaseTitle)], referer: pageUrl.href },
        };
      })
      .toArray();

    return (await Promise.all(archives.map(archive => this.handleArchive(ctx, archive.url, archive.meta, imdbId)))).flat();
  };

  private readonly handleArchive = async (ctx: Context, archiveUrl: URL, meta: Meta, imdbId: ImdbId): Promise<SourceResult[]> => {
    const html = await this.fetcher.text(ctx, archiveUrl, { headers: { Referer: meta.referer as string } });
    const $ = cheerio.load(html);

    const linkSelector = 'a[href*="hubcloud"], a[href*="gdflix"]';

    // movie archives link hosters via (image) anchors anywhere in the content
    let hrefs: string[] = $(linkSelector).map((_i, el) => $(el).attr('href') as string).toArray();

    if (imdbId.episode) {
      // episode packs list "EpXX – quality [size]" headings, each followed by one heading per hoster link
      const episodeHeadingPattern = new RegExp(`^\\s*Ep(isode)?\\s*0*${imdbId.episode}\\b`, 'i');
      const anyEpisodeHeadingPattern = /^\s*Ep(isode)?\s*\d+/i;

      hrefs = [];
      let inEpisode = false;
      $('h5').each((_i, el) => {
        const text = $(el).text();
        if (anyEpisodeHeadingPattern.test(text)) {
          inEpisode = episodeHeadingPattern.test(text);
        } else if (inEpisode) {
          hrefs.push(...$(el).find(linkSelector).map((_j, a) => $(a).attr('href') as string).toArray());
        }
      });
    }

    return [...new Set(hrefs)].map(href => ({ url: new URL(href), meta: { ...meta, referer: archiveUrl.href } }));
  };

  private readonly fetchPageUrls = async (ctx: Context, imdbId: ImdbId): Promise<URL[]> => {
    const searchUrl = new URL(`/search.php?q=${encodeURIComponent(imdbId.id)}&page=1`, this.baseUrl);
    const searchResponse = await this.fetcher.json(ctx, searchUrl, { headers: { Referer: this.baseUrl } }) as SearchResponsePartial;

    const seasonPattern = new RegExp(`(Season\\s*0*${imdbId.season}|S0*${imdbId.season})\\b`, 'i');

    return searchResponse.hits
      .filter(hit => hit.document.imdb_id === imdbId.id && (!imdbId.season || seasonPattern.test(hit.document.post_title)))
      .map(hit => new URL(hit.document.permalink, this.baseUrl));
  };
}
