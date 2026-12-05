import dns, { LookupAddress } from 'node:dns';
import { cachedLookup, clearDnsCache } from './dns';

const lookup = (hostname: string, options?: dns.LookupOptions | number): Promise<unknown[]> => new Promise((resolve) => {
  (cachedLookup as unknown as (h: string, o: unknown, cb: (...args: unknown[]) => void) => void)(hostname, options, (...args) => resolve(args));
});

const eaiAgain = () => Object.assign(new Error('getaddrinfo EAI_AGAIN'), { code: 'EAI_AGAIN' });

describe('cachedLookup', () => {
  let lookupSpy: jest.SpyInstance;

  beforeEach(() => {
    clearDnsCache();
    lookupSpy = jest.spyOn(dns.promises, 'lookup');
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  test('returns the first address by default and all addresses with all: true', async () => {
    const addresses: LookupAddress[] = [{ address: '1.2.3.4', family: 4 }, { address: '::1', family: 6 }];
    lookupSpy.mockResolvedValue(addresses);

    expect(await lookup('example.com', {})).toStrictEqual([null, '1.2.3.4', 4]);
    expect(await lookup('example.com', { all: true })).toStrictEqual([null, addresses]);
    expect(lookupSpy).toHaveBeenCalledTimes(1);
    expect(lookupSpy).toHaveBeenCalledWith('example.com', { all: true, family: 0 });
  });

  test('shares concurrent lookups and caches per family', async () => {
    lookupSpy.mockResolvedValue([{ address: '1.2.3.4', family: 4 }]);

    await Promise.all([lookup('example.com'), lookup('example.com'), lookup('example.com', 0)]);
    await lookup('example.com', 4);
    await lookup('example.com', { family: 'IPv4' });
    await lookup('example.com', { family: 'IPv6' });

    expect(lookupSpy).toHaveBeenCalledTimes(3);
    expect(lookupSpy).toHaveBeenNthCalledWith(2, 'example.com', { all: true, family: 4 });
    expect(lookupSpy).toHaveBeenNthCalledWith(3, 'example.com', { all: true, family: 6 });
  });

  test('looks up again after the cache expired', async () => {
    jest.useFakeTimers({ doNotFake: ['setTimeout', 'nextTick', 'setImmediate', 'queueMicrotask'] });
    lookupSpy.mockResolvedValue([{ address: '1.2.3.4', family: 4 }]);

    await lookup('example.com');
    jest.setSystemTime(Date.now() + 300001);
    await lookup('example.com');

    expect(lookupSpy).toHaveBeenCalledTimes(2);
  });

  test('retries temporary failures', async () => {
    lookupSpy.mockRejectedValueOnce(eaiAgain()).mockRejectedValueOnce(eaiAgain()).mockResolvedValue([{ address: '1.2.3.4', family: 4 }]);

    expect(await lookup('example.com')).toStrictEqual([null, '1.2.3.4', 4]);
    expect(lookupSpy).toHaveBeenCalledTimes(3);
  });

  test('gives up after too many temporary failures and does not cache errors', async () => {
    lookupSpy.mockRejectedValue(eaiAgain());

    const [error] = await lookup('example.com');
    expect((error as NodeJS.ErrnoException).code).toBe('EAI_AGAIN');
    expect(lookupSpy).toHaveBeenCalledTimes(3);

    lookupSpy.mockResolvedValue([{ address: '1.2.3.4', family: 4 }]);
    expect(await lookup('example.com')).toStrictEqual([null, '1.2.3.4', 4]);
  });

  test('does not retry permanent failures', async () => {
    lookupSpy.mockRejectedValue(Object.assign(new Error('getaddrinfo ENOTFOUND'), { code: 'ENOTFOUND' }));

    const [error] = await lookup('nope.example');
    expect((error as NodeJS.ErrnoException).code).toBe('ENOTFOUND');
    expect(lookupSpy).toHaveBeenCalledTimes(1);
  });

  test('keeps a newer cache entry when an older lookup fails', async () => {
    jest.useFakeTimers({ doNotFake: ['setTimeout', 'nextTick', 'setImmediate', 'queueMicrotask'] });
    let rejectFirst: (error: Error) => void = () => undefined;
    lookupSpy
      .mockImplementationOnce(() => new Promise((_resolve, reject) => rejectFirst = reject))
      .mockResolvedValue([{ address: '5.6.7.8', family: 4 }]);

    const first = lookup('example.com');
    jest.setSystemTime(Date.now() + 300001);
    expect(await lookup('example.com')).toStrictEqual([null, '5.6.7.8', 4]);

    rejectFirst(Object.assign(new Error('getaddrinfo ENOTFOUND'), { code: 'ENOTFOUND' }));
    await first;

    expect(await lookup('example.com')).toStrictEqual([null, '5.6.7.8', 4]);
    expect(lookupSpy).toHaveBeenCalledTimes(2);
  });
});
