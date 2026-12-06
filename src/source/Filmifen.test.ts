import { createTestContext } from '../test';
import { FetcherMock, ImdbId } from '../utils';
import { Filmifen } from './Filmifen';

const ctx = createTestContext({ multi: 'on' });

describe('Filmifen', () => {
  let source: Filmifen;

  beforeEach(() => {
    source = new Filmifen(new FetcherMock(`${__dirname}/__fixtures__/Filmifen`));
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
    const streams = await source.handle(ctx, 'series', new ImdbId('tt4574334', 1, 99));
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
});
