import winston from 'winston';
import { createTestContext } from '../test';
import { FetcherMock } from '../utils';
import { ExtractorRegistry } from './ExtractorRegistry';
import { HubCloud } from './HubCloud';

const logger = winston.createLogger({ transports: [new winston.transports.Console({ level: 'nope' })] });
const extractorRegistry = new ExtractorRegistry(logger, [new HubCloud(new FetcherMock(`${__dirname}/__fixtures__/HubCloud`))]);

const ctx = createTestContext();

describe('HubCloud', () => {
  test('handle dexter original sin 2024 s01e01', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://hubcloud.one/drive/idt1evqfuviqiei'))).toMatchSnapshot();
  });

  test('handle crayon shin-chan 1993', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://hubcloud.one/drive/bffzqlpqfllfcld'))).toMatchSnapshot();
  });

  test('handle dark 2017 s03e08', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://hubcloud.one/drive/nknlofk8snfnknh'))).toMatchSnapshot();
  });

  test('handle drishyam 3 2026 video link', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://hubcloud.mov/video/xxsyh_emsyty_5u'))).toMatchSnapshot();
  });

  test('drops dead direct download links and never uses 10Gbps links', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://hubcloud.mov/drive/mqoipvlqbm9rfrm'))).toStrictEqual([]);
  });

  test('keeps direct download link if it serves the file', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://hubcloud.mov/drive/downloadalive1'))).toMatchSnapshot();
  });

  test('drops expired presigned FSL links', async () => {
    const urlResults = await extractorRegistry.handle(ctx, new URL('https://hubcloud.one/drive/presigned0001'));

    expect(urlResults.map(urlResult => urlResult.url.href)).toStrictEqual([
      'https://fsl.example.r2.dev/valid.mkv?X-Amz-Date=20990101T000000Z&X-Amz-Expires=3600',
      'https://fsl.example.r2.dev/unsigned.mkv',
    ]);
  });

  test('keeps PixelServer link if pixeldrain file still exists', async () => {
    const urlResults = await extractorRegistry.handle(ctx, new URL('https://hubcloud.one/drive/pixelalive0001'));

    expect(urlResults.map(urlResult => urlResult.url.href)).toContain('https://pixeldrain.dev/api/file/PdAlive1?download=');
  });

  test('returns error if pixeldrain check fails for other reasons than not found', async () => {
    const urlResults = await extractorRegistry.handle(ctx, new URL('https://hubcloud.one/drive/pixelerror0001'));

    expect(urlResults).toHaveLength(1);
    expect(urlResults[0]?.error).toBeDefined();
  });

  test('handle goat 2026', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://hubcloud.foo/drive/p94k4dccjwxjcx4'))).toMatchSnapshot();
  });

  test('marks links on throttled servers as slow', async () => {
    const urlResults = await extractorRegistry.handle(ctx, new URL('https://hubcloud.foo/drive/p94k4dccjwxjcx4'));

    expect(urlResults.map(urlResult => [urlResult.label, urlResult.meta?.slow])).toStrictEqual([
      ['HubCloud (FSL)', true],
      ['HubCloud (FSLv2)', undefined],
    ]);
  });
});
