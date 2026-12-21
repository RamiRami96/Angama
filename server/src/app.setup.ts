import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { DOCS_PATH, setupSwagger } from './swagger.js';

const securityHeaders = {
  crossOriginResourcePolicy: { policy: 'cross-origin' as const },
};

const apiHeaders = helmet(securityHeaders);

const docsHeaders = helmet({ ...securityHeaders, contentSecurityPolicy: false });

export function setupApp(app: INestApplication) {
  app.use((req: Request, res: Response, next: NextFunction) =>
    (req.path === `/${DOCS_PATH}` || req.path.startsWith(`/${DOCS_PATH}/`) ? docsHeaders : apiHeaders)(req, res, next),
  );

  const origins = process.env.CORS_ORIGINS?.split(',').map((origin) => origin.trim()).filter(Boolean);

  if (origins?.length) app.enableCors({ origin: origins });

  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));

  setupSwagger(app);
}
