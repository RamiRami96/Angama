import { HttpStatus, Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { NextFunction, Response } from 'express';
import { httpDuration } from '../metrics/metrics.js';
import type { AppRequest } from './request.model.js';

const SAFE_REQUEST_ID = /^[\w-]{1,64}$/;

@Injectable()
export class RequestLoggerMiddleware implements NestMiddleware {
    private readonly logger = new Logger('HTTP');

    use(req: AppRequest, res: Response, next: NextFunction) {
        const incoming = req.header('x-request-id');
        const requestId = incoming && SAFE_REQUEST_ID.test(incoming) ? incoming : randomUUID();

        req.id = requestId;
        res.setHeader('x-request-id', requestId);

        const startedAt = process.hrtime.bigint();

        res.on('finish', () => {
            const ns = Number(process.hrtime.bigint() - startedAt);
            const ms = Math.round(ns / 1e6);

            httpDuration.observe({ method: req.method, route: req.route?.path ?? 'unmatched', status: res.statusCode }, ns / 1e9);

            const path = req.originalUrl.split('?')[0];
            const line = `${req.method} ${path} ${res.statusCode} ${ms}ms requestId=${requestId} userId=${req.userId ?? '-'}`;

            if (res.statusCode >= HttpStatus.INTERNAL_SERVER_ERROR) {
                this.logger.error(line);
            } else if (res.statusCode >= HttpStatus.BAD_REQUEST) {
                this.logger.warn(line);
            } else {
                this.logger.log(line);
            }
        });

        next();
    }
}
