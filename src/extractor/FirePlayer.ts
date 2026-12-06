import { NotFoundError } from '../error';
import { Context, CountryCode, Format, InternalUrlResult, Meta } from '../types';
import { findCountryCodes } from '../utils';
import { Extractor } from './Extractor';

interface GetVideoResponsePartial {
  videoSource: string;
}

/** FirePlayer (VPlayer) embeds, e.g. ravok.buzz used by AnimeSalt. Videos are multi-audio HLS. */
export class FirePlayer extends Extractor {
  public readonly id = 'fireplayer';

  public readonly label = 'FirePlayer';

  // the playlist links are signed and expire, lazy extraction re-resolves on playback
  public override readonly ttl: number = 3600000; // 1h

  public supports(_ctx: Context, url: URL): boolean {
    return null !== url.host.match(/(^|\.)ravok\.[a-z]+$/) && url.pathname.startsWith('/video/');
  }

  protected async extractInternal(ctx: Context, url: URL, meta: Meta): Promise<InternalUrlResult[]> {
    const videoId = url.pathname.replace(/\/+$/, '').split('/').at(-1) as string;

    const apiUrl = new URL(`/player/index.php?data=${videoId}&do=getVideo`, url.origin);

    const responseText = await this.fetcher.textPost(ctx, apiUrl, `hash=${videoId}&r=`, {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'Origin': url.origin,
        'Referer': url.href,
        'X-Requested-With': 'XMLHttpRequest',
      },
    });

    // unknown or deleted videos get an HTML error page instead of JSON
    if (!responseText.startsWith('{')) {
      throw new NotFoundError();
    }

    const { videoSource } = JSON.parse(responseText) as GetVideoResponsePartial;

    const playlistUrl = new URL(videoSource);
    const requestHeaders = { Referer: url.href, Origin: url.origin };

    // the master playlist lists every quality and one audio track per dub
    const playlist = await this.fetcher.text(ctx, playlistUrl, { headers: requestHeaders });
    const heights = Array.from(playlist.matchAll(/RESOLUTION=\d+x(\d+)/g)).map(match => parseInt(match[1] as string));
    const audioNames = Array.from(playlist.matchAll(/TYPE=AUDIO[^\n]*NAME="([^"]+)"/g)).map(match => match[1] as string).join(' ');

    return [
      {
        url: playlistUrl,
        format: Format.hls,
        meta: {
          ...meta,
          countryCodes: [...new Set([CountryCode.multi, ...meta.countryCodes ?? [], ...findCountryCodes(audioNames)])],
          height: Math.max(...heights),
        },
        requestHeaders,
      },
    ];
  };
}
