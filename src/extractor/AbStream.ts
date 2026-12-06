import { NotFoundError } from '../error';
import { Context, Format, InternalUrlResult, Meta } from '../types';
import { guessHeightFromPlaylist } from '../utils';
import { Extractor } from './Extractor';

/** XFileSharing based hoster, its HLS playlists often carry a Bulgarian subtitle rendition. */
export class AbStream extends Extractor {
  public readonly id = 'abstream';

  public readonly label = 'AbStream';

  public supports(_ctx: Context, url: URL): boolean {
    return null !== url.host.match(/(^|\.)abstream\.[a-z]+$/);
  }

  public override normalize(url: URL): URL {
    const videoId = (url.pathname.replace(/\/+$/, '').split('/').at(-1) as string).replace(/^embed-/, '').replace(/\.html$/, '');

    return new URL(`/embed-${videoId}.html`, url);
  }

  protected async extractInternal(ctx: Context, url: URL, meta: Meta): Promise<InternalUrlResult[]> {
    // without an embedding site as referer the hoster claims the file was deleted, its own origin is refused as well
    const html = await this.fetcher.text(ctx, url, { headers: { Referer: meta.referer ?? 'https://filmizip.com/' } });

    const fileMatch = html.match(/sources:\s*\[\{\s*file:\s*"([^"]+)"/);
    if (!fileMatch) {
      throw new NotFoundError();
    }

    const playlistUrl = new URL(fileMatch[1] as string);
    const requestHeaders = { Referer: `${url.origin}/`, Origin: url.origin };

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
