import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Fetcher, getImdbId, getTmdbId, getTmdbNameAndYear, Id } from '../utils';
import { Source, SourceResult } from './Source';

const PLAYER_DOMAIN_TTL = 43200000; // 12h

/**
 * Indian streaming site, every title comes with Hindi, English and often further dubs (Tamil, Telugu, Bengali).
 * Its player is keyed by IMDb ID, so no title search is needed. The player domain rotates, it is read from any title page.
 */
export class AllMovieLand extends Source {
  public readonly id = 'allmovieland';

  public readonly label = 'AllMovieLand';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi, CountryCode.bl, CountryCode.hi, CountryCode.ta, CountryCode.te];

  public readonly baseUrl = 'https://allmovieland.art';

  private readonly fetcher: Fetcher;

  private playerDomain: { url: URL; expiresAt: number } | undefined;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const imdbId = await getImdbId(ctx, this.fetcher, id);
    const tmdbId = await getTmdbId(ctx, this.fetcher, id);
    const [name, year] = await getTmdbNameAndYear(ctx, this.fetcher, tmdbId);

    const playerUrl = new URL(`/play/${imdbId.id}`, await this.getPlayerDomain(ctx));
    if (imdbId.season) {
      playerUrl.searchParams.set('s', `${imdbId.season}`);
      playerUrl.searchParams.set('e', `${imdbId.episode}`);
    }

    const title = imdbId.season ? `${name} ${tmdbId.formatSeasonAndEpisode()}` : `${name} (${year})`;

    return [{ url: playerUrl, meta: { countryCodes: [CountryCode.multi], referer: `${this.baseUrl}/`, title } }];
  };

  private async getPlayerDomain(ctx: Context): Promise<URL> {
    if (this.playerDomain && this.playerDomain.expiresAt > Date.now()) {
      return this.playerDomain.url;
    }

    const homeHtml = await this.fetcher.text(ctx, new URL('/', this.baseUrl));
    const titlePageMatch = homeHtml.match(/href="([^"]*\/\d+-[^"/]+\.html)"/);
    /* istanbul ignore if */
    if (!titlePageMatch) {
      throw new Error('AllMovieLand: no title page found on the home page');
    }

    const titleHtml = await this.fetcher.text(ctx, new URL(titlePageMatch[1] as string, this.baseUrl));
    const domainMatch = titleHtml.match(/AwsIndStreamDomain\s*=\s*'([^']+)'/);
    /* istanbul ignore if */
    if (!domainMatch) {
      throw new Error('AllMovieLand: player domain not found');
    }

    const url = new URL(domainMatch[1] as string);
    this.playerDomain = { url, expiresAt: Date.now() + PLAYER_DOMAIN_TTL };

    return url;
  }
}
