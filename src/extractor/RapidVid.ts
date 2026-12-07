import { NotFoundError } from '../error';
import { Context, Format, InternalUrlResult, Meta } from '../types';
import { guessHeightFromPlaylist } from '../utils';
import { Extractor } from './Extractor';

interface RapidVidConfig {
  cm: string;
}

// the player decodes its data like this: reversed base64, characters shifted by the key "K9L", base64 again
const decode = (value: string): string => {
  const shifted = Buffer.from(value.split('').reverse().join(''), 'base64').toString('latin1');

  const unshifted = Array.from(shifted)
    .map((char, index) => String.fromCharCode(char.charCodeAt(0) - (('K9L'.charCodeAt(index % 3) % 5) + 1)))
    .join('');

  return Buffer.from(unshifted, 'base64').toString('utf8');
};

export class RapidVid extends Extractor {
  public readonly id = 'rapidvid';

  public readonly label = 'RapidVid';

  public supports(_ctx: Context, url: URL): boolean {
    return null !== url.host.match(/rapidvid/);
  }

  protected async extractInternal(ctx: Context, url: URL, meta: Meta): Promise<InternalUrlResult[]> {
    const html = await this.fetcher.text(ctx, url, { headers: { Referer: meta.referer ?? url.href } });

    // "/vx/" pages carry an encoded player config, "/vod/" pages the encoded playlist URL
    const configMatch = html.match(/window\._p8\s*=\s*'([^']+)'/);
    const fileMatch = html.match(/"file":\s*av\('([^']+)'\)/);

    let playlistUrl: URL;
    if (configMatch) {
      playlistUrl = new URL((JSON.parse(decode(configMatch[1] as string)) as RapidVidConfig).cm);
    } else if (fileMatch) {
      playlistUrl = new URL(decode(fileMatch[1] as string));
    } else {
      throw new NotFoundError();
    }

    const requestHeaders = { Referer: `${url.origin}/` };

    const height = await guessHeightFromPlaylist(ctx, this.fetcher, playlistUrl, { headers: requestHeaders });

    return [
      {
        url: playlistUrl,
        format: Format.hls,
        meta: {
          ...meta,
          ...(/* istanbul ignore next */ height && { height }),
        },
        requestHeaders,
      },
    ];
  };
}
