import { UrlResult } from '../types';

/**
 * Picks the result a lazy extract URL refers to after re-extracting.
 *
 * The hoster may return a different set of links than when the lazy URL was generated
 * (e.g. a mirror vanished), so the stored index alone can point to nothing or to another link.
 * Prefer the stored index if its label still matches, then any result with the same label,
 * then any playable result of the same hoster page.
 */
export const selectLazyUrlResult = (urlResults: UrlResult[], index: number, label?: string): UrlResult | undefined => {
  const playable = urlResults.filter(urlResult => !urlResult.error && !urlResult.isExternal);

  const atIndex = urlResults[index];
  if (atIndex && playable.includes(atIndex) && (!label || atIndex.label === label)) {
    return atIndex;
  }

  return playable.find(urlResult => urlResult.label === label) ?? playable[0];
};
