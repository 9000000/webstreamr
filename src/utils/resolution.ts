export const RESOLUTIONS = [
  '2160p',
  '1440p',
  '1080p',
  '720p',
  '576p',
  '480p',
  '360p',
  '240p',
  '144p',
  'Unknown',
] as const;

export const getClosestResolution = (height: number | undefined) => {
  if (!height) {
    return 'Unknown';
  }

  return `${RESOLUTIONS.map(r => Number(r.replace('p', '')))
    .filter(n => !isNaN(n))
    .reduce((prev, curr) => {
      return Math.abs(curr - height) < Math.abs(prev - height) ? curr : prev;
    })}p`;
};

export const findHeight = (value: string): number | undefined => {
  // releases often name UHD only as "4K", e.g. "TRUE WEB-DL - 4K SDR - HEVC"
  const normalizedValue = value.toLowerCase().replace(/\b4k\b/, '2160p');

  /* istanbul ignore next */
  const height = parseInt(RESOLUTIONS.find(res => normalizedValue.includes(res))?.replace('p', '') ?? '', 10);

  /* istanbul ignore next */
  return isNaN(height) ? undefined : height;
};
