import winston from 'winston';
import { createTestContext } from '../test';
import { CountryCode } from '../types';
import { FetcherMock } from '../utils';
import { ExtractorRegistry } from './ExtractorRegistry';
import { GDFlix } from './GDFlix';

const logger = winston.createLogger({ transports: [new winston.transports.Console({ level: 'nope' })] });
const gdFlix = new GDFlix(new FetcherMock(`${__dirname}/__fixtures__/GDFlix`));
const extractorRegistry = new ExtractorRegistry(logger, [gdFlix]);

const ctx = createTestContext();

describe('GDFlix', () => {
  test('stranger things s05e01', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://gdflix.vip/file/NEE3Boss0liNMDK'))).toMatchSnapshot();
  });

  test('file not found', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://gdflix.vip/file/AAAAAAAAAAAAAAA'))).toStrictEqual([]);
  });

  test('keeps given meta', async () => {
    const urlResults = await gdFlix.extract(ctx, new URL('https://gdflix.vip/file/NEE3Boss0liNMDK'), { countryCodes: [CountryCode.ta], height: 720 });
    expect(urlResults[0]?.meta?.countryCodes).toStrictEqual([CountryCode.ta, CountryCode.en, CountryCode.hi]);
    expect(urlResults[0]?.meta?.height).toBe(720);
  });

  test('uses Instant DL url directly if it does not redirect to a wrapper', async () => {
    const urlResults = await gdFlix.extract(ctx, new URL('https://gdflix.vip/file/DIRECTDL0001'), {});
    expect(urlResults[0]?.url.href).toBe('https://busycdn.instadl.rest/direct');
  });

  test('returns nothing without Instant DL link', async () => {
    expect(await gdFlix.extract(ctx, new URL('https://gdflix.vip/file/NOINSTANTDL01'), {})).toStrictEqual([]);
  });
});
