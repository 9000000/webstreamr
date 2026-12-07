import { createTestContext } from '../test';
import { FetcherMock, TmdbId } from '../utils';
import { Vidnest } from './Vidnest';

const ctx = createTestContext();

describe('Vidnest', () => {
  let source: Vidnest;

  beforeEach(() => {
    source = new Vidnest(new FetcherMock(`${__dirname}/__fixtures__/Vidnest`));
  });

  test('handle inception', async () => {
    expect(await source.handle(ctx, 'movie', new TmdbId(27205, undefined, undefined))).toMatchSnapshot();
  });

  test('handle breaking bad s01e01', async () => {
    expect(await source.handle(ctx, 'series', new TmdbId(1396, 1, 1))).toMatchSnapshot();
  });
});
