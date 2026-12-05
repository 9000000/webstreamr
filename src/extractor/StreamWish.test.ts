import winston from 'winston';
import { createTestContext } from '../test';
import { FetcherMock } from '../utils';
import { ExtractorRegistry } from './ExtractorRegistry';
import { StreamWish } from './StreamWish';

const logger = winston.createLogger({ transports: [new winston.transports.Console({ level: 'nope' })] });
const extractorRegistry = new ExtractorRegistry(logger, [new StreamWish(new FetcherMock(`${__dirname}/__fixtures__/StreamWish`))]);

const ctx = createTestContext();

describe('StreamWish', () => {
  test('embedwish.com /e/', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://embedwish.com/e/tpzbrzz7p41k'))).toMatchSnapshot();
  });

  test('streamwish.to JS loader falls back to mirror', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://streamwish.to/e/9icce2ca0yir'))).toMatchSnapshot();
  });

  test('hdstream4u.com /file/', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://hdstream4u.com/file/1d0a7kecc3rj'))).toMatchSnapshot();
  });

  test('deleted file', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://wishonly.site/e/bzfdmjlrsqxk'))).toMatchSnapshot();
  });
});
