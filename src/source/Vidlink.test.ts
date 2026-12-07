import { createTestContext } from '../test';
import { FetcherMock, TmdbId } from '../utils';
import { Vidlink } from './Vidlink';

const ctx = createTestContext();

describe('Vidlink', () => {
  let source: Vidlink;

  beforeEach(() => {
    source = new Vidlink(new FetcherMock(`${__dirname}/__fixtures__/Vidlink`));
  });

  test('handle inception', async () => {
    expect(await source.handle(ctx, 'movie', new TmdbId(27205, undefined, undefined))).toMatchSnapshot();
  });

  test('handle breaking bad s01e01', async () => {
    expect(await source.handle(ctx, 'series', new TmdbId(1396, 1, 1))).toMatchSnapshot();
  });
});
