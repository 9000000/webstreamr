import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Fetcher, getTmdbId, getTmdbNameAndYear, Id } from '../utils';
import { Source, SourceResult } from './Source';

// vidnest.fun's API servers that hand out playable streams, others only return embeds or are offline
const SERVERS = ['yflix', 'rogflix', 'vidzee', 'flixhq', 'ophim', 'primesrc'];

export class Vidnest extends Source {
  public readonly id = 'vidnest';

  public readonly label = 'Vidnest';

  public override readonly useOnlyWithMaxUrlsFound = 1;

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi];

  public readonly baseUrl = 'https://promox.vidnest.fun';

  public override readonly priority = -1;

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const tmdbId = await getTmdbId(ctx, this.fetcher, id);
    const [name, year] = await getTmdbNameAndYear(ctx, this.fetcher, tmdbId);

    const title = tmdbId.season ? `${name} ${tmdbId.formatSeasonAndEpisode()}` : `${name} (${year})`;

    const path = tmdbId.season ? `tv/${tmdbId.id}/${tmdbId.season}/${tmdbId.episode}` : `movie/${tmdbId.id}`;

    return SERVERS.map(server => ({ url: new URL(`/${server}/${path}`, this.baseUrl), meta: { countryCodes: [CountryCode.multi], title } }));
  };
}
