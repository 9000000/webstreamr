import crypto from 'crypto';
import { NotFoundError } from '../error';
import { Context, Format, InternalUrlResult, Meta, SubtitleResult } from '../types';
import { createHlsProxyUrl, guessHeightFromPlaylist } from '../utils';
import { Extractor } from './Extractor';

interface MegaPlayTrack {
  file: string;
  label?: string;
  kind?: string;
}

interface MegaPlaySourcesResponse {
  enc?: string;
  sources?: { file: string } | { file: string }[];
  tracks?: MegaPlayTrack[];
}

// from megaplay.buzz's player (e1-player.min.js): sources are AES-CBC encrypted with static, zero padded key and IV
const SOURCE_ENC_KEY = 'i?LMTAx0Q6,:}50U';
const SOURCE_ENC_IV = 'W0;27ToaUpl_P%\'c';

// the CDN and the subtitle host refuse requests without the embed's Referer
const MEDIA_HEADERS = { Referer: 'https://megaplay.buzz/' };

const padKey = (value: string, length: number): Buffer => {
  const buffer = Buffer.alloc(length);
  Buffer.from(value).copy(buffer, 0, 0, length);

  return buffer;
};

/** MegaPlay (megaplay.buzz) embeds, the player of HiAnime and similar sites, e.g. https://megaplay.buzz/stream/ani/154587/1/sub */
export class MegaPlay extends Extractor {
  public readonly id = 'megaplay';

  public readonly label = 'MegaPlay';

  public override readonly ttl: number = 10800000; // 3h

  // the CDN needs a Referer and disguises segments as text files
  public override readonly viaHlsProxy = true;

  public supports(_ctx: Context, url: URL): boolean {
    return null !== url.host.match(/megaplay/) && url.pathname.startsWith('/stream/');
  }

  protected async extractInternal(ctx: Context, url: URL, meta: Meta): Promise<InternalUrlResult[]> {
    const html = await this.fetcher.text(ctx, url, { headers: { Referer: `${url.origin}/` } });

    // unknown ids or episodes get an error page
    const episodeIdMatch = html.match(/data-id="(\d+)"/);
    if (!episodeIdMatch) {
      throw new NotFoundError();
    }

    const sourcesUrl = new URL(`/stream/getSources?id=${episodeIdMatch[1]}`, url.origin);
    const response = await this.fetcher.json(ctx, sourcesUrl, { headers: { 'Referer': url.href, 'X-Requested-With': 'XMLHttpRequest' } }) as MegaPlaySourcesResponse;

    const file = this.findFile(response);
    if (!file) {
      throw new NotFoundError();
    }

    const playlistUrl = new URL(file);
    const height = await guessHeightFromPlaylist(ctx, this.fetcher, playlistUrl, { headers: MEDIA_HEADERS });

    const subtitles = (response.tracks ?? [])
      .filter(track => track.kind === 'captions' || track.kind === 'subtitles')
      .map((track): SubtitleResult => ({
        url: createHlsProxyUrl(ctx.hostUrl, 'subtitle', new URL(track.file), MEDIA_HEADERS),
        lang: track.file.match(/\/([a-z]{3})-\d+\.vtt$/)?.[1] ?? track.label ?? 'und',
      }));

    return [
      {
        url: createHlsProxyUrl(ctx.hostUrl, 'playlist', playlistUrl, MEDIA_HEADERS),
        format: Format.hls,
        meta: {
          ...meta,
          ...(height && { height }),
        },
        ...(subtitles.length && { subtitles }),
      },
    ];
  };

  private findFile(response: MegaPlaySourcesResponse): string | undefined {
    if (response.enc) {
      const decipher = crypto.createDecipheriv('aes-256-cbc', padKey(SOURCE_ENC_KEY, 32), padKey(SOURCE_ENC_IV, 16));
      const decrypted = Buffer.concat([decipher.update(Buffer.from(response.enc, 'base64url')), decipher.final()]).toString();

      return (JSON.parse(decrypted) as { file?: string }).file;
    }

    const sources = Array.isArray(response.sources) ? response.sources : [response.sources];

    return sources[0]?.file;
  }
}
