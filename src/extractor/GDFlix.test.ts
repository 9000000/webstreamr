import winston from 'winston';
import { createTestContext } from '../test';
import { FetcherMock } from '../utils';
import { ExtractorRegistry } from './ExtractorRegistry';
import { GDFlix } from './GDFlix';

const logger = winston.createLogger({ transports: [new winston.transports.Console({ level: 'nope' })] });
const extractorRegistry = new ExtractorRegistry(logger, [new GDFlix(new FetcherMock(`${__dirname}/__fixtures__/GDFlix`))]);

const ctx = createTestContext();

describe('GDFlix', () => {
  test('stranger things s05e01', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://gdflix.vip/file/NEE3Boss0liNMDK'))).toMatchSnapshot();
  });

  test('file not found', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://gdflix.vip/file/AAAAAAAAAAAAAAA'))).toStrictEqual([]);
  });
});
