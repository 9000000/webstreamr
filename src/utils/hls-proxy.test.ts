import { createHlsProxyUrl, listHlsMediaSegments, parseHlsProxyToken, rewriteHlsPlaylist, stripHlsSegmentDisguise } from './hls-proxy';

const hostUrl = new URL('https://addon.example');
const headers = { Referer: 'https://hoster.example/' };

const parseProxyUrl = (url: string) => {
  const [, , token, signature, file] = new URL(url).pathname.split('/');

  return { target: parseHlsProxyToken(token as string, signature as string), file };
};

describe('createHlsProxyUrl / parseHlsProxyToken', () => {
  test('round trips url and headers', () => {
    const proxyUrl = createHlsProxyUrl(hostUrl, 'playlist', new URL('https://cdn.example/master.m3u8?token=1'), headers);

    expect(proxyUrl.origin).toBe('https://addon.example');
    expect(proxyUrl.pathname).toMatch(/^\/hls\/[\w-]+\/[\w-]{32}\/playlist\.m3u8$/);

    const { target } = parseProxyUrl(proxyUrl.href);
    expect(target?.url.href).toBe('https://cdn.example/master.m3u8?token=1');
    expect(target?.headers).toStrictEqual(headers);
  });

  test('uses the relay address from HLS_PROXY_URL if configured', () => {
    process.env['HLS_PROXY_URL'] = 'https://relay.example';
    try {
      expect(createHlsProxyUrl(hostUrl, 'playlist', new URL('https://cdn.example/master.m3u8'), headers).origin).toBe('https://relay.example');
    } finally {
      delete process.env['HLS_PROXY_URL'];
    }
  });

  test('uses segment path for segments', () => {
    expect(createHlsProxyUrl(hostUrl, 'segment', new URL('https://cdn.example/seg1'), {}).pathname).toMatch(/\/segment\.ts$/);
  });

  test('rejects tampered tokens and signatures', () => {
    const proxyUrl = createHlsProxyUrl(hostUrl, 'playlist', new URL('https://cdn.example/master.m3u8'), headers);
    const [, , token, signature] = proxyUrl.pathname.split('/') as string[];
    const otherToken = Buffer.from(JSON.stringify({ u: 'http://169.254.169.254/', h: {} })).toString('base64url');

    expect(parseHlsProxyToken(otherToken, signature as string)).toBeUndefined();
    expect(parseHlsProxyToken(token as string, 'short')).toBeUndefined();
    expect(parseHlsProxyToken(token as string, `${(signature as string).substring(1)}x`)).toBeUndefined();
  });
});

describe('rewriteHlsPlaylist', () => {
  test('rewrites master playlist variants and renditions as playlists', () => {
    const master = [
      '#EXTM3U',
      '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="en",URI="audio/en.m3u8"',
      '#EXT-X-I-FRAME-STREAM-INF:BANDWIDTH=1000,URI="iframes.m3u8"',
      '#EXT-X-STREAM-INF:BANDWIDTH=5000000,RESOLUTION=1920x1080',
      'https://cdn2.example/1080/index.m3u8',
      '',
      '#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360',
      '360/index.m3u8',
    ].join('\r\n');

    const lines = rewriteHlsPlaylist(master, new URL('https://cdn.example/movie/master.m3u8'), hostUrl, headers).split('\n');

    expect(lines[0]).toBe('#EXTM3U');
    expect(parseProxyUrl((lines[1]?.match(/URI="([^"]+)"/) as string[])[1] as string)).toMatchObject({ file: 'playlist.m3u8', target: { url: new URL('https://cdn.example/movie/audio/en.m3u8'), headers } });
    expect(parseProxyUrl((lines[2]?.match(/URI="([^"]+)"/) as string[])[1] as string)).toMatchObject({ file: 'playlist.m3u8', target: { url: new URL('https://cdn.example/movie/iframes.m3u8') } });
    expect(lines[3]).toBe('#EXT-X-STREAM-INF:BANDWIDTH=5000000,RESOLUTION=1920x1080');
    expect(parseProxyUrl(lines[4] as string)).toMatchObject({ file: 'playlist.m3u8', target: { url: new URL('https://cdn2.example/1080/index.m3u8') } });
    expect(lines[5]).toBe('');
    expect(parseProxyUrl(lines[7] as string)).toMatchObject({ file: 'playlist.m3u8', target: { url: new URL('https://cdn.example/movie/360/index.m3u8') } });
  });

  test('rewrites media playlist segments, keys and init sections as segments', () => {
    const media = [
      '#EXTM3U',
      '#EXT-X-KEY:METHOD=AES-128,URI="key.bin",IV=0x1',
      '#EXT-X-MAP:URI="init.mp4"',
      '#EXTINF:10.0,',
      'seg/abc',
      '#EXT-X-ENDLIST',
    ].join('\n');

    const lines = rewriteHlsPlaylist(media, new URL('https://cdn.example/hls/index.m3u8'), hostUrl, headers).split('\n');

    expect(parseProxyUrl((lines[1]?.match(/URI="([^"]+)"/) as string[])[1] as string)).toMatchObject({ file: 'segment.ts', target: { url: new URL('https://cdn.example/hls/key.bin') } });
    expect(lines[1]).toContain(',IV=0x1');
    expect(parseProxyUrl((lines[2]?.match(/URI="([^"]+)"/) as string[])[1] as string)).toMatchObject({ file: 'segment.ts', target: { url: new URL('https://cdn.example/hls/init.mp4') } });
    expect(lines[3]).toBe('#EXTINF:10.0,');
    expect(parseProxyUrl(lines[4] as string)).toMatchObject({ file: 'segment.ts', target: { url: new URL('https://cdn.example/hls/seg/abc') } });
    expect(lines[5]).toBe('#EXT-X-ENDLIST');
  });
});

describe('listHlsMediaSegments', () => {
  test('lists media segments in order', () => {
    const media = ['#EXTM3U', '#EXT-X-KEY:METHOD=AES-128,URI="key.bin"', '#EXTINF:10.0,', 'seg/1.ts', '', '#EXTINF:10.0,', ' https://cdn2.example/2.ts ', '#EXT-X-ENDLIST'].join('\r\n');

    expect(listHlsMediaSegments(media, new URL('https://cdn.example/hls/index.m3u8'))).toStrictEqual([new URL('https://cdn.example/hls/seg/1.ts'), new URL('https://cdn2.example/2.ts')]);
  });

  test('lists nothing for master playlists', () => {
    expect(listHlsMediaSegments('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\n1080/index.m3u8', new URL('https://cdn.example/master.m3u8'))).toStrictEqual([]);
  });
});

describe('stripHlsSegmentDisguise', () => {
  const pngHeader = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');
  const tsPackets = (count: number) => Buffer.concat(Array.from({ length: count }, (_, i) => Buffer.concat([Buffer.from([0x47, i]), Buffer.alloc(186, i)])));

  test('removes PNG header and trailing partial packet', () => {
    const ts = tsPackets(8);
    const disguised = Buffer.concat([pngHeader, Buffer.alloc(35 - (pngHeader.length - 29)), ts, Buffer.from('0000000049454e44ae426082', 'hex')]);

    expect(stripHlsSegmentDisguise(disguised).equals(ts)).toBe(true);
  });

  test('keeps plain transport streams untouched', () => {
    const ts = tsPackets(6);

    expect(stripHlsSegmentDisguise(ts)).toBe(ts);
    expect(stripHlsSegmentDisguise(Buffer.from([0x89]))).toHaveLength(1);
  });

  test('keeps real images untouched', () => {
    const image = Buffer.concat([pngHeader, Buffer.alloc(2000, 1)]);

    expect(stripHlsSegmentDisguise(image)).toBe(image);
  });
});
