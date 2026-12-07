import { createTestContext } from '../test';
import { FetcherMock, TmdbId } from '../utils';
import { HiAnime } from './HiAnime';

const ctx = createTestContext();

describe('HiAnime', () => {
  let source: HiAnime;

  beforeEach(() => {
    source = new HiAnime(new FetcherMock(`${__dirname}/__fixtures__/HiAnime`));
  });

  test('handle your name', async () => {
    expect(await source.handle(ctx, 'movie', new TmdbId(372058, undefined, undefined))).toMatchSnapshot();
  });

  test('handle frieren s01e01', async () => {
    expect(await source.handle(ctx, 'series', new TmdbId(209867, 1, 1))).toMatchSnapshot();
  });

  test('handle frieren s01e29 from the sequel entry', async () => {
    expect(await source.handle(ctx, 'series', new TmdbId(209867, 1, 29))).toMatchSnapshot();
  });

  test('handle non-anime title', async () => {
    expect(await source.handle(ctx, 'series', new TmdbId(1396, 1, 1))).toHaveLength(0);
  });
});
