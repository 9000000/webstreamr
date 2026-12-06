import { createTestContext } from '../test';
import { FetcherMock, ImdbId } from '../utils';
import { Movie2k } from './Movie2k';

const ctx = createTestContext({ de: 'on' });

describe('Movie2k', () => {
  let source: Movie2k;

  beforeEach(() => {
    source = new Movie2k(new FetcherMock(`${__dirname}/__fixtures__/Movie2k`));
  });

  test('handle inception', async () => {
    const streams = await source.handle(ctx, 'movie', new ImdbId('tt1375666', undefined, undefined));
    expect(streams).toMatchSnapshot();
  });

  test('handle stranger things s01e02', async () => {
    const streams = await source.handle(ctx, 'series', new ImdbId('tt4574334', 1, 2));
    expect(streams).toMatchSnapshot();
  });

  test('handle non-existent episode gracefully', async () => {
    const streams = await source.handle(ctx, 'series', new ImdbId('tt4574334', 99, 99));
    expect(streams).toHaveLength(0);
  });

  test('handle movie missing on site gracefully', async () => {
    const streams = await source.handle(ctx, 'movie', new ImdbId('tt12345678', undefined, undefined));
    expect(streams).toHaveLength(0);
  });

  test('handle dead city s01e01', async () => {
    const streams = await source.handle(ctx, 'series', new ImdbId('tt18546730', 1, 1));
    expect(streams).toMatchSnapshot();
  });

  test('handle ghosts (2019) s01e01 next to a same-named series', async () => {
    const streams = await source.handle(ctx, 'series', new ImdbId('tt8594324', 1, 1));
    expect(streams).toMatchSnapshot();
  });

  test('handle movie only matching other titles in search gracefully', async () => {
    const streams = await source.handle(ctx, 'movie', new ImdbId('tt1160419', undefined, undefined));
    expect(streams).toHaveLength(0);
  });

  test('handle non-existent title gracefully', async () => {
    const streams = await source.handle(ctx, 'movie', new ImdbId('tt0000001', undefined, undefined));
    expect(streams).toHaveLength(0);
  });
});
