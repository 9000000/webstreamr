import crypto from 'crypto';
import * as cheerio from 'cheerio';
import { ContentType } from 'stremio-addon-sdk';
import { NotFoundError } from '../error';
import { Context, CountryCode } from '../types';
import { Fetcher, getImdbId, Id } from '../utils';
import { Source, SourceResult } from './Source';

interface Embed69Embed {
  servername: string;
  link: string;
  type: string;
}

interface Embed69DataLink {
  video_language: string;
  sortedEmbeds: Embed69Embed[];
}

export class Embed69 extends Source {
  public readonly id = 'embed69';

  public readonly label = 'Embed69';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.es, CountryCode.mx];

  public readonly baseUrl = 'https://embed69.org';

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const imdbId = await getImdbId(ctx, this.fetcher, id);

    const path = imdbId.season
      ? `/f/${imdbId.id}-${imdbId.season}x${String(imdbId.episode).padStart(2, '0')}`
      : `/f/${imdbId.id}`;
    const pageUrl = new URL(path, this.baseUrl);

    const html = await this.fetcher.text(ctx, pageUrl);

    const dataLinkMatch = html.match(/dataLink\s*=\s*(\[.*?\]);\s*\n/);
    if (!dataLinkMatch) {
      throw new NotFoundError();
    }

    const challengeMatch = html.match(/LINK_CHALLENGE\s*=\s*['"](\w+)['"]/) as string[];
    const saltMatch = html.match(/LINK_SALT\s*=\s*['"](\w+)['"]/) as string[];

    const key = crypto.createHash('sha256').update(`${challengeMatch[1]}${saltMatch[1]}`).digest();
    const dataLinks = JSON.parse(dataLinkMatch[1] as string) as Embed69DataLink[];

    const $ = cheerio.load(html);
    const title = $('title').text().replace(/\s*\|\s*EMBED69\s*$/i, '').trim();

    return dataLinks.flatMap((dataLink) => {
      let countryCode: CountryCode;
      if (dataLink.video_language === 'LAT') {
        countryCode = CountryCode.mx;
      } else if (dataLink.video_language === 'ESP') {
        countryCode = CountryCode.es;
      } else {
        // SUB = original audio with Spanish subtitles, not supported
        return [];
      }

      return dataLink.sortedEmbeds
        .filter(embed => embed.type === 'video')
        .map(embed => this.decryptLink(embed.link, key))
        .filter((url): url is URL => url !== undefined)
        .map(url => ({ url, meta: { countryCodes: [countryCode], referer: pageUrl.href, title } }));
    });
  };

  private decryptLink(link: string, key: Buffer): URL | undefined {
    try {
      const raw = Buffer.from(link, 'base64');
      const decipher = crypto.createDecipheriv('aes-256-cbc', key, raw.subarray(0, 16));
      const decrypted = Buffer.concat([decipher.update(raw.subarray(16)), decipher.final()]).toString('utf8');

      return new URL(decrypted);
    } catch /* istanbul ignore next */ {
      return undefined;
    }
  }
}
