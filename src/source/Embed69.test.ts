import { createTestContext } from '../test';
import { FetcherMock, ImdbId } from '../utils';
import { Embed69 } from './Embed69';

const ctx = createTestContext({ es: 'on', mx: 'on' });

describe('Embed69', () => {
  let source: Embed69;

  beforeEach(() => {
    source = new Embed69(new FetcherMock(`${__dirname}/__fixtures__/Embed69`));
  });

  test('handles non-existent movies gracefully', async () => {
    const streams = await source.handle(ctx, 'movie', new ImdbId('tt12345678', undefined, undefined));
    expect(streams).toHaveLength(0);
  });

  test('handles pages without dataLink gracefully', async () => {
    const streams = await source.handle(ctx, 'movie', new ImdbId('tt0000002', undefined, undefined));
    expect(streams).toHaveLength(0);
  });

  test('handle inception', async () => {
    const streams = await source.handle(ctx, 'movie', new ImdbId('tt1375666', undefined, undefined));
    expect(streams).toMatchSnapshot();
  });

  test('does not return mx content for es', async () => {
    const streams = await source.handle(createTestContext({ es: 'on' }), 'movie', new ImdbId('tt1375666', undefined, undefined));
    expect(streams).toMatchSnapshot();
  });

  test('handle breaking bad s1e1', async () => {
    const streams = await source.handle(ctx, 'series', new ImdbId('tt0903747', 1, 1));
    expect(streams).toMatchSnapshot();
  });
});
