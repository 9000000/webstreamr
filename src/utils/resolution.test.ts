import { findHeight } from './resolution';

describe('findHeight', () => {
  test('finds resolution', () => {
    expect(findHeight('Movie 2026 1080p WEB-DL')).toBe(1080);
  });

  test('treats 4K as 2160p', () => {
    expect(findHeight('Drishyam 3 (2026) TRUE WEB-DL - 4K SDR - HEVC')).toBe(2160);
  });

  test('returns undefined without resolution', () => {
    expect(findHeight('Movie 2026 HDRip x264')).toBeUndefined();
  });
});
