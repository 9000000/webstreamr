import { createTestContext } from '../test';
import { FetcherMock, TmdbId } from '../utils';
import { ToonWorld4All } from './ToonWorld4All';

const ctx = createTestContext();

describe('ToonWorld4All', () => {
  let source: ToonWorld4All;

  beforeEach(() => {
    source = new ToonWorld4All(new FetcherMock(`${__dirname}/__fixtures__/ToonWorld4All`));
  });

  test('handle suzume 2022', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(916224, undefined, undefined));
    expect(streams).toMatchSnapshot();
  });

  test('handle classroom of the elite s04e01', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(72517, 4, 1));
    expect(streams).toMatchSnapshot();
  });

  test('handle non-existent episode', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(72517, 4, 99));
    expect(streams).toHaveLength(0);
  });

  test('handle bleach s05e01 with absolute episode numbering', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(30984, 5, 1));
    expect(streams).toMatchSnapshot();
  });

  test('skips movies without supported hosters and series posts', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(9502, undefined, undefined));
    expect(streams).toHaveLength(0);
  });

  test('skips archive pages and redirects without data', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(2, undefined, undefined));
    expect(streams).toMatchSnapshot();
  });

  test('handle non-existent title', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(1, undefined, undefined));
    expect(streams).toHaveLength(0);
  });
});
