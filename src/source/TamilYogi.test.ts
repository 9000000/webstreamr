import { createTestContext } from '../test';
import { FetcherMock, TmdbId } from '../utils';
import { TamilYogi } from './TamilYogi';

const ctx = createTestContext({ ta: 'on' });

describe('TamilYogi', () => {
  let source: TamilYogi;

  beforeEach(() => {
    source = new TamilYogi(new FetcherMock(`${__dirname}/__fixtures__/TamilYogi`));
  });

  test('handle non-existent movie gracefully', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(900102, undefined, undefined));
    expect(streams).toMatchSnapshot();
  });

  test('handle Invictus 2009', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(22954, undefined, undefined));
    expect(streams).toMatchSnapshot();
  });

  test('handle Jujutsu Kaisen s1e2', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(95479, 1, 2));
    expect(streams).toMatchSnapshot();
  });

  test('handle non-existent Jujutsu Kaisen episode gracefully', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(95479, 1, 99));
    expect(streams).toMatchSnapshot();
  });

  test('handle Fifties Professionals s1e3 with "Epi" server names', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(900101, 1, 3));
    expect(streams).toMatchSnapshot();
  });

  test('handle Hope 2026 listed on two pages', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(1058424, undefined, undefined));
    expect(streams).toMatchSnapshot();
  });

  test('skip pages linking a different TMDB movie', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(900103, undefined, undefined));
    expect(streams).toStrictEqual([]);
  });

  test('skip results with a different year', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(900104, undefined, undefined));
    expect(streams).toStrictEqual([]);
  });

  test('skip results for a different season', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(900105, 2, 1));
    expect(streams).toStrictEqual([]);
  });
});
