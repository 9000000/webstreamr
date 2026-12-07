import { createTestContext } from '../test';
import { FetcherMock, TmdbId } from '../utils';
import { MalluMV } from './MalluMV';

const ctx = createTestContext({ ml: 'on' });

describe('MalluMV', () => {
  let source: MalluMV;

  beforeEach(() => {
    source = new MalluMV(new FetcherMock(`${__dirname}/__fixtures__/MalluMV`));
  });

  test('handle Drishyam 3 2026', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(847742, undefined, undefined));
    expect(streams).toMatchSnapshot();
  });

  test('handle movie not listed', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(27205, undefined, undefined));
    expect(streams).toStrictEqual([]);
  });

  test('skip results without year, with a different year or a different title', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(900201, undefined, undefined));
    expect(streams).toStrictEqual([]);
  });
});
