import winston from 'winston';
import { createTestContext } from '../test';
import { FetcherMock } from '../utils';
import { ExtractorRegistry } from './ExtractorRegistry';
import { MyCima } from './MyCima';

const logger = winston.createLogger({ transports: [new winston.transports.Console({ level: 'nope' })] });
const myCima = new MyCima(new FetcherMock(`${__dirname}/__fixtures__/MyCima`));
const extractorRegistry = new ExtractorRegistry(logger, [myCima]);

const ctx = createTestContext();

describe('MyCima', () => {
  test('avatar fire and ash 2025', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://mycima-my.com/?edn_player=kwjYmKfFKaVJ'), { referer: 'https://mycima.house/' })).toMatchSnapshot();
  });

  test('does not support other mycima pages', () => {
    expect(myCima.supports(ctx, new URL('https://mycima-my.com/?mycimafsd=abc'))).toBe(false);
  });

  test('player without video', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://mycima-my.com/?edn_player=GONE00000000'), { referer: 'https://mycima.house/' })).toStrictEqual([]);
  });

  test('file without size', async () => {
    const urlResults = await myCima.extract(ctx, new URL('https://mycima-my.com/?edn_player=NOSIZE000000'), {});
    expect(urlResults[0]?.url.href).toBe('https://ednlink.cddn.space/watch/nosize.mp4');
    expect(urlResults[0]?.meta?.bytes).toBeUndefined();
  });
});
