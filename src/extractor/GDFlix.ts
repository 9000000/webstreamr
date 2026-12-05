import bytes from 'bytes';
import * as cheerio from 'cheerio';
import { NotFoundError } from '../error';
import { Context, Format, InternalUrlResult, Meta } from '../types';
import { findCountryCodes, findHeight } from '../utils';
import { Extractor } from './Extractor';

export class GDFlix extends Extractor {
  public readonly id = 'gdflix';

  public readonly label = 'GDFlix';

  // "Instant DL" links resolve to short-lived Google download URLs, lazy extraction re-resolves them on playback
  public override readonly ttl: number = 900000; // 15m

  public supports(_ctx: Context, url: URL): boolean {
    return null !== url.host.match(/gdflix/);
  }

  protected async extractInternal(ctx: Context, url: URL, meta: Meta): Promise<InternalUrlResult[]> {
    const headers = { Referer: meta.referer ?? url.href };

    const html = await this.fetcher.text(ctx, url, { headers });
    const $ = cheerio.load(html);

    const title = $('li:contains("Name :")').first().text().replace('Name :', '').trim();
    if (!title) {
      throw new NotFoundError();
    }

    const sizeMatch = $('li:contains("Size :")').first().text().match(/([\d.]+ ?[GM]B)/);

    const instantDlHref = $('a:contains("Instant DL")').attr('href');
    if (!instantDlHref) {
      return [];
    }

    // Instant DL redirects to a download page wrapper which carries the actual file URL as `url` parameter
    const redirectUrl = await this.fetcher.getFinalRedirectUrl(ctx, new URL(instantDlHref, url), { headers: { Referer: url.href } }, 1);
    const fileUrl = new URL(redirectUrl.searchParams.get('url') ?? redirectUrl.href);

    return [
      {
        url: fileUrl,
        format: Format.unknown,
        label: `${this.label} (Instant DL)`,
        meta: {
          ...meta,
          ...(sizeMatch && { bytes: bytes.parse(sizeMatch[1] as string) as number }),
          countryCodes: [...new Set([...meta.countryCodes ?? [], ...findCountryCodes(title)])],
          height: meta.height ?? findHeight(title),
          title,
        },
      },
    ];
  };
}
