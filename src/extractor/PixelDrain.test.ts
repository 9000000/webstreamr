import winston from 'winston';
import { createTestContext } from '../test';
import { CountryCode } from '../types';
import { FetcherMock } from '../utils';
import { ExtractorRegistry } from './ExtractorRegistry';
import { PixelDrain } from './PixelDrain';

const logger = winston.createLogger({ transports: [new winston.transports.Console({ level: 'nope' })] });
const pixelDrain = new PixelDrain(new FetcherMock(`${__dirname}/__fixtures__/PixelDrain`));
const extractorRegistry = new ExtractorRegistry(logger, [pixelDrain]);

const ctx = createTestContext();

describe('PixelDrain', () => {
  test('drishyam 3', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://pixeldrain.dev/u/hrjwHi57'))).toMatchSnapshot();
  });

  test('accepts api file urls', async () => {
    const urlResults = await pixelDrain.extract(ctx, new URL('https://pixeldrain.dev/api/file/hrjwHi57'), {});
    expect(urlResults[0]?.url.href).toBe('https://pixeldrain.dev/api/file/hrjwHi57?download=');
    expect(urlResults[0]?.requestHeaders).toStrictEqual({ Referer: 'https://pixeldrain.dev/u/hrjwHi57' });
  });

  test('keeps given meta', async () => {
    const urlResults = await pixelDrain.extract(ctx, new URL('https://pixeldrain.dev/u/hrjwHi57'), { countryCodes: [CountryCode.ta], height: 720, title: 'Drishyam 3' });
    expect(urlResults[0]?.meta?.countryCodes).toStrictEqual([CountryCode.ta, CountryCode.ml]);
    expect(urlResults[0]?.meta?.height).toBe(720);
    expect(urlResults[0]?.meta?.title).toBe('Drishyam 3');
  });

  test('does not support folders', () => {
    expect(pixelDrain.supports(ctx, new URL('https://pixeldrain.dev/l/abcdef'))).toBe(false);
  });

  test('deleted file', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://pixeldrain.dev/u/zzzzzzzz'))).toStrictEqual([]);
  });
});
