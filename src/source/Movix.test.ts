import { createTestContext } from '../test';
import { Fetcher, FetcherMock, TmdbId } from '../utils';
import { Movix } from './Movix';

const ctx = createTestContext({ fr: 'on' });

describe('Movix', () => {
  let source: Movix;

  beforeEach(() => {
    source = new Movix(new FetcherMock(`${__dirname}/__fixtures__/Movix`));
  });

  test('handles non-existent show gracefully', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(46080, 1, 999));
    expect(streams).toMatchSnapshot();
  });

  test('handles non-existent movie gracefully', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(548473, undefined, undefined));
    expect(streams).toMatchSnapshot();
  });

  test('handle tmdb black mirror s4e2', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(42009, 4, 2));
    expect(streams).toMatchSnapshot();
  });

  test('handle battle royal', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(3176, undefined, undefined));
    expect(streams).toMatchSnapshot();
  });

  test.each([
    ['movie' as const, new TmdbId(999001, undefined, undefined), 'Unknown (2020)'],
    ['series' as const, new TmdbId(999002, 1, 1), 'Unknown S01E01'],
  ])('%s without tmdb_details', async (type, tmdbId, title) => {
    const playerLinks = { player_links: [{ decoded_url: 'https://example.com/video' }] };
    const fetcher = {
      json: async (_ctx: unknown, url: URL) => {
        if (url.host.includes('themoviedb')) {
          return { title: 'X', original_title: 'X', release_date: '2020-01-01', name: 'X', original_name: 'X', first_air_date: '2020-01-01' };
        }

        return tmdbId.season ? { current_episode: playerLinks } : playerLinks;
      },
    } as unknown as Fetcher;

    const [result] = await new Movix(fetcher).handle(ctx, type, tmdbId);
    expect(result?.meta?.title).toBe(title);
  });
});
