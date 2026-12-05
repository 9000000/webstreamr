import { NotFoundError } from '../error';
import { Context, Format, InternalUrlResult, Meta } from '../types';
import { guessHeightFromPlaylist, unpackEval } from '../utils';
import { Extractor } from './Extractor';

/** Mirror which serves the player page directly, used when a domain only serves an obfuscated JS loader. */
const FALLBACK_MIRROR = 'embedwish.com';

/** @see https://github.com/Gujal00/ResolveURL/blob/master/script.module.resolveurl/lib/resolveurl/plugins/streamwish.py */
export class StreamWish extends Extractor {
  public readonly id = 'streamwish';

  public readonly label = 'StreamWish';

  public supports(_ctx: Context, url: URL): boolean {
    return null !== url.host.match(
      /(^|\.)(streamwish|wishonly|embedwish|[mad]wish|sfastwish|flaswish|obeywish|cdnwish|strwish|playerwish|hlswish|swishsrv|swhoi|swdyu|aiavh|jodwish|asnwish|iplayerhls|hlsflast|ghbrisk|hgbazooka|hglink|hgcloud|gradehgplus|dhcplay|cybervynx|dumbalag|haxloppd|davioad|uasopt|hanerix|audinifer|hdstream4u|ahvsh)\.[a-z]+$/,
    );
  }

  public override normalize(url: URL): URL {
    const videoId = (url.pathname.replace(/\/+$/, '').split('/').at(-1) as string).replace(/^embed-/, '').replace(/\.html$/, '');

    // hdstream4u runs on VidHide and only serves the player on /f/
    return new URL(url.host.includes('hdstream4u') ? `/f/${videoId}` : `/e/${videoId}`, url);
  }

  protected async extractInternal(ctx: Context, url: URL, meta: Meta): Promise<InternalUrlResult[]> {
    const headers = { Referer: meta.referer ?? url.href };

    let pageUrl = url;
    let html = await this.fetcher.text(ctx, pageUrl, { headers });

    // some domains only serve an obfuscated JS loader instead of the player page
    if (!html.includes('eval(function(p,a,c,k,e,d)') && html.includes('<script src="/main.js')) {
      pageUrl = new URL(`https://${FALLBACK_MIRROR}${url.pathname}`);
      html = await this.fetcher.text(ctx, pageUrl, { headers });
    }

    if (/no longer available|File Not Found|deleted by administration/.test(html)) {
      throw new NotFoundError();
    }

    const unpacked = unpackEval(html);

    const playlistUrl = this.findPlaylistUrl(unpacked, pageUrl);
    const requestHeaders = { Referer: `${pageUrl.origin}/`, Origin: pageUrl.origin };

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

  private findPlaylistUrl(unpacked: string, pageUrl: URL): URL {
    const linksMatch = unpacked.match(/links\s*=\s*(\{[^}]*\})/) as string[];
    const links = JSON.parse(linksMatch[1] as string) as Record<string, string>;

    // prefer hls4 (relative to the embed host) like the player does, hls3 points to a .txt playlist
    const link = ['hls4', 'hls2', 'hls3'].map(key => links[key]).find(link => link) as string;

    return new URL(link, pageUrl);
  }
}
