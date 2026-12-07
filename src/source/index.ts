import { envGet, Fetcher } from '../utils';
import { AllMovieLand } from './AllMovieLand';
import { AnimeSalt } from './AnimeSalt';
import { AniZone } from './AniZone';
import { CineHDPlus } from './CineHDPlus';
import { Cuevana } from './Cuevana';
import { Einschalten } from './Einschalten';
import { Embed69 } from './Embed69';
import { Eurostreaming } from './Eurostreaming';
import { Filmi2k } from './Filmi2k';
import { Filmi9 } from './Filmi9';
import { Filmifen } from './Filmifen';
import { Filmizip } from './Filmizip';
import { FilmpalastTO } from './FilmpalastTO';
import { FourKHDHub } from './FourKHDHub';
import { Frembed } from './Frembed';
import { FrenchCloud } from './FrenchCloud';
import { FullHDFilmizlesene } from './FullHDFilmizlesene';
import { HDHub4u } from './HDHub4u';
import { HiAnime } from './HiAnime';
import { HomeCine } from './HomeCine';
import { KinoGer } from './KinoGer';
import { KinoKing } from './KinoKing';
import { Kokoshka } from './Kokoshka';
import { MalluMV } from './MalluMV';
import { MegaKino } from './MegaKino';
import { MeineCloud } from './MeineCloud';
import { MostraGuarda } from './MostraGuarda';
import { Movie2k } from './Movie2k';
import { MoviesDrive } from './MoviesDrive';
import { Movix } from './Movix';
import { MyCima } from './MyCima';
import { RgShows } from './RgShows';
import { Source } from './Source';
import { StreamKiste } from './StreamKiste';
import { TamilYogi } from './TamilYogi';
import { VerHdLink } from './VerHdLink';
import { Vidlink } from './Vidlink';
import { Vidnest } from './Vidnest';
import { Vidrock } from './Vidrock';
import { VidSrc } from './VidSrc';
import { VixSrc } from './VixSrc';

export * from './Source';

export const createSources = (fetcher: Fetcher): Source[] => {
  const disabledSources = envGet('DISABLED_SOURCES')?.split(',') ?? [];

  return [
    // multi
    new FourKHDHub(fetcher),
    new HDHub4u(fetcher),
    new MoviesDrive(fetcher),
    new VixSrc(fetcher),
    new VidSrc(),
    new RgShows(fetcher),
    new Vidrock(fetcher),
    new Vidnest(fetcher),
    new Vidlink(fetcher),
    new Filmi2k(fetcher),
    new Filmi9(fetcher),
    new Filmifen(fetcher),
    new Filmizip(fetcher),
    new AnimeSalt(fetcher),
    new AniZone(fetcher),
    new HiAnime(fetcher),
    // IN
    new AllMovieLand(fetcher),
    new MalluMV(fetcher),
    new TamilYogi(fetcher),
    // AR
    new MyCima(fetcher),
    // TR
    new FullHDFilmizlesene(fetcher),
    // AL
    new Kokoshka(fetcher),
    // ES / MX
    new CineHDPlus(fetcher),
    new Cuevana(fetcher),
    new Embed69(fetcher),
    new HomeCine(fetcher),
    new VerHdLink(fetcher),
    // DE
    new Einschalten(fetcher),
    new FilmpalastTO(fetcher),
    new KinoGer(fetcher),
    new KinoKing(fetcher),
    new MegaKino(fetcher),
    new MeineCloud(fetcher),
    new Movie2k(fetcher),
    new StreamKiste(fetcher),
    // FR
    new Frembed(fetcher),
    new FrenchCloud(fetcher),
    new Movix(fetcher),
    // IT
    new Eurostreaming(fetcher),
    new MostraGuarda(fetcher),
  ].filter(source => !disabledSources.includes(source.id));
};
