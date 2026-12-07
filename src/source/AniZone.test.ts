import { createTestContext } from '../test';
import { FetcherMock, TmdbId } from '../utils';
import { AniZone } from './AniZone';

const ctx = createTestContext();

describe('AniZone', () => {
  let source: AniZone;

  beforeEach(() => {
    source = new AniZone(new FetcherMock(`${__dirname}/__fixtures__/AniZone`));
  });

  test('handle your name', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(372058, undefined, undefined));
    expect(streams).toMatchSnapshot();
  });

  test('handle frieren s01e01', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(209867, 1, 1));
    expect(streams).toMatchSnapshot();
  });

  test('handle frieren s01e29 from the sequel entry', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(209867, 1, 29));
    expect(streams).toMatchSnapshot();
  });

  test('handle jujutsu kaisen s02e01', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(95479, 2, 1));
    expect(streams).toMatchSnapshot();
  });

  test('handle unmapped season', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(30991, 2, 1));
    expect(streams).toHaveLength(0);
  });

  test('handle title not on anizone', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(1396, 1, 1));
    expect(streams).toHaveLength(0);
  });

  test('prefer the closer year', async () => {
    // synthetic fixtures
    const streams = await source.handle(ctx, 'series', new TmdbId(999999999, 1, 7));
    expect(streams[0]?.url.href).toBe('https://anizone.to/anime/synth002/7');
  });

  test('handle non-existent title', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(1, undefined, undefined));
    expect(streams).toHaveLength(0);
  });
});
