import { Cacheable, CacheableMemory, Keyv } from 'cacheable';
import { Context } from '../types';
import { createKeyvSqlite } from './cache';
import { Fetcher } from './Fetcher';
import { getTmdbId, Id } from './id';
import { getTmdbNameAndYear } from './tmdb';

/**
 * Maps Stremio's TMDB/IMDb keyed requests to anime entries (AniList/MyAnimeList), which is how anime sites organise their catalogue.
 *
 * - arm.haglund.dev (anime-lists based) gives the AniList/MAL/AniDB/Kitsu ids of every anime entry belonging to a TMDB id and TMDB season.
 * - AniList GraphQL gives titles, start date and episode count of those entries.
 *
 * TMDB often puts several anime entries (sequels, cours) into one season, e.g. Frieren has every entry in TMDB season 1,
 * so a TMDB episode number is mapped onto the entries of its season in airing order: S01E29 is episode 1 of the second entry.
 *
 * Limitations:
 * - an entry with unknown episode count (still airing) swallows all following episodes, the mapping can be off if the anime-lists data is incomplete.
 * - specials (TMDB season 0) are not mapped.
 * - if ARM knows nothing about a TMDB id, movies and season 1 fall back to the TMDB titles with the episode number unchanged, later seasons are not mapped.
 */

export interface AnimeEntry {
  anilistId: number | undefined;
  malId: number | undefined;
  anidbId: number | undefined;
  kitsuId: number | undefined;
  // AniList format, e.g. TV, MOVIE, ONA
  format: string | undefined;
  // romaji, English, native and synonyms (AniList) or TMDB names in the fallback
  titles: string[];
  year: number | undefined;
  episodes: number | undefined;
}

export interface AnimeMapping extends AnimeEntry {
  // episode number within the anime entry, undefined for movies
  episode: number | undefined;
  // amount of TMDB season episodes covered by previous entries of the same season
  episodeOffset: number;
}

interface ArmEntryPartial {
  'anidb': number | null;
  'anilist': number | null;
  'kitsu': number | null;
  'myanimelist': number | null;
  'themoviedb-season': number | null;
}

interface AniListMediaPartial {
  id: number;
  idMal: number | null;
  format: string | null;
  episodes: number | null;
  startDate: { year: number | null; month: number | null; day: number | null };
  title: { romaji: string | null; english: string | null; native: string | null };
  synonyms: string[];
}

interface AniListResponsePartial {
  data: { Page: { media: AniListMediaPartial[] } };
}

interface CachedAnimeEntry extends AnimeEntry {
  tmdbSeason: number | null;
  startDate: number;
}

const animeEntriesCache = new Cacheable({
  nonBlocking: true,
  primary: new Keyv({ store: new CacheableMemory({ lruSize: 1024 }) }),
  secondary: createKeyvSqlite('anime-mapping'),
});

const ANIME_ENTRIES_TTL = 86400000; // 24h

const ANILIST_QUERY = 'query($ids:[Int]){Page(perPage:50){media(id_in:$ids,type:ANIME){id idMal format episodes startDate{year month day} title{romaji english native} synonyms}}}';

const fetchAnimeEntries = async (ctx: Context, fetcher: Fetcher, tmdbId: number): Promise<CachedAnimeEntry[]> => {
  const armEntries = await fetcher.json(ctx, new URL(`https://arm.haglund.dev/api/v2/themoviedb?id=${tmdbId}`)) as ArmEntryPartial[];

  const anilistIds = armEntries.map(armEntry => armEntry.anilist).filter(anilistId => anilistId !== null);
  if (!anilistIds.length) {
    return [];
  }

  const response = JSON.parse(await fetcher.textPost(
    ctx,
    new URL('https://graphql.anilist.co'),
    JSON.stringify({ query: ANILIST_QUERY, variables: { ids: anilistIds } }),
    { headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' } },
  )) as AniListResponsePartial;

  const mediaById = new Map(response.data.Page.media.map(media => [media.id, media]));

  return armEntries
    .filter(armEntry => armEntry.anilist !== null && mediaById.has(armEntry.anilist))
    .map((armEntry) => {
      const media = mediaById.get(armEntry.anilist as number) as AniListMediaPartial;
      const { year, month, day } = media.startDate;

      return {
        anilistId: media.id,
        malId: media.idMal ?? armEntry.myanimelist ?? undefined,
        anidbId: armEntry.anidb ?? undefined,
        kitsuId: armEntry.kitsu ?? undefined,
        format: media.format ?? undefined,
        titles: [...new Set([media.title.romaji, media.title.english, media.title.native, ...media.synonyms].filter(title => !!title))] as string[],
        year: year ?? undefined,
        episodes: media.episodes ?? undefined,
        tmdbSeason: armEntry['themoviedb-season'],
        startDate: (year ?? 9999) * 10000 + (month ?? 12) * 100 + (day ?? 31),
      };
    })
    .sort((a, b) => a.startDate - b.startDate);
};

const getAnimeEntries = async (ctx: Context, fetcher: Fetcher, tmdbId: number): Promise<CachedAnimeEntry[]> => {
  const cacheKey = `tmdb_${tmdbId}`;

  let entries = await animeEntriesCache.get<CachedAnimeEntry[]>(cacheKey);
  if (!entries) {
    entries = await fetchAnimeEntries(ctx, fetcher, tmdbId);
    await animeEntriesCache.set<CachedAnimeEntry[]>(cacheKey, entries, ANIME_ENTRIES_TTL);
  }

  return entries;
};

const toAnimeEntry = (entry: CachedAnimeEntry): AnimeEntry => ({
  anilistId: entry.anilistId,
  malId: entry.malId,
  anidbId: entry.anidbId,
  kitsuId: entry.kitsuId,
  format: entry.format,
  titles: entry.titles,
  year: entry.year,
  episodes: entry.episodes,
});

export const getAnimeMapping = async (ctx: Context, fetcher: Fetcher, id: Id): Promise<AnimeMapping | undefined> => {
  const tmdbId = await getTmdbId(ctx, fetcher, id);

  // ARM does not tell TMDB movie and TV ids apart, movies are the entries without TMDB season
  const entries = (await getAnimeEntries(ctx, fetcher, tmdbId.id))
    .filter(entry => entry.tmdbSeason === (tmdbId.season ?? null));

  if (!entries.length) {
    if (tmdbId.season !== undefined && tmdbId.season !== 1) {
      return undefined;
    }

    const [name, year, originalName] = await getTmdbNameAndYear(ctx, fetcher, tmdbId, 'en');

    return {
      anilistId: undefined,
      malId: undefined,
      anidbId: undefined,
      kitsuId: undefined,
      format: undefined,
      titles: [...new Set([name, originalName])],
      year,
      episodes: undefined,
      episode: tmdbId.episode,
      episodeOffset: 0,
    };
  }

  if (tmdbId.episode === undefined) {
    return { ...toAnimeEntry(entries[0] as CachedAnimeEntry), episode: undefined, episodeOffset: 0 };
  }

  let episodeOffset = 0;
  for (const entry of entries) {
    if (entry.episodes === undefined || tmdbId.episode <= episodeOffset + entry.episodes) {
      return { ...toAnimeEntry(entry), episode: tmdbId.episode - episodeOffset, episodeOffset };
    }

    episodeOffset += entry.episodes;
  }

  return undefined;
};
