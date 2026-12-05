import winston from 'winston';
import { createTestContext } from '../test';
import { FetcherMock } from '../utils';
import { ExtractorRegistry } from './ExtractorRegistry';
import { Vidrock } from './Vidrock';

const logger = winston.createLogger({ transports: [new winston.transports.Console({ level: 'nope' })] });
const extractorRegistry = new ExtractorRegistry(logger, [new Vidrock(new FetcherMock(`${__dirname}/__fixtures__/Vidrock`))]);

const ctx = createTestContext();

describe('Vidrock', () => {
  test('handle inception', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://vidrock.net/api/movie/27205'))).toMatchSnapshot();
  });

  test('reports an error instead of caching nothing if every server fails', async () => {
    const urlResults = await extractorRegistry.handle(ctx, new URL('https://vidrock.net/api/movie/1'));

    expect(urlResults).toHaveLength(1);
    expect(urlResults[0]?.error).toBeDefined();
  });

  test('handle breaking bad s01e01', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://vidrock.net/api/tv/1396/1/1'))).toMatchSnapshot();
  });
});
