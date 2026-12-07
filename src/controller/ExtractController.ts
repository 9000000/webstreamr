import { Mutex } from 'async-mutex';
import { Request, Response, Router } from 'express';
import winston from 'winston';
import { ExtractorRegistry } from '../extractor';
import { contextFromRequestAndResponse, Fetcher, selectLazyUrlResult } from '../utils';

export class ExtractController {
  public readonly router: Router;

  private readonly logger: winston.Logger;
  private readonly extractorRegistry: ExtractorRegistry;

  private readonly locks = new Map<string, Mutex>();

  public constructor(logger: winston.Logger, _fetcher: Fetcher, extractorRegistry: ExtractorRegistry) {
    this.router = Router();

    this.logger = logger;
    this.extractorRegistry = extractorRegistry;

    this.router.get('/extract', this.extract.bind(this));
  }

  private async extract(req: Request, res: Response) {
    if (req.method !== 'GET') {
      res.status(405).send('Method Not Allowed');
      return;
    }

    let ctx;
    try {
      ctx = contextFromRequestAndResponse(req, res);
    } catch {
      res.status(400).send('Invalid config');
      return;
    }

    const index = parseInt(req.query['index'] as string);
    if (isNaN(index)) {
      res.status(400).send('Invalid index');
      return;
    }
    const label = typeof req.query['label'] === 'string' ? req.query['label'] : undefined;

    let url: URL;
    try {
      url = new URL(req.query['url'] as string);
    } catch {
      res.status(400).send('Invalid url');
      return;
    }

    this.logger.info(`Lazy extract index ${index} of URL ${url} for ip ${ctx.ip}`, ctx);

    let mutex = this.locks.get(url.href);
    if (!mutex) {
      mutex = new Mutex();
      this.locks.set(url.href, mutex);
    }

    await mutex.runExclusive(async () => {
      const urlResults = await this.extractorRegistry.handle(ctx, url);

      const urlResult = selectLazyUrlResult(urlResults, index, label);

      if (!urlResult) {
        // previously this redirected to "undefined", which surfaced as a confusing 404
        this.logger.warn(`Lazy extract of URL ${url} yielded no playable result for index ${index}`, ctx);
        res.status(404).send('Stream is no longer available');
        return;
      }

      res.redirect(urlResult.url.href);
    });

    if (!mutex.isLocked()) {
      this.locks.delete(url.href);
    }
  };
}
