import * as cheerio from 'cheerio';
import { NotFoundError } from '../error';
import { Context, Format, InternalUrlResult, Meta } from '../types';
import { guessHeightFromPlaylist } from '../utils';
import { Extractor } from './Extractor';

export class Vidmoly extends Extractor {
  public readonly id = 'vidmoly';

  public readonly label = 'Vidmoly';

  public override readonly ttl: number = 10800000; // 3h

  public supports(_ctx: Context, url: URL): boolean {
    return null !== url.host.match(/vidmoly/);
  }

  public override readonly normalize = (url: URL): URL => {
    const fileCode = url.pathname.match(/^\/(?:embed-|w\/|e\/)?([a-z0-9]{12})/i)?.[1];

    return fileCode ? new URL(`/embed-${fileCode}.html`, url.origin) : url;
  };

  protected async extractInternal(ctx: Context, url: URL, meta: Meta): Promise<InternalUrlResult[]> {
    const headers = { Referer: meta.referer ?? url.href };

    const html = await this.fetcher.text(ctx, url, { headers });

    const playlistMatch = html.match(/sources:\s*\[\s*\{\s*file:\s*['"]([^'"]+)['"]/);
    if (!playlistMatch) {
      throw new NotFoundError();
    }

    const playlistUrl = new URL(playlistMatch[1] as string);
    const playlistHeaders = { Referer: `${url.origin}/` };

    const $ = cheerio.load(html);
    const title = $('title').first().text().trim();

    return [
      {
        url: playlistUrl,
        format: Format.hls,
        meta: {
          ...meta,
          title,
          height: meta.height ?? await guessHeightFromPlaylist(ctx, this.fetcher, playlistUrl, { headers: playlistHeaders }),
        },
        requestHeaders: playlistHeaders,
      },
    ];
  };
}
