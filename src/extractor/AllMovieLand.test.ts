import winston from 'winston';
import { createTestContext } from '../test';
import { FetcherMock } from '../utils';
import { AllMovieLand } from './AllMovieLand';
import { ExtractorRegistry } from './ExtractorRegistry';

const logger = winston.createLogger({ transports: [new winston.transports.Console({ level: 'nope' })] });
const extractorRegistry = new ExtractorRegistry(logger, [new AllMovieLand(new FetcherMock(`${__dirname}/__fixtures__/AllMovieLand`))]);

const ctx = createTestContext();

describe('AllMovieLand', () => {
  test('handle inception', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://luxki440das.com/play/tt1375666'), { referer: 'https://allmovieland.art/' })).toMatchSnapshot();
  });

  test('handle breaking bad s01e01', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://luxki440das.com/play/tt0903747?s=1&e=1'), { referer: 'https://allmovieland.art/' })).toMatchSnapshot();
  });

  test('handle unknown episode', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://luxki440das.com/play/tt0903747?s=99&e=1'), { referer: 'https://allmovieland.art/' })).toEqual([]);
  });

  test('handle unknown title', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://luxki440das.com/play/tt9999999'), { referer: 'https://allmovieland.art/' })).toMatchSnapshot();
  });
});
