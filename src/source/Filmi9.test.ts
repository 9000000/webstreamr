import { createTestContext } from '../test';
import { FetcherMock, ImdbId } from '../utils';
import { Filmi9 } from './Filmi9';

const ctx = createTestContext({ multi: 'on' });

describe('Filmi9', () => {
  let source: Filmi9;

  beforeEach(() => {
    source = new Filmi9(new FetcherMock(`${__dirname}/__fixtures__/Filmi9`));
  });

  test('handle inception', async () => {
    const streams = await source.handle(ctx, 'movie', new ImdbId('tt1375666', undefined, undefined));
    expect(streams).toMatchSnapshot();
  });

  test('handle stranger things s04e02', async () => {
    const streams = await source.handle(ctx, 'series', new ImdbId('tt4574334', 4, 2));
    expect(streams).toMatchSnapshot();
  });

  test('handle non-existent episode gracefully', async () => {
    const streams = await source.handle(ctx, 'series', new ImdbId('tt4574334', 4, 99));
    expect(streams).toHaveLength(0);
  });

  test('handle non-existent season gracefully', async () => {
    const streams = await source.handle(ctx, 'series', new ImdbId('tt4574334', 99, 1));
    expect(streams).toHaveLength(0);
  });

  test('handle non-existent title gracefully', async () => {
    const streams = await source.handle(ctx, 'movie', new ImdbId('tt0000001', undefined, undefined));
    expect(streams).toHaveLength(0);
  });

  test('handle same-named movie with a different imdb id gracefully', async () => {
    const streams = await source.handle(ctx, 'movie', new ImdbId('tt9999991', undefined, undefined));
    expect(streams).toHaveLength(0);
  });
});
