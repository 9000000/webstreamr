import { createTestContext } from '../test';
import { FetcherMock, TmdbId } from '../utils';
import { FullHDFilmizlesene } from './FullHDFilmizlesene';

const ctx = createTestContext({ tr: 'on' });

describe('FullHDFilmizlesene', () => {
  let source: FullHDFilmizlesene;

  beforeEach(() => {
    source = new FullHDFilmizlesene(new FetcherMock(`${__dirname}/__fixtures__/FullHDFilmizlesene`));
  });

  test('handle Inception 2010', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(27205, undefined, undefined));
    expect(streams).toMatchSnapshot();
  });

  test('handle Oppenheimer 2023 without original title', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(872585, undefined, undefined));
    expect(streams).toMatchSnapshot();
  });

  test('handle Avatar: Fire and Ash 2025', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(83533, undefined, undefined));
    expect(streams).toMatchSnapshot();
  });

  test('skip results with a different year', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(900401, undefined, undefined));
    expect(streams).toStrictEqual([]);
  });

  test('skip results with a different title and pages without servers', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(900402, undefined, undefined));
    expect(streams).toStrictEqual([]);
  });
});
