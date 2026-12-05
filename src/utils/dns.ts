import dns, { LookupAddress, LookupOptions } from 'node:dns';
import { LookupFunction } from 'node:net';

const CACHE_TTL = 300000; // 5m
const MAX_ATTEMPTS = 3;
const RETRY_DELAY = 100;

interface CacheEntry {
  expires: number;
  addresses: Promise<LookupAddress[]>;
}

const cache = new Map<string, CacheEntry>();

const normalizeFamily = (family: LookupOptions['family']): number => {
  if (family === 'IPv4') {
    return 4;
  }
  if (family === 'IPv6') {
    return 6;
  }

  return family ?? 0;
};

// Some resolvers (e.g. small home routers) drop lookups when many arrive at once, they answer again shortly after
const resolve = async (hostname: string, family: number): Promise<LookupAddress[]> => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await dns.promises.lookup(hostname, { all: true, family });
    } catch (error) {
      if (attempt >= MAX_ATTEMPTS || (error as NodeJS.ErrnoException).code !== 'EAI_AGAIN') {
        throw error;
      }

      await new Promise(resolve => setTimeout(resolve, RETRY_DELAY * attempt));
    }
  }
};

/**
 * Drop-in replacement for dns.lookup which caches results and shares concurrent lookups of the same host.
 * Node.js itself does not cache DNS results, so every outgoing request would cause a fresh lookup.
 */
export const cachedLookup = ((hostname: string, options: LookupOptions | number | undefined, callback: (...args: unknown[]) => void): void => {
  const lookupOptions: LookupOptions = typeof options === 'number' ? { family: options } : options ?? {};
  const family = normalizeFamily(lookupOptions.family);
  const key = `${family}:${hostname}`;

  let entry = cache.get(key);
  if (!entry || entry.expires < Date.now()) {
    const newEntry: CacheEntry = { expires: Date.now() + CACHE_TTL, addresses: resolve(hostname, family) };
    newEntry.addresses.catch(() => {
      // never cache failures
      if (cache.get(key) === newEntry) {
        cache.delete(key);
      }
    });

    cache.set(key, newEntry);
    entry = newEntry;
  }

  entry.addresses.then(
    (addresses) => {
      if (lookupOptions.all) {
        callback(null, addresses);
      } else {
        const address = addresses[0] as LookupAddress;
        callback(null, address.address, address.family);
      }
    },
    (error: unknown) => callback(error),
  );
}) as LookupFunction;

export const clearDnsCache = (): void => {
  cache.clear();
};
