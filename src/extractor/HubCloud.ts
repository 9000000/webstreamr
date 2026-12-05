import bytes from 'bytes';
import * as cheerio from 'cheerio';
import { NotFoundError } from '../error';
import { Context, Format, InternalUrlResult, Meta } from '../types';
import { findCountryCodes, findHeight } from '../utils';
import { Extractor } from './Extractor';

export class HubCloud extends Extractor {
  public readonly id = 'hubcloud';

  public readonly label = 'HubCloud';

  // FSL and direct download links expire after a few hours, lazy extraction re-resolves on playback.
  // "10Gbps" links are not used: they resolve to Google download URLs which ignore Range requests and do not play in Stremio.
  public override readonly ttl: number = 3600000; // 1h

  public override readonly cacheVersion = 4;

  public supports(_ctx: Context, url: URL): boolean {
    return null !== url.host.match(/hubcloud/);
  }

  protected async extractInternal(ctx: Context, url: URL, meta: Meta): Promise<InternalUrlResult[]> {
    const headers = { Referer: meta.referer ?? url.href };

    const redirectHtml = await this.fetcher.text(ctx, url, { headers });
    const redirectUrlMatch = redirectHtml.match(/var url ?= ?'(.*?)'/) as string[];

    const linksHtml = await this.fetcher.text(ctx, new URL(redirectUrlMatch[1] as string), { headers: { Referer: url.href } });
    const $ = cheerio.load(linksHtml);

    const title = $('title').text().trim();
    const countryCodes = [...new Set([...meta.countryCodes ?? [], ...findCountryCodes(title)])];
    const height = meta.height ?? findHeight(title);

    const pixelServerUrlResults = await Promise.all(
      $('a')
        .filter((_i, el) => $(el).text().includes('PixelServer'))
        .map((_i, el) => $(el).attr('href') as string)
        .toArray()
        .map(async (href): Promise<InternalUrlResult | undefined> => {
          const userUrl = new URL(href.replace('/api/file/', '/u/'));
          const url = new URL(userUrl.href.replace('/u/', '/api/file/'));

          // HubCloud keeps listing pixeldrain files after they were deleted, which then 404 on playback
          try {
            await this.fetcher.json(ctx, new URL(`${url.origin}${url.pathname}/info`), { headers: { Referer: userUrl.href } });
          } catch (error) {
            if (error instanceof NotFoundError) {
              return undefined;
            }

            throw error;
          }

          url.searchParams.set('download', '');

          return {
            url,
            format: Format.unknown,
            label: `${this.label} (PixelServer)`,
            meta: {
              ...meta,
              bytes: bytes.parse($('#size').text()) as number,
              extractorId: `${this.id}_pixelserver`,
              countryCodes,
              height,
              title,
            },
            requestHeaders: { Referer: userUrl.href },
          };
        }),
    );

    // "Download File" links point to Cloudflare workers serving the file from Google Drive.
    // HubCloud keeps listing them after the Drive file was deleted, they then fail on playback.
    const downloadUrlResults = await Promise.all(
      $('a')
        .filter((_i, el) => $(el).text().includes('Download File') && !/hubcloud/.test(new URL($(el).attr('href') as string, url).host))
        .map((_i, el) => new URL($(el).attr('href') as string, url))
        .toArray()
        .map(async (downloadUrl): Promise<InternalUrlResult | undefined> => {
          try {
            // the size limit also drops servers ignoring Range requests, Stremio cannot play from those
            await this.fetcher.fetch(ctx, downloadUrl, { headers: { Range: 'bytes=0-0' }, maxContentLength: 1024, timeout: 5000 });
          } catch {
            return undefined;
          }

          return {
            url: downloadUrl,
            format: Format.unknown,
            label: `${this.label} (Download)`,
            meta: {
              ...meta,
              bytes: bytes.parse($('#size').text()) as number,
              extractorId: `${this.id}_download`,
              countryCodes,
              height,
              title,
              unreliable: true,
            },
          };
        }),
    );

    return [
      ...$('a')
        .filter((_i, el) => {
          const text = $(el).text();

          return text.includes('FSL') && !text.includes('FSLv2');
        })
        .map((_i, el) => {
          const url = new URL($(el).attr('href') as string);
          return {
            url,
            format: Format.unknown,
            label: `${this.label} (FSL)`,
            meta: {
              ...meta,
              bytes: bytes.parse($('#size').text()) as number,
              extractorId: `${this.id}_fsl`,
              countryCodes,
              height,
              title,
            },
          };
        }).toArray(),
      ...$('a')
        .filter((_i, el) => {
          const text = $(el).text();

          return text.includes('FSLv2');
        })
        .map((_i, el) => {
          const url = new URL($(el).attr('href') as string);
          return {
            url,
            format: Format.unknown,
            label: `${this.label} (FSLv2)`,
            meta: {
              ...meta,
              bytes: bytes.parse($('#size').text()) as number,
              extractorId: `${this.id}_fslv2`,
              countryCodes,
              height,
              title,
            },
          };
        }).toArray(),
      ...downloadUrlResults.filter(urlResult => urlResult !== undefined),
      ...pixelServerUrlResults.filter(urlResult => urlResult !== undefined),
    ];
  };
}
