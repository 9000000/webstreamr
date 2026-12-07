import { AxiosError, AxiosInstance, AxiosRequestConfig, CanceledError } from 'axios';
import winston from 'winston';
import { BlockedError } from '../error';
import { createTestContext } from '../test';
import { Fetcher } from './Fetcher';

const ctx = createTestContext();
const logger = winston.createLogger({ transports: [new winston.transports.Console({ level: 'nope' })] });

const challenge = () => ({ status: 403, statusText: 'Forbidden', headers: { 'cf-mitigated': 'challenge' }, data: 'Just a moment...' });

const solved = (response: string) => ({
  status: 200,
  statusText: 'OK',
  headers: {},
  data: JSON.stringify({
    status: 'ok',
    message: '',
    solution: { url: '', status: 200, cookies: [], userAgent: 'FlareSolverr UA', headers: {}, response },
  }),
});

describe('Fetcher FlareSolverr', () => {
  let flareSolverrBodies: Record<string, unknown>[];
  let fetcher: Fetcher;

  beforeEach(() => {
    process.env['FLARESOLVERR_ENDPOINT'] = 'http://flaresolverr:8191';
    flareSolverrBodies = [];

    const request = jest.fn(async (config: AxiosRequestConfig) => {
      if ((config.url as string).startsWith('http://flaresolverr:8191')) {
        const body = config.data as Record<string, unknown>;
        flareSolverrBodies.push(body);
        return solved(`${body['cmd']} ${body['postData'] ?? ''}`.trim());
      }

      return challenge();
    });

    fetcher = new Fetcher({ request } as unknown as AxiosInstance, logger);
  });

  afterEach(() => {
    delete process.env['FLARESOLVERR_ENDPOINT'];
  });

  test('solves GET challenges with request.get', async () => {
    const html = await fetcher.text(ctx, new URL('https://cf.example/page'));

    expect(html).toBe('request.get');
    expect(flareSolverrBodies[0]).toMatchObject({ cmd: 'request.get', url: 'https://cf.example/page' });
  });

  test('replays POST challenges with request.post and the original body', async () => {
    const html = await fetcher.textPost(ctx, new URL('https://cf.example/search'), 'story=foo');

    expect(html).toBe('request.post story=foo');
    expect(flareSolverrBodies[0]).toMatchObject({ cmd: 'request.post', url: 'https://cf.example/search', postData: 'story=foo' });
  });

  test('does not share cached solutions between GET and POSTs with different bodies', async () => {
    const url = new URL('https://cf.example/search');

    expect(await fetcher.text(ctx, url)).toBe('request.get');
    expect(await fetcher.textPost(ctx, url, 'story=foo')).toBe('request.post story=foo');
    expect(await fetcher.textPost(ctx, url, 'story=bar')).toBe('request.post story=bar');
    expect(await fetcher.textPost(ctx, url, 'story=foo')).toBe('request.post story=foo');

    expect(flareSolverrBodies).toHaveLength(3);
  });

  test('throws BlockedError for POSTs with non-string bodies instead of returning a GET response', async () => {
    await expect(fetcher.fetch(ctx, new URL('https://cf.example/api'), { method: 'POST', data: { a: 1 } })).rejects.toBeInstanceOf(BlockedError);

    expect(flareSolverrBodies).toHaveLength(0);
  });
});

describe('Fetcher isSlowDownload', () => {
  const url = new URL('https://bucket.example/file.mkv');

  test('requests the first megabyte and reports a fast download', async () => {
    const request = jest.fn(async () => ({ status: 206, statusText: 'Partial Content', headers: {}, data: Buffer.alloc(16) }));
    const fetcher = new Fetcher({ request } as unknown as AxiosInstance, logger);

    expect(await fetcher.isSlowDownload(ctx, url, { headers: { Referer: 'https://hubcloud.example/' } })).toBe(false);
    expect(request).toHaveBeenCalledWith(expect.objectContaining({
      headers: expect.objectContaining({ Range: 'bytes=0-1048575', Referer: 'https://hubcloud.example/' }),
      maxContentLength: 2097152,
      responseType: 'arraybuffer',
      signal: expect.any(AbortSignal),
    }));
  });

  test('reports a slow download when the probe is cut off', async () => {
    const request = jest.fn(async () => {
      throw new CanceledError();
    });
    const fetcher = new Fetcher({ request } as unknown as AxiosInstance, logger);

    expect(await fetcher.isSlowDownload(ctx, url)).toBe(true);
  });

  test('reports a slow download on timeouts', async () => {
    const request = jest.fn(async () => {
      throw new AxiosError('timeout', 'ECONNABORTED');
    });
    const fetcher = new Fetcher({ request } as unknown as AxiosInstance, logger);

    expect(await fetcher.isSlowDownload(ctx, url)).toBe(true);
  });

  test('leaves other errors to playback', async () => {
    const request = jest.fn(async () => ({ status: 403, statusText: 'Forbidden', headers: {}, data: '' }));
    const fetcher = new Fetcher({ request } as unknown as AxiosInstance, logger);

    expect(await fetcher.isSlowDownload(ctx, url)).toBe(false);
  });
});
