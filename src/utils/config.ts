import { Extractor } from '../extractor';
import { Config } from '../types';

export const getDefaultConfig = (): Config => {
  return { multi: 'on', en: 'on' };
};

/**
 * Parses the config path parameter. Returns the default config when it is missing
 * and undefined when it is not a JSON object, so callers can answer with a 400.
 */
export const parseConfigParam = (raw: string | undefined): Config | undefined => {
  if (!raw) {
    return getDefaultConfig();
  }

  try {
    const config: unknown = JSON.parse(raw);

    return config !== null && typeof config === 'object' && !Array.isArray(config) ? config as Config : undefined;
  } catch {
    return undefined;
  }
};

export const showErrors = (config: Config): boolean => 'showErrors' in config;

export const showExternalUrls = (config: Config): boolean => 'includeExternalUrls' in config;

export const hasMultiEnabled = (config: Config): boolean => 'multi' in config;

export const disableExtractorConfigKey = (extractor: Extractor): string => `disableExtractor_${extractor.id}`;

export const isExtractorDisabled = (config: Config, extractor: Extractor): boolean => disableExtractorConfigKey(extractor) in config;

export const excludeResolutionConfigKey = (resolution: string): string => `excludeResolution_${resolution}`;

export const isResolutionExcluded = (config: Config, resolution: string): boolean => excludeResolutionConfigKey(resolution) in config;
