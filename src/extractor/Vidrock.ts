import crypto from 'crypto';
import { Context, Format, InternalUrlResult, Meta } from '../types';
import { findCountryCodes, guessHeightFromPlaylist } from '../utils';
import { Extractor } from './Extractor';

interface VidrockServer {
  url: string;
  language: string;
  type: string;
}

type VidrockApiData = Record<string, VidrockServer>;

const KEY = Buffer.from('7f3e9c2a8b5d1f4e6a9c3b7d2e5f8a1c4b6d9e2f5a8c1b4d7e9f2a5c8b1d4e7f', 'hex');

export class Vidrock extends Extractor {
  public readonly id = 'vidrock';

  public readonly label = 'Vidrock';

  public override readonly ttl: number = 10800000; // 3h

  public supports(_ctx: Context, url: URL): boolean {
    return null !== url.host.match(/vidrock/);
  }

  protected async extractInternal(ctx: Context, url: URL, meta: Meta): Promise<InternalUrlResult[]> {
    const headers = {
      'Referer': 'https://vidrock.net/',
      'Origin': 'https://vidrock.net',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    };

    const data = await this.fetcher.json(ctx, url, { headers }) as VidrockApiData;

    const results = await Promise.all(
      Object.entries(data)
        .filter(([, server]) => server.url && server.type === 'hls')
        .map(async ([serverName, server]): Promise<InternalUrlResult | undefined> => {
          const streamUrl = this.decrypt(server.url);
          /* istanbul ignore if */
          if (!streamUrl) {
            return undefined;
          }

          const heightFromUrl = streamUrl.pathname.match(/\/(\d{3,4})\/index[^/]*\.m3u8$/);

          let height: number | undefined;
          if (heightFromUrl) {
            height = parseInt(heightFromUrl[1] as string);
          } else {
            try {
              // Also acts as a liveness check, some servers regularly respond with 403/502
              height = await guessHeightFromPlaylist(ctx, this.fetcher, streamUrl, { headers });
            } catch {
              return undefined;
            }
          }

          const countryCodes = findCountryCodes(server.language);

          return {
            url: streamUrl,
            format: Format.hls,
            label: `${this.label} ${serverName}`,
            meta: {
              ...meta,
              ...(countryCodes.length && { countryCodes }),
              ...((meta.height ?? height) && { height: meta.height ?? height }),
            },
            requestHeaders: headers,
          };
        }),
    );

    return results.filter(result => result !== undefined);
  };

  private decrypt(encrypted: string): URL | undefined {
    try {
      const buffer = Buffer.from(encrypted, 'base64url');
      const iv = buffer.subarray(0, 12);
      const tag = buffer.subarray(buffer.length - 16);
      const ciphertext = buffer.subarray(12, buffer.length - 16);

      const decipher = crypto.createDecipheriv('aes-256-gcm', KEY, iv);
      decipher.setAuthTag(tag);

      return new URL(Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString());
    } catch {
      /* istanbul ignore next */
      return undefined;
    }
  }
}
