import { createTestContext } from '../test';
import { Fetcher } from '../utils';
import { resolveRedirectUrl } from './hd-hub-helper';

const ctx = createTestContext();

describe('resolveRedirectUrl', () => {
  test('page without redirect data', async () => {
    const fetcher = { text: async () => '<html></html>' } as unknown as Fetcher;

    await expect(resolveRedirectUrl(ctx, fetcher, new URL('https://example.com/r'))).rejects.toThrow('Could not find redirect data');
  });

  test('undecodable redirect data', async () => {
    const fetcher = { text: async () => `s('o','${btoa(btoa('not json'))}')` } as unknown as Fetcher;

    await expect(resolveRedirectUrl(ctx, fetcher, new URL('https://example.com/r'))).rejects.toThrow('Could not decode redirect data');
  });
});
