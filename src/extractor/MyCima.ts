import { NotFoundError } from '../error';
import { Context, Format, InternalUrlResult, Meta } from '../types';
import { Extractor } from './Extractor';

// MyCima's own player page, e.g. https://mycima-my.com/?edn_player=kwjYmKfFKaVJ, plays a plain MP4 file
export class MyCima extends Extractor {
  public readonly id = 'mycima';

  public readonly label = 'MyCima';

  public override readonly ttl: number = 43200000; // 12h

  public supports(_ctx: Context, url: URL): boolean {
    return null !== url.host.match(/mycima/) && url.searchParams.has('edn_player');
  }

  protected async extractInternal(ctx: Context, url: URL, meta: Meta): Promise<InternalUrlResult[]> {
    const html = await this.fetcher.text(ctx, url, { headers: { Referer: meta.referer ?? url.href } });

    const videoUrlMatch = html.match(/const videoUrl\s*=\s*("(?:[^"\\]|\\.)+")/);
    if (!videoUrlMatch) {
      throw new NotFoundError();
    }

    const videoUrl = new URL(JSON.parse(videoUrlMatch[1] as string) as string);

    // the file host only answers range requests with the player as referer
    const requestHeaders = { Referer: `${url.origin}/` };

    const headers = await this.fetcher.head(ctx, videoUrl, { headers: requestHeaders });
    const bytes = parseInt(`${headers['content-length']}`);

    return [
      {
        url: videoUrl,
        format: Format.mp4,
        meta: {
          ...meta,
          ...(bytes && { bytes }),
        },
        requestHeaders,
      },
    ];
  };
}
