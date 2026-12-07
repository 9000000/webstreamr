import { createTestContext } from '../test';
import { getAnimeMapping } from './anime';
import { FetcherMock } from './FetcherMock';
import { ImdbId, TmdbId } from './id';

const fetcher = new FetcherMock(`${__dirname}/__fixtures__/anime`);
const ctx = createTestContext();

describe('getAnimeMapping', () => {
  test('movie', async () => {
    expect(await getAnimeMapping(ctx, fetcher, new TmdbId(372058, undefined, undefined))).toMatchSnapshot();
  });

  test('first entry of a season', async () => {
    const mapping = await getAnimeMapping(ctx, fetcher, new TmdbId(209867, 1, 1));
    expect(mapping).toMatchSnapshot();
  });

  test('sequel entry within the same tmdb season', async () => {
    const mapping = await getAnimeMapping(ctx, fetcher, new TmdbId(209867, 1, 29));
    expect(mapping).toMatchObject({ anilistId: 182255, malId: 59978, episode: 1, episodeOffset: 28, year: 2026 });
  });

  test('imdb id and own tmdb season', async () => {
    const mapping = await getAnimeMapping(ctx, fetcher, new ImdbId('tt12343534', 2, 3));
    expect(mapping).toMatchObject({ anilistId: 145064, episode: 3, episodeOffset: 0 });
  });

  test('episode beyond all entries', async () => {
    expect(await getAnimeMapping(ctx, fetcher, new TmdbId(30991, 1, 99))).toBeUndefined();
  });

  test('later season without mapping', async () => {
    expect(await getAnimeMapping(ctx, fetcher, new TmdbId(30991, 2, 1))).toBeUndefined();
  });

  test('falls back to tmdb names', async () => {
    expect(await getAnimeMapping(ctx, fetcher, new TmdbId(1396, 1, 5))).toMatchSnapshot();
  });

  test('movie falls back to tmdb names', async () => {
    expect(await getAnimeMapping(ctx, fetcher, new TmdbId(27205, undefined, undefined))).toMatchObject({ titles: ['Inception'], year: 2010, episode: undefined });
  });

  test('incomplete data', async () => {
    // synthetic fixtures: entries without AniList id or AniList media, media without optional fields
    expect(await getAnimeMapping(ctx, fetcher, new TmdbId(999999999, 1, 7))).toStrictEqual({
      anilistId: 999999991,
      malId: undefined,
      anidbId: undefined,
      kitsuId: undefined,
      format: undefined,
      titles: ['Synthetic Anime'],
      year: undefined,
      episodes: undefined,
      episode: 7,
      episodeOffset: 0,
    });
  });
});
