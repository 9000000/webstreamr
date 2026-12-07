import winston from 'winston';
import { createTestContext } from '../test';
import { FetcherMock } from '../utils';
import { ExtractorRegistry } from './ExtractorRegistry';
import { Vidlink } from './Vidlink';

const logger = winston.createLogger({ transports: [new winston.transports.Console({ level: 'nope' })] });
const extractorRegistry = new ExtractorRegistry(logger, [new Vidlink(new FetcherMock(`${__dirname}/__fixtures__/Vidlink`))]);

const ctx = createTestContext();

describe('Vidlink', () => {
  beforeEach(() => {
    // the API token embeds an expiry timestamp, keep it stable so requests match their fixtures
    jest.spyOn(Date, 'now').mockReturnValue(1796681933000);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('inception', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://vidlink.pro/movie/27205'))).toMatchSnapshot();
  });

  test('breaking bad s01e01', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://vidlink.pro/tv/1396/1/1'))).toMatchSnapshot();
  });

  test('hls playlist', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://vidlink.pro/movie/900001'))).toMatchSnapshot();
  });

  test('hls playlist without headers', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://vidlink.pro/movie/900003'))).toMatchSnapshot();
  });

  test('not found', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://vidlink.pro/movie/900002'))).toStrictEqual([]);
  });
});
