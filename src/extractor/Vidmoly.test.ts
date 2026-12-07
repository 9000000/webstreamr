import winston from 'winston';
import { createTestContext } from '../test';
import { FetcherMock } from '../utils';
import { ExtractorRegistry } from './ExtractorRegistry';
import { Vidmoly } from './Vidmoly';

const logger = winston.createLogger({ transports: [new winston.transports.Console({ level: 'nope' })] });
const extractorRegistry = new ExtractorRegistry(logger, [new Vidmoly(new FetcherMock(`${__dirname}/__fixtures__/Vidmoly`))]);

const ctx = createTestContext();

describe('Vidmoly', () => {
  test('vidmoly.org embed', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://vidmoly.org/embed-trq1jyseattf.html'))).toMatchSnapshot();
  });

  test('vidmoly.org /w/ link is normalized to the embed page', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://vidmoly.org/w/trq1jyseattf'))).toMatchSnapshot();
  });

  test('vidmoly.org with an unknown path is passed through', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://vidmoly.org/'))).toMatchSnapshot();
  });

  test('handle deleted file gracefully', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://vidmoly.org/embed-zzzzzzzzzzzz.html'))).toMatchSnapshot();
  });
});
