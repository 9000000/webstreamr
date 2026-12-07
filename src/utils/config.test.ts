import { getDefaultConfig, parseConfigParam } from './config';

describe('getDefaultConfig', () => {
  test('has English enabled', () => {
    expect(getDefaultConfig().en).toBe('on');
  });
});

describe('parseConfigParam', () => {
  test('falls back to the default config', () => {
    expect(parseConfigParam(undefined)).toStrictEqual(getDefaultConfig());
  });

  test('parses a config object', () => {
    expect(parseConfigParam('{"de":"on"}')).toStrictEqual({ de: 'on' });
  });

  test.each(['not json', '1', 'null', '["de"]'])('rejects %s', (raw) => {
    expect(parseConfigParam(raw)).toBeUndefined();
  });
});
