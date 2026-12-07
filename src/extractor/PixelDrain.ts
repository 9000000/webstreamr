import { Context, Format, InternalUrlResult, Meta } from '../types';
import { findCountryCodes, findHeight } from '../utils';
import { Extractor } from './Extractor';

interface PixelDrainFileInfo {
  name: string;
  size: number;
}

export class PixelDrain extends Extractor {
  public readonly id = 'pixeldrain';

  public readonly label = 'PixelDrain';

  public override readonly ttl: number = 43200000; // 12h

  public supports(_ctx: Context, url: URL): boolean {
    return null !== url.host.match(/pixeldrain/) && null !== url.pathname.match(/^\/(u|api\/file)\/[\w-]+$/);
  }

  public override normalize(url: URL): URL {
    return new URL(url.href.replace('/api/file/', '/u/'));
  }

  protected async extractInternal(ctx: Context, url: URL, meta: Meta): Promise<InternalUrlResult[]> {
    const userUrl = this.normalize(url);
    const fileUrl = new URL(userUrl.href.replace('/u/', '/api/file/'));

    // deleted files 404 here, which ends up as NotFoundError
    const info = await this.fetcher.json(ctx, new URL(`${fileUrl.origin}${fileUrl.pathname}/info`), { headers: { Referer: userUrl.href } }) as PixelDrainFileInfo;

    fileUrl.searchParams.set('download', '');

    return [
      {
        url: fileUrl,
        format: Format.unknown,
        label: this.label,
        meta: {
          ...meta,
          bytes: info.size,
          countryCodes: [...new Set([...meta.countryCodes ?? [], ...findCountryCodes(info.name)])],
          height: meta.height ?? findHeight(info.name),
          title: meta.title ?? info.name,
        },
        requestHeaders: { Referer: userUrl.href },
      },
    ];
  };
}
