import { createTestContext } from '../test';
import { FetcherMock, ImdbId } from '../utils';
import { KinoKing } from './KinoKing';

const ctx = createTestContext({ de: 'on' });

describe('KinoKing', () => {
  let source: KinoKing;

  beforeEach(() => {
    source = new KinoKing(new FetcherMock(`${__dirname}/__fixtures__/KinoKing`));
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

  test('handle non-existent title gracefully', async () => {
    const streams = await source.handle(ctx, 'movie', new ImdbId('tt0000001', undefined, undefined));
    expect(streams).toHaveLength(0);
  });
});
