import { createTestContext } from '../test';
import { FetcherMock, ImdbId } from '../utils';
import { Filmi2k } from './Filmi2k';

const ctx = createTestContext({ multi: 'on' });

describe('Filmi2k', () => {
  let source: Filmi2k;

  beforeEach(() => {
    source = new Filmi2k(new FetcherMock(`${__dirname}/__fixtures__/Filmi2k`));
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
