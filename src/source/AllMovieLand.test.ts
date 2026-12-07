import { createTestContext } from '../test';
import { FetcherMock, ImdbId } from '../utils';
import { AllMovieLand } from './AllMovieLand';

const ctx = createTestContext({ hi: 'on' });

describe('AllMovieLand', () => {
  let source: AllMovieLand;

  beforeEach(() => {
    source = new AllMovieLand(new FetcherMock(`${__dirname}/__fixtures__/AllMovieLand`));
  });

  test('handle inception', async () => {
    const streams = await source.handle(ctx, 'movie', new ImdbId('tt1375666', undefined, undefined));
    expect(streams).toMatchSnapshot();
  });

  test('reuses the player domain', async () => {
    // episodes not requested by other tests, so neither is answered from the source result cache
    await source.handle(ctx, 'series', new ImdbId('tt0903747', 1, 2));
    const streams = await source.handle(ctx, 'series', new ImdbId('tt0903747', 1, 3));
    expect(streams[0]?.url.host).toBe('luxki440das.com');
  });

  test('handle breaking bad s01e01', async () => {
    const streams = await source.handle(ctx, 'series', new ImdbId('tt0903747', 1, 1));
    expect(streams).toMatchSnapshot();
  });
});
