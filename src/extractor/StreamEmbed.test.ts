import winston from 'winston';
import { createTestContext } from '../test';
import { Fetcher, FetcherMock } from '../utils';
import { ExtractorRegistry } from './ExtractorRegistry';
import { StreamEmbed } from './StreamEmbed';

const logger = winston.createLogger({ transports: [new winston.transports.Console({ level: 'nope' })] });
const extractorRegistry = new ExtractorRegistry(logger, [new StreamEmbed(new FetcherMock(`${__dirname}/__fixtures__/StreamEmbed`))]);

const ctx = createTestContext();

describe('StreamEmbed', () => {
  test('watch.gxplayer.xyz', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://watch.gxplayer.xyz/watch?v=MEKI92PU'))).toMatchSnapshot();
  });

  test('video is not ready', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://watch.gxplayer.xyz/watch?v=PBO90WAS'))).toMatchSnapshot();
  });

  test('page without video data', async () => {
    const fetcher = { text: async () => '<html></html>' } as unknown as Fetcher;

    expect(await new StreamEmbed(fetcher).extract(ctx, new URL('https://watch.gxplayer.xyz/watch?v=NOVIDEO'), {})).toStrictEqual([]);
  });

  test.each([
    ['invalid quality', '"quality":"not json",'],
    ['missing quality', ''],
  ])('%s leaves the height unset', async (_name, quality) => {
    const fetcher = { text: async () => `video = {"uid":"u","md5":"m","id":"1","status":"s",${quality}"title":"t"};` } as unknown as Fetcher;

    const [urlResult] = await new StreamEmbed(fetcher).extract(ctx, new URL('https://watch.gxplayer.xyz/watch?v=NOQUALITY'), {});
    expect(urlResult?.meta?.height).toBeUndefined();
  });
});
