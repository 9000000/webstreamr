import { NotFoundError } from '../error';
import { Context, Format, InternalUrlResult, Meta } from '../types';
import { createHlsProxyUrl, guessHeightFromPlaylist, secretboxEasy } from '../utils';
import { Extractor } from './Extractor';

interface VidlinkQuality {
  type: string;
  url: string;
  size?: string;
  headers?: Record<string, string>;
}

interface VidlinkStream {
  type: string;
  qualities?: Record<string, VidlinkQuality>;
  playlist?: string;
  playlistHeaders?: Record<string, string>;
}

interface VidlinkResponse {
  sourceId: string;
  stream: VidlinkStream;
}

// from vidlink.pro's fu.wasm (window.getAdv): the TMDB ID is sealed with libsodium's crypto_secretbox_easy
const KEY = Buffer.from('c75136c5668bbfe65a7ecad431a745db68b5f381555b38d8f6c699449cf11fcd', 'hex');

// the token expires after this many seconds
const TOKEN_LIFETIME = 120;

export class Vidlink extends Extractor {
  public readonly id = 'vidlink';

  public readonly label = 'Vidlink';

  public override readonly ttl: number = 3600000; // 1h, the API's own TTL for its links

  public override readonly viaHlsProxy = true;

  public supports(_ctx: Context, url: URL): boolean {
    return null !== url.host.match(/vidlink/);
  }

  protected async extractInternal(ctx: Context, url: URL, meta: Meta): Promise<InternalUrlResult[]> {
    // /movie/<tmdbId> or /tv/<tmdbId>/<season>/<episode>
    const [, type, tmdbId, ...seasonAndEpisode] = url.pathname.split('/') as [string, string, string, ...string[]];

    const apiUrl = new URL(`/api/b/${[type, this.createToken(tmdbId), ...seasonAndEpisode].join('/')}`, url.origin);
    apiUrl.searchParams.set('multiLang', '1');

    const headers = {
      // "standard" gets plain MP4 files, browsers with MSE/HEVC support would get DASH manifests instead
      'X-Playback-Environment': 'standard',
      'Referer': url.href,
    };

    const response = await this.fetcher.json(ctx, apiUrl, { headers }) as VidlinkResponse | null;
    if (!response?.stream) {
      throw new NotFoundError();
    }

    const label = `${this.label} ${response.sourceId}`;
    const { stream } = response;

    const fileResults = Object.entries(stream.qualities ?? {})
      .filter(([, quality]) => quality.type === 'mp4')
      .map(([height, quality]): InternalUrlResult => ({
        url: new URL(quality.url),
        format: Format.mp4,
        label,
        meta: {
          ...meta,
          height: parseInt(height),
          ...(quality.size && { bytes: parseInt(quality.size) }),
        },
        ...(quality.headers && Object.keys(quality.headers).length && { requestHeaders: quality.headers }),
      }));

    if (stream.type !== 'hls' || !stream.playlist) {
      return fileResults;
    }

    const playlistUrl = new URL(stream.playlist);
    const playlistHeaders = stream.playlistHeaders ?? {};
    const height = await guessHeightFromPlaylist(ctx, this.fetcher, playlistUrl, { headers: playlistHeaders });

    return [
      ...fileResults,
      {
        url: createHlsProxyUrl(ctx.hostUrl, 'playlist', playlistUrl, playlistHeaders),
        format: Format.hls,
        label,
        meta: { ...meta, ...(height && { height }) },
      },
    ];
  };

  private createToken(tmdbId: string): string {
    // the site's player uses an all-zero nonce and prepends it to the box
    const nonce = Buffer.alloc(24);

    const expiresAt = Buffer.alloc(8);
    expiresAt.writeBigInt64BE(BigInt(Math.floor(Date.now() / 1000) + TOKEN_LIFETIME));

    return Buffer.concat([nonce, secretboxEasy(Buffer.concat([Buffer.from(tmdbId), expiresAt]), nonce, KEY)]).toString('base64url');
  }
}
