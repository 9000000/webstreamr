import crypto from 'crypto';
import { Context, Format, InternalUrlResult, Meta } from '../types';
import { createHlsProxyUrl, findCountryCodes, guessHeightFromPlaylist } from '../utils';
import { Extractor } from './Extractor';

interface VidnestStream {
  url: string;
  headers?: Record<string, string>;
  language?: string;
  type?: string;
}

interface VidnestResponse extends Partial<VidnestStream> {
  streams?: VidnestStream[];
  sources?: VidnestStream[];
}

interface VidnestCipherResponse {
  v: number;
  d: string;
  n: string;
}

// part of vidnest.fun's own player code, the API encrypts its responses with a key derived from it
const KEY_SECRET = 'K3p8vQ2mX9rL5wZ0fN7bG1sH4tJ6dC9_y8S3wM1nQ5pL2';

const API_HEADERS = {
  'Origin': 'https://vidnest.fun',
  'Referer': 'https://vidnest.fun/',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

export class Vidnest extends Extractor {
  public readonly id = 'vidnest';

  public readonly label = 'Vidnest';

  public override readonly ttl: number = 10800000; // 3h

  // HLS servers disguise segments as images, which players on Android/TV cannot cope with, so they're relayed
  public override readonly viaHlsProxy = true;

  public supports(_ctx: Context, url: URL): boolean {
    return null !== url.host.match(/vidnest/);
  }

  protected async extractInternal(ctx: Context, url: URL, meta: Meta): Promise<InternalUrlResult[]> {
    // the API refuses requests without a fresh random nonce
    const apiUrl = new URL(url);
    apiUrl.searchParams.set('_n', crypto.randomBytes(16).toString('base64url'));

    const response = this.decrypt(await this.fetcher.json(ctx, apiUrl, { headers: API_HEADERS, noProxyHeaders: true }) as VidnestCipherResponse | VidnestResponse);

    const streams = response.streams ?? response.sources ?? (response.url ? [response as VidnestStream] : []);

    const serverName = url.pathname.split('/')[1] as string;

    const results = await Promise.all(streams.map(async (stream): Promise<InternalUrlResult | undefined> => {
      const streamUrl = new URL(stream.url);
      const requestHeaders = stream.headers ?? {};
      const countryCodes = findCountryCodes(stream.language ?? '');

      const isMp4 = stream.type === 'mp4';

      let height: number | undefined;
      if (!isMp4) {
        // also acts as a liveness check, servers regularly hand out dead playlists
        try {
          height = await guessHeightFromPlaylist(ctx, this.fetcher, streamUrl, { headers: requestHeaders, noProxyHeaders: true });
        } catch {
          return undefined;
        }
      }

      const resultMeta = {
        ...meta,
        ...(countryCodes.length && { countryCodes }),
        ...((meta.height ?? height) && { height: meta.height ?? height }),
      };

      if (isMp4) {
        return { url: streamUrl, format: Format.unknown, label: `${this.label} ${serverName}`, meta: resultMeta, requestHeaders };
      }

      return {
        url: createHlsProxyUrl(ctx.hostUrl, 'playlist', streamUrl, requestHeaders),
        format: Format.hls,
        label: `${this.label} ${serverName}`,
        meta: resultMeta,
      };
    }));

    return results.filter(result => result !== undefined);
  };

  private decrypt(response: VidnestCipherResponse | VidnestResponse): VidnestResponse {
    if (!('v' in response) || response.v !== 2) {
      return response as VidnestResponse;
    }

    const key = crypto.createHash('sha256').update(`${response.n}|${KEY_SECRET}`).digest();
    const buffer = Buffer.from(response.d, 'base64url');

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, buffer.subarray(0, 12));
    decipher.setAuthTag(buffer.subarray(buffer.length - 16));

    return JSON.parse(Buffer.concat([decipher.update(buffer.subarray(12, buffer.length - 16)), decipher.final()]).toString()) as VidnestResponse;
  }
}
