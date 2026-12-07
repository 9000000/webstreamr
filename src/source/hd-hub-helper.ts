import rot13Cipher from 'rot13-cipher';
import { Context } from '../types';
import { Fetcher } from '../utils';

export const resolveRedirectUrl = async (ctx: Context, fetcher: Fetcher, redirectUrl: URL): Promise<URL> => {
  const redirectHtml = await fetcher.text(ctx, redirectUrl);
  const redirectDataMatch = redirectHtml.match(/'o','(.*?)'/);
  if (!redirectDataMatch) {
    throw new Error(`Could not find redirect data at ${redirectUrl.href}`);
  }

  let redirectData: { o: string };
  try {
    redirectData = JSON.parse(atob(rot13Cipher(atob(atob(redirectDataMatch[1] as string))))) as { o: string };
  } catch {
    throw new Error(`Could not decode redirect data at ${redirectUrl.href}`);
  }

  return new URL(atob(redirectData['o']));
};
