import winston from 'winston';
import { createTestContext } from '../test';
import { FetcherMock } from '../utils';
import { AbStream } from './AbStream';
import { ExtractorRegistry } from './ExtractorRegistry';

const logger = winston.createLogger({ transports: [new winston.transports.Console({ level: 'nope' })] });
const extractorRegistry = new ExtractorRegistry(logger, [new AbStream(new FetcherMock(`${__dirname}/__fixtures__/AbStream`))]);

const ctx = createTestContext();

describe('AbStream', () => {
  test('abstream.to embed', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://abstream.to/embed-upukz9wze05m.html'))).toMatchSnapshot();
  });

  test('abstream.to /e/ link is normalized', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://abstream.to/e/upukz9wze05m'))).toMatchSnapshot();
  });

  test('deleted file', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://abstream.to/embed-zzzzzzzzzzzz.html'))).toMatchSnapshot();
  });
});
