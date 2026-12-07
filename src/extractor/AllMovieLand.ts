import { NotFoundError } from '../error';
import { Context, Format, InternalUrlResult, Meta } from '../types';
import { createHlsProxyUrl, findCountryCodes, guessHeightFromPlaylist } from '../utils';
import { Extractor } from './Extractor';

interface PlayerConfig {
  file: string;
  key: string;
}

interface Track {
  title: string;
  file?: string;
}

interface Episode {
  episode: string;
  folder: Track[];
}

interface Season {
  id: string;
  folder: Episode[];
}

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/** Player used by AllMovieLand, keyed by IMDb ID. Every audio language is a separate HLS stream. */
export class AllMovieLand extends Extractor {
  public readonly id = 'allmovieland';

  public readonly label = 'AllMovieLand';

  // Playlist URLs carry an expiring token bound to the requesting IP and the CDN wants the player as Referer/Origin.
  // The add-on therefore fetches everything as itself and relays the stream.
  public override readonly viaHlsProxy = true;

  public override readonly ttl: number = 1800000; // 30m

  public supports(_ctx: Context, url: URL): boolean {
    return /^\/play\/tt\d+$/.test(url.pathname);
  }

  protected async extractInternal(ctx: Context, url: URL, meta: Meta): Promise<InternalUrlResult[]> {
    const season = url.searchParams.get('s');
    const episode = url.searchParams.get('e');

    const playerUrl = new URL(url.pathname, url.origin);
    const html = await this.fetcher.text(ctx, playerUrl, { headers: { 'User-Agent': USER_AGENT }, noProxyHeaders: true });

    // movies: `let p3 = {...};`, series: `new HDVBPlayer({...});`
    const configMatch = html.match(/(?:let\s+p3\s*=\s*|new HDVBPlayer\()(\{"file".*?\})\)?;\s*$/m);
    /* istanbul ignore if */
    if (!configMatch) {
      throw new NotFoundError();
    }

    const config = JSON.parse(configMatch[1] as string) as PlayerConfig;
    const apiHeaders = { 'User-Agent': USER_AGENT, 'X-CSRF-TOKEN': config.key, 'Referer': playerUrl.href };

    const listText = await this.fetcher.textPost(ctx, new URL(config.file, url.origin), '', { headers: apiHeaders, noProxyHeaders: true });
    const list = JSON.parse(listText.replace(/,\s*]/g, ']')) as (Track & Season)[];

    const tracks = season ? this.findEpisodeTracks(list, parseInt(season), parseInt(episode as string)) : list;

    const streamHeaders = { 'User-Agent': USER_AGENT, 'Referer': `${url.origin}/`, 'Origin': url.origin };

    const results = await Promise.all(
      tracks
        .filter(track => track.file)
        .map(async (track): Promise<InternalUrlResult | undefined> => {
          const playlistFile = (track.file as string).replace(/^~/, '');
          const m3u8 = (await this.fetcher.textPost(ctx, new URL(`/playlist/${playlistFile}.txt`, url.origin), '', { headers: apiHeaders, noProxyHeaders: true })).trim();
          /* istanbul ignore if */
          if (!m3u8.startsWith('http')) {
            return undefined;
          }

          const playlistUrl = new URL(m3u8);
          const height = await guessHeightFromPlaylist(ctx, this.fetcher, playlistUrl, { headers: streamHeaders, noProxyHeaders: true });
          const countryCodes = findCountryCodes(track.title);

          return {
            url: createHlsProxyUrl(ctx.hostUrl, 'playlist', playlistUrl, streamHeaders),
            format: Format.hls,
            label: `${this.label} ${track.title}`,
            meta: {
              ...meta,
              ...(countryCodes.length && { countryCodes }),
              ...(height && { height }),
            },
          };
        }),
    );

    return results.filter(result => result !== undefined);
  };

  private findEpisodeTracks(seasons: Season[], season: number, episode: number): Track[] {
    const seasonData = seasons.find(s => parseInt(s.id) === season);
    const episodeData = seasonData?.folder.find(e => parseInt(e.episode) === episode);

    return episodeData?.folder ?? [];
  }
}
