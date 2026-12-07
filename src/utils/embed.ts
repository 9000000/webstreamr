import { unpack } from 'unpacker';

export const unpackEval = (html: string): string => {
  const evalMatch = html.match(/eval\(function\(p,a,c,k,e,d\).*\)\)/);
  if (!evalMatch) {
    throw new Error(`No p.a.c.k.e.d string found`);
  }

  return unpack(evalMatch[0]);
};

export const extractUrlFromPacked = (html: string, linkRegExps: RegExp[]): URL => {
  const unpacked = unpackEval(html);

  for (const linkRegexp of linkRegExps) {
    const linkMatch = unpacked.match(linkRegexp);
    if (linkMatch && linkMatch[1]) {
      return new URL(`https://${linkMatch[1].replace(/^(https:)?\/\//, '')}`);
    }
  }

  throw new Error(`Could not find a stream link in embed`);
};

/**
 * Finds `<prefix>JSON.parse('...')` in a page, e.g. Laravel data embedded via `@js()` into Alpine components, and returns the parsed data.
 * The argument is a single-quoted JavaScript string literal which has to be unescaped before it is valid JSON.
 */
export const parseJsonParseLiteral = (html: string, prefix: string): unknown => {
  const start = html.indexOf(`${prefix}JSON.parse('`);
  if (start === -1) {
    return undefined;
  }

  const literalMatch = html.slice(start + prefix.length + 12).match(/^(?:[^'\\]|\\.)*/) as RegExpMatchArray;

  const json = literalMatch[0].replace(
    /\\(u[0-9a-fA-F]{4}|.)/g,
    (_match, escaped: string) => escaped.length === 5 ? String.fromCharCode(parseInt(escaped.slice(1), 16)) : escaped,
  );

  return JSON.parse(json);
};
