import winston from 'winston';
import { createTestContext } from '../test';
import { FetcherMock } from '../utils';
import { AniZone } from './AniZone';
import { ExtractorRegistry } from './ExtractorRegistry';

const logger = winston.createLogger({ transports: [new winston.transports.Console({ level: 'nope' })] });
const aniZone = new AniZone(new FetcherMock(`${__dirname}/__fixtures__/AniZone`));
const extractorRegistry = new ExtractorRegistry(logger, [aniZone]);

const ctx = createTestContext();

describe('AniZone', () => {
  test('frieren episode 1', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://anizone.to/anime/mdkytdqp/1'), { referer: 'https://anizone.to/', title: 'Sousou no Frieren - Episode 1' })).toMatchSnapshot();
  });

  test('your name', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://anizone.to/anime/seljkval/1'), { referer: 'https://anizone.to/', title: 'Kimi no Na wa.' })).toMatchSnapshot();
  });

  test('non-existent episode', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://anizone.to/anime/mdkytdqp/999'), { referer: 'https://anizone.to/' })).toStrictEqual([]);
  });

  test('page without player', async () => {
    // synthetic fixture
    expect(await extractorRegistry.handle(ctx, new URL('https://anizone.to/anime/synth001/1'), {})).toStrictEqual([]);
  });

  test('player without subtitles and resolutions', async () => {
    // synthetic fixtures
    const urlResults = await aniZone.extract(ctx, new URL('https://anizone.to/anime/synth002/1'), {});
    expect(urlResults[0]?.url.href).toBe('https://cdn.anizone.test/synth002/master.m3u8');
    expect(urlResults[0]?.meta).toStrictEqual({ countryCodes: ['multi', 'mx', 'pt', 'ja'] });
  });

  test('does not support other anizone pages', () => {
    expect(aniZone.supports(ctx, new URL('https://anizone.to/anime/mdkytdqp'))).toBe(false);
  });
});
