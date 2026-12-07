import { Request, Response } from 'express';
import { Context } from '../types';
import { parseConfigParam } from './config';

export class InvalidConfigError extends Error {
  public constructor() {
    super('Invalid config: malformed JSON');
  }
}

export const contextFromRequestAndResponse = (req: Request, res: Response): Context => {
  const config = parseConfigParam(req.params['config'] as string | undefined);
  if (!config) {
    throw new InvalidConfigError();
  }

  return {
    hostUrl: new URL(`${req.protocol}://${req.host}`),
    id: res.getHeader('X-Request-ID') as string,
    ...(req.ip && { ip: req.ip }),
    config,
  };
};
