import { createTestContext } from '../test';
import { FetcherMock, ImdbId } from '../utils';
import { MoviesDrive } from './MoviesDrive';

const ctx = createTestContext();

describe('MoviesDrive', () => {
  let source: MoviesDrive;

  beforeEach(() => {
    source = new MoviesDrive(new FetcherMock(`${__dirname}/__fixtures__/MoviesDrive`));
  });

  test('handle inception', async () => {
    const streams = await source.handle(ctx, 'movie', new ImdbId('tt1375666', undefined, undefined));
    expect(streams).toMatchSnapshot();
  });

  test('handle stranger things s05e01', async () => {
    const streams = await source.handle(ctx, 'series', new ImdbId('tt4574334', 5, 1));
    expect(streams).toMatchSnapshot();
  });

  test('handle non-existent title', async () => {
    const streams = await source.handle(ctx, 'movie', new ImdbId('tt0000001', undefined, undefined));
    expect(streams).toHaveLength(0);
  });
});
