import { envGet, Fetcher } from '../utils';
import { AbStream } from './AbStream';
import { AllMovieLand } from './AllMovieLand';
import { AniZone } from './AniZone';
import { DoodStream } from './DoodStream';
import { Dropload } from './Dropload';
import { ExternalUrl } from './ExternalUrl';
import { Extractor } from './Extractor';
import { Fastream } from './Fastream';
import { FileLions } from './FileLions';
import { FileMoon } from './FileMoon';
import { FirePlayer } from './FirePlayer';
import { Fsst } from './Fsst';
import { HubCloud } from './HubCloud';
import { HubDrive } from './HubDrive';
import { KinoGer } from './KinoGer';
import { LuluStream } from './LuluStream';
import { MegaPlay } from './MegaPlay';
import { Mixdrop } from './Mixdrop';
import { MyCima } from './MyCima';
import { PixelDrain } from './PixelDrain';
import { RapidVid } from './RapidVid';
import { RgShows } from './RgShows';
import { SaveFiles } from './SaveFiles';
import { StreamEmbed } from './StreamEmbed';
import { Streamtape } from './Streamtape';
import { StreamWish } from './StreamWish';
import { SuperVideo } from './SuperVideo';
import { Uqload } from './Uqload';
import { Vidara } from './Vidara';
import { Vidlink } from './Vidlink';
import { Vidmoly } from './Vidmoly';
import { Vidnest } from './Vidnest';
import { Vidora } from './Vidora';
import { Vidrock } from './Vidrock';
import { Vidsonic } from './Vidsonic';
import { VidSrc } from './VidSrc';
import { VixSrc } from './VixSrc';
import { Voe } from './Voe';
import { YouTube } from './YouTube';

export * from './Extractor';
export * from './ExtractorRegistry';

export const createExtractors = (fetcher: Fetcher): Extractor[] => {
  const disabledExtractors = envGet('DISABLED_EXTRACTORS')?.split(',') ?? [];

  const hubCloud = new HubCloud(fetcher);

  return [
    new AbStream(fetcher),
    new AllMovieLand(fetcher),
    new AniZone(fetcher),
    new DoodStream(fetcher),
    new Dropload(fetcher),
    new Fastream(fetcher),
    new FileLions(fetcher),
    new FileMoon(fetcher),
    new FirePlayer(fetcher),
    new Fsst(fetcher),
    hubCloud,
    new HubDrive(fetcher, hubCloud),
    new KinoGer(fetcher),
    new LuluStream(fetcher),
    new MegaPlay(fetcher),
    new Mixdrop(fetcher),
    new MyCima(fetcher),
    new PixelDrain(fetcher),
    new RapidVid(fetcher),
    new RgShows(fetcher),
    new SaveFiles(fetcher),
    new StreamEmbed(fetcher),
    new StreamWish(fetcher),
    new Streamtape(fetcher),
    new SuperVideo(fetcher),
    new Uqload(fetcher),
    new Vidara(fetcher),
    new Vidlink(fetcher),
    new Vidmoly(fetcher),
    new Vidnest(fetcher),
    new Vidora(fetcher),
    new Vidrock(fetcher),
    new Vidsonic(fetcher),
    new VidSrc(fetcher, [ // https://vidsrc.domains/
      'vsembed.ru',
      'vsembed.su',
    ]),
    new VixSrc(fetcher),
    new Voe(fetcher),
    new YouTube(fetcher),
    new ExternalUrl(fetcher), // fallback extractor which must come last
  ].filter(extractor => !disabledExtractors.includes(extractor.id));
};
