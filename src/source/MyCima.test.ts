import { createTestContext } from '../test';
import { FetcherMock, TmdbId } from '../utils';
import { MyCima } from './MyCima';

const ctx = createTestContext({ ar: 'on' });

describe('MyCima', () => {
  let source: MyCima;

  beforeEach(() => {
    source = new MyCima(new FetcherMock(`${__dirname}/__fixtures__/MyCima`));
  });

  test('handle Avatar: Fire and Ash 2025 dubbed and subtitled', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(83533, undefined, undefined));
    expect(streams).toMatchSnapshot();
  });

  test('handle Oppenheimer 2023', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(872585, undefined, undefined));
    expect(streams).toMatchSnapshot();
  });

  test('handle Squid Game s2e1', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(93405, 2, 1));
    expect(streams).toMatchSnapshot();
  });

  test('handle movie not listed', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(157336, undefined, undefined));
    expect(streams).toStrictEqual([]);
  });

  test('skip results without latin title, with a different year or episodes for movies', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(900301, undefined, undefined));
    expect(streams).toStrictEqual([]);
  });

  test('skip episodes of other seasons', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(900302, 2, 1));
    expect(streams).toStrictEqual([]);
  });
});
