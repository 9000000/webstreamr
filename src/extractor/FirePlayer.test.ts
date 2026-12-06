import winston from 'winston';
import { createTestContext } from '../test';
import { FetcherMock } from '../utils';
import { ExtractorRegistry } from './ExtractorRegistry';
import { FirePlayer } from './FirePlayer';

const logger = winston.createLogger({ transports: [new winston.transports.Console({ level: 'nope' })] });
const extractorRegistry = new ExtractorRegistry(logger, [new FirePlayer(new FetcherMock(`${__dirname}/__fixtures__/FirePlayer`))]);

const ctx = createTestContext();

describe('FirePlayer', () => {
  test('ravok jujutsu kaisen s01e01', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://ravok.buzz/video/0a09c8844ba8f0936c20bd791130d6b6'))).toMatchSnapshot();
  });

  test('ravok unknown video', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://ravok.buzz/video/ffffffffffffffffffffffffffffffff'))).toMatchSnapshot();
  });
});
