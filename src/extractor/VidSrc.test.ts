import winston from 'winston';
import { createTestContext } from '../test';
import { Fetcher, FetcherMock } from '../utils';
import { ExtractorRegistry } from './ExtractorRegistry';
import { VidSrc } from './VidSrc';

const logger = winston.createLogger({ transports: [new winston.transports.Console({ level: 'nope' })] });
const extractorRegistry = new ExtractorRegistry(logger, [new VidSrc(new FetcherMock(`${__dirname}/__fixtures__/VidSrc`), ['vidsrc-embed.ru'])]);

const ctx = createTestContext();

describe('VidSrc', () => {
  test('Full Metal Jacket', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://vidsrc-embed.ru/embed/movie/tt0093058'))).toMatchSnapshot();
  });

  test('Black Mirror', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://vidsrc-embed.ru/embed/tv/tt2085059/4-2'))).toMatchSnapshot();
  });

  test('falls back to the next domain when one is parked', async () => {
    const registry = new ExtractorRegistry(logger, [new VidSrc(new FetcherMock(`${__dirname}/__fixtures__/VidSrc`), ['parked-a.vidsrc.test', 'parked-b.vidsrc.test', 'vidsrc-embed.ru'])]);

    for (let i = 0; i < 5; i++) {
      // the order is random, every attempt must end on the working domain
      expect((await registry.handle(createTestContext(), new URL('https://vidsrc-embed.ru/embed/movie/tt0093058'))).length).toBeGreaterThan(0);
    }
  });

  test('finds nothing when all domains are parked', async () => {
    const registry = new ExtractorRegistry(logger, [new VidSrc(new FetcherMock(`${__dirname}/__fixtures__/VidSrc`), ['parked-a.vidsrc.test', 'parked-b.vidsrc.test'])]);

    expect(await registry.handle(createTestContext(), new URL('https://vidsrc-embed.ru/embed/movie/tt0093058'))).toStrictEqual([]);
  });

  test.each([
    ['rcp page without player source', ''],
    ['player page without file', 'src: \'/prorcp/abc\''],
  ])('%s', async (_name, rcpHtml) => {
    const embedHtml = '<title>T</title><iframe id="player_iframe" src="//cloudnestra.test/rcp"></iframe><div class="server" data-hash="h">CloudStream Pro</div>';
    const fetcher = {
      text: async (_ctx: unknown, url: URL) => url.pathname.startsWith('/embed') ? embedHtml : (url.pathname.startsWith('/rcp') ? rcpHtml : '<html></html>'),
    } as unknown as Fetcher;

    expect(await new VidSrc(fetcher, ['vidsrc-embed.ru']).extract(createTestContext(), new URL('https://vidsrc-embed.ru/embed/movie/tt0000001'), {})).toStrictEqual([]);
  });
});
