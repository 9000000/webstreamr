import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Fetcher, getAnimeMapping, Id } from '../utils';
import { Source, SourceResult } from './Source';

/** HiAnime's catalogue via its embed player MegaPlay, which is keyed by AniList id and episode, in Japanese audio with subtitles and English dub. */
export class HiAnime extends Source {
  public readonly id = 'hianime';

  public readonly label = 'HiAnime';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi, CountryCode.ja, CountryCode.en];

  public readonly baseUrl = 'https://megaplay.buzz';

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, _type: ContentType, id: Id): Promise<SourceResult[]> {
    const mapping = await getAnimeMapping(ctx, this.fetcher, id);
    if (!mapping?.anilistId) {
      return [];
    }

    // movies are listed with a single episode
    const episode = mapping.episode ?? 1;
    const name = mapping.titles[0] as string;
    const title = mapping.episode ? `${name} - Episode ${mapping.episode}` : name;

    return [
      { url: new URL(`/stream/ani/${mapping.anilistId}/${episode}/sub`, this.baseUrl), meta: { countryCodes: [CountryCode.ja], title: `${title} · Japanese, subtitles` } },
      { url: new URL(`/stream/ani/${mapping.anilistId}/${episode}/dub`, this.baseUrl), meta: { countryCodes: [CountryCode.en], title: `${title} · English dub` } },
    ];
  };
}
