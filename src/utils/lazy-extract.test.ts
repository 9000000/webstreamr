import { Format, UrlResult } from '../types';
import { selectLazyUrlResult } from './lazy-extract';

const result = (label: string, href: string, extra: Partial<UrlResult> = {}): UrlResult => ({
  url: new URL(href),
  format: Format.unknown,
  label,
  ttl: 0,
  ...extra,
});

const fsl = result('HubCloud (FSL)', 'https://example.com/fsl');
const fslv2 = result('HubCloud (FSLv2)', 'https://example.com/fslv2');
const pixel = result('HubCloud (PixelServer)', 'https://example.com/pixel');

describe('selectLazyUrlResult', () => {
  test('returns result at index when label matches', () => {
    expect(selectLazyUrlResult([fsl, fslv2, pixel], 1, 'HubCloud (FSLv2)')).toBe(fslv2);
  });

  test('returns result at index when no label is given', () => {
    expect(selectLazyUrlResult([fsl, fslv2, pixel], 2)).toBe(pixel);
  });

  test('finds result by label when index shifted', () => {
    expect(selectLazyUrlResult([fslv2, pixel], 2, 'HubCloud (PixelServer)')).toBe(pixel);
    expect(selectLazyUrlResult([fslv2, pixel], 0, 'HubCloud (PixelServer)')).toBe(pixel);
  });

  test('falls back to first playable result when label vanished', () => {
    expect(selectLazyUrlResult([fsl, fslv2], 2, 'HubCloud (PixelServer)')).toBe(fsl);
  });

  test('skips error and external results', () => {
    const error = result('HubCloud', 'https://hubcloud.example/drive/x', { error: new Error('nope'), isExternal: true });
    const external = result('HubCloud (FSL)', 'https://hubcloud.example/drive/y', { isExternal: true });

    expect(selectLazyUrlResult([error, fslv2], 0, 'HubCloud')).toBe(fslv2);
    expect(selectLazyUrlResult([external, fslv2], 0, 'HubCloud (FSL)')).toBe(fslv2);
  });

  test('returns undefined when nothing playable is left', () => {
    const error = result('HubCloud', 'https://hubcloud.example/drive/x', { error: new Error('nope'), isExternal: true });

    expect(selectLazyUrlResult([], 0, 'HubCloud (FSL)')).toBeUndefined();
    expect(selectLazyUrlResult([error], 0)).toBeUndefined();
  });
});
