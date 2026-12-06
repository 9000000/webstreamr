import { NotFoundError } from '../error';
import { Context, Format, InternalUrlResult, Meta } from '../types';
import { createHlsProxyUrl, guessHeightFromPlaylist } from '../utils';
import { Extractor } from './Extractor';

// playlist tokens are bound to these request headers and the requesting IP
const CLIENT_HEADERS = {
  'Accept-Language': 'en',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

/** XFileSharing based hoster, its HLS playlists often carry a Bulgarian subtitle rendition. */
export class AbStream extends Extractor {
  public readonly id = 'abstream';

  public readonly label = 'AbStream';

  // Playlist tokens only work with the User-Agent, Accept-Language and (forwarded) IP the embed page was fetched with,
  // players send their own. The add-on therefore fetches everything as itself and relays the stream, tokens are not reused for long.
  public override readonly viaHlsProxy = true;

  public override readonly ttl: number = 300000; // 5m

  public override readonly cacheVersion = 2;

  public supports(_ctx: Context, url: URL): boolean {
    return null !== url.host.match(/(^|\.)abstream\.[a-z]+$/);
  }

  public override normalize(url: URL): URL {
    const videoId = (url.pathname.replace(/\/+$/, '').split('/').at(-1) as string).replace(/^embed-/, '').replace(/\.html$/, '');

    return new URL(`/embed-${videoId}.html`, url);
  }

  protected async extractInternal(ctx: Context, url: URL, meta: Meta): Promise<InternalUrlResult[]> {
    // without an embedding site as referer the hoster claims the file was deleted, its own origin is refused as well
    const html = await this.fetcher.text(ctx, url, { headers: { ...CLIENT_HEADERS, Referer: meta.referer ?? 'https://filmizip.com/' }, noProxyHeaders: true });

    const fileMatch = html.match(/sources:\s*\[\{\s*file:\s*"([^"]+)"/);
    if (!fileMatch) {
      throw new NotFoundError();
    }

    const playlistUrl = new URL(fileMatch[1] as string);
    const headers = { ...CLIENT_HEADERS, Referer: `${url.origin}/`, Origin: url.origin };

    const height = await guessHeightFromPlaylist(ctx, this.fetcher, playlistUrl, { headers, noProxyHeaders: true });

    return [
      {
        url: createHlsProxyUrl(ctx.hostUrl, 'playlist', playlistUrl, headers),
        format: Format.hls,
        meta: {
          ...meta,
          ...(/* istanbul ignore next */ height && { height }),
        },
      },
    ];
  };
}
