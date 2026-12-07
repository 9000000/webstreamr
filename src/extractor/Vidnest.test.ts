import crypto from 'crypto';
import winston from 'winston';
import { createTestContext } from '../test';
import { FetcherMock } from '../utils';
import { ExtractorRegistry } from './ExtractorRegistry';
import { Vidnest } from './Vidnest';

const logger = winston.createLogger({ transports: [new winston.transports.Console({ level: 'nope' })] });
const vidnest = new Vidnest(new FetcherMock(`${__dirname}/__fixtures__/Vidnest`));
const extractorRegistry = new ExtractorRegistry(logger, [vidnest]);

const ctx = createTestContext();

describe('Vidnest', () => {
  beforeEach(() => {
    // the API wants a random nonce per request, keep it stable so requests match their fixtures
    let counter = 0;
    jest.spyOn(crypto, 'randomBytes').mockImplementation(() => crypto.createHash('sha256').update(`vidnest-test-${counter++}`).digest().subarray(0, 16));
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('yflix inception', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://promox.vidnest.fun/yflix/movie/27205'))).toMatchSnapshot();
  });

  test('vidzee inception mkv', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://promox.vidnest.fun/vidzee/movie/27205'))).toMatchSnapshot();
  });

  test('ophim inception', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://promox.vidnest.fun/ophim/movie/27205'))).toMatchSnapshot();
  });

  test('primesrc breaking bad s01e01', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://promox.vidnest.fun/primesrc/tv/1396/1/1'))).toMatchSnapshot();
  });

  test('drops dead playlists', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://promox.vidnest.fun/rogflix/tv/1396/1/1'))).toMatchSnapshot();
  });

  test('handles unencrypted responses without streams', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://promox.vidnest.fun/flixhq/movie/900001'))).toStrictEqual([]);
  });
});
