import winston from 'winston';
import { createTestContext } from '../test';
import { FetcherMock } from '../utils';
import { ExtractorRegistry } from './ExtractorRegistry';
import { MegaPlay } from './MegaPlay';

const logger = winston.createLogger({ transports: [new winston.transports.Console({ level: 'nope' })] });
const megaPlay = new MegaPlay(new FetcherMock(`${__dirname}/__fixtures__/MegaPlay`));
const extractorRegistry = new ExtractorRegistry(logger, [megaPlay]);

const ctx = createTestContext();

describe('MegaPlay', () => {
  test('frieren episode 1 with subtitles', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://megaplay.buzz/stream/ani/154587/1/sub'), { title: 'Sousou no Frieren - Episode 1' })).toMatchSnapshot();
  });

  test('frieren episode 1 dub', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://megaplay.buzz/stream/ani/154587/1/dub'), {})).toMatchSnapshot();
  });

  test('your name without subtitle tracks', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://megaplay.buzz/stream/ani/21519/1/sub'), {})).toMatchSnapshot();
  });

  test('non-existent episode', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://megaplay.buzz/stream/ani/154587/999/sub'), {})).toStrictEqual([]);
  });

  test('unencrypted sources', async () => {
    // synthetic fixtures
    const urlResults = await megaPlay.extract(ctx, new URL('https://megaplay.buzz/stream/ani/900001/1/sub'), {});
    expect(urlResults[0]?.url.href).toContain('/hls/');
    expect(urlResults[0]?.subtitles?.map(subtitle => subtitle.lang)).toStrictEqual(['Klingon', 'und']);
  });

  test('unencrypted single source', async () => {
    // synthetic fixtures
    const urlResults = await megaPlay.extract(ctx, new URL('https://megaplay.buzz/stream/ani/900002/1/sub'), {});
    expect(urlResults[0]?.subtitles).toBeUndefined();
  });

  test('no sources', async () => {
    // synthetic fixtures
    expect(await megaPlay.extract(ctx, new URL('https://megaplay.buzz/stream/ani/900003/1/sub'), {})).toStrictEqual([]);
  });

  test('does not support other megaplay pages', () => {
    expect(megaPlay.supports(ctx, new URL('https://megaplay.buzz/api'))).toBe(false);
  });
});
