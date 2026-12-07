import { NotFoundError } from '../error';
import { Context, CountryCode, Format, InternalUrlResult, Meta } from '../types';
import { parseJsonParseLiteral } from '../utils';
import { Extractor } from './Extractor';

interface PlayerDataPartial {
  src: string;
  subtitles?: { language: string }[];
}

// audio and subtitle tracks are tagged with BCP 47 languages, most match a country code of ours
const languageCountryCodes: Record<string, CountryCode> = {
  'bn': CountryCode.bl,
  'es-419': CountryCode.mx,
  'sq': CountryCode.al,
};

const countryCodeFromLanguage = (language: string): CountryCode | undefined => {
  const countryCode = languageCountryCodes[language] ?? language.split('-')[0]?.toLowerCase();

  return Object.values(CountryCode).find(value => value === countryCode && value !== CountryCode.multi);
};

/** AniZone episode pages, e.g. https://anizone.to/anime/mdkytdqp/1, play a multi-audio HLS stream, softsubs are separate .ass files only listed in the title. */
export class AniZone extends Extractor {
  public readonly id = 'anizone';

  public readonly label = 'AniZone';

  public override readonly ttl: number = 43200000; // 12h

  public supports(_ctx: Context, url: URL): boolean {
    return null !== url.host.match(/^(www\.)?anizone\.to$/) && /^\/anime\/[^/]+\/\d+$/.test(url.pathname);
  }

  protected async extractInternal(ctx: Context, url: URL, meta: Meta): Promise<InternalUrlResult[]> {
    const html = await this.fetcher.text(ctx, url, { headers: { Referer: meta.referer ?? `${url.origin}/` } });

    const playerData = parseJsonParseLiteral(html, 'vidstackPlayer(') as PlayerDataPartial | undefined;
    if (!playerData) {
      throw new NotFoundError();
    }

    const playlistUrl = new URL(playerData.src);

    // the master playlist lists every quality and one audio track per dub
    const playlist = await this.fetcher.text(ctx, playlistUrl);
    const heights = Array.from(playlist.matchAll(/RESOLUTION=\d+x(\d+)/g)).map(match => parseInt(match[1] as string));
    const audioCountryCodes = Array.from(playlist.matchAll(/TYPE=AUDIO[^\n]*LANGUAGE="([^"]+)"/g))
      .map(match => countryCodeFromLanguage(match[1] as string))
      .filter(countryCode => countryCode !== undefined);

    const subtitleLanguages = [...new Set((playerData.subtitles ?? []).map(({ language }) => language.toUpperCase()))];

    return [
      {
        url: playlistUrl,
        format: Format.hls,
        meta: {
          ...meta,
          countryCodes: [...new Set([CountryCode.multi, ...meta.countryCodes ?? [], ...audioCountryCodes])],
          ...(heights.length && { height: Math.max(...heights) }),
          ...(subtitleLanguages.length && { title: [meta.title, `💬 Site softsubs: ${subtitleLanguages.join(', ')}`].filter(line => line).join('\n') }),
        },
      },
    ];
  };
}
