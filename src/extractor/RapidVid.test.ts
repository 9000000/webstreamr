import winston from 'winston';
import { createTestContext } from '../test';
import { FetcherMock } from '../utils';
import { ExtractorRegistry } from './ExtractorRegistry';
import { RapidVid } from './RapidVid';

const logger = winston.createLogger({ transports: [new winston.transports.Console({ level: 'nope' })] });
const extractorRegistry = new ExtractorRegistry(logger, [new RapidVid(new FetcherMock(`${__dirname}/__fixtures__/RapidVid`))]);

const ctx = createTestContext();

describe('RapidVid', () => {
  test('player config page', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://rapidvid.org/vx/v1x407eb1ed'), { referer: 'https://www.fullhdfilmizlesene.now/' })).toMatchSnapshot();
  });

  test('encoded file page', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://rapidvid.org/vod/v1x717f8dc5'), { referer: 'https://www.fullhdfilmizlesene.now/' })).toMatchSnapshot();
  });

  test('video not found', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://rapidvid.org/vx/v1xdeadbeef'))).toStrictEqual([]);
  });
});
