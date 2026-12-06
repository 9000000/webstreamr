import { createTestContext } from '../test';
import { FetcherMock, TmdbId } from '../utils';
import { AnimeSalt } from './AnimeSalt';

const ctx = createTestContext({ hi: 'on' });

describe('AnimeSalt', () => {
  let source: AnimeSalt;

  beforeEach(() => {
    source = new AnimeSalt(new FetcherMock(`${__dirname}/__fixtures__/AnimeSalt`));
  });

  test('handle jujutsu kaisen s02e01', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(95479, 2, 1));
    expect(streams).toMatchSnapshot();
  });

  test('handle jujutsu kaisen 0', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(810693, undefined, undefined));
    expect(streams).toMatchSnapshot();
  });

  test('handle non-existent episode', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(95479, 1, 999));
    expect(streams).toHaveLength(0);
  });

  test('handle non-existent title', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(1, undefined, undefined));
    expect(streams).toHaveLength(0);
  });
});
