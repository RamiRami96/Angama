import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import * as Sentry from '@sentry/node';
import { randomUUID } from 'crypto';
import type { Response } from 'express';
import { constraintError } from '../prisma/constraint.js';
import { isUnavailable } from '../prisma/unavailable.js';
import type { AppRequest } from './request.model.js';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
    private readonly logger = new Logger('Exceptions');

    catch(error: unknown, host: ArgumentsHost) {
        const exception = constraintError(error) ?? error;
        const http = host.switchToHttp();
        const res = http.getResponse<Response>();
        const req = http.getRequest<AppRequest>();

        const requestId = req.id ?? randomUUID();
        if (!req.id) res.setHeader('x-request-id', requestId);

        if (exception instanceof HttpException) {
            const status = exception.getStatus();
            const body = exception.getResponse();

            res.status(status).json({
                ...(typeof body === 'string' ? { statusCode: status, message: body } : body),
                requestId,
            });
            return;
        }

        const status = (exception as { status?: unknown } | null)?.status;

        if (typeof status === 'number' && status >= HttpStatus.BAD_REQUEST && status < HttpStatus.INTERNAL_SERVER_ERROR) {
            res.status(status).json({
                statusCode: status,
                message: exception instanceof Error ? exception.message : 'Bad request',
                requestId,
            });
            return;
        }

        const path = (req.originalUrl ?? '').split('?')[0];
        const message = exception instanceof Error ? exception.message : String(exception);

        Sentry.captureException(exception, { tags: { requestId } });

        this.logger.error(
            `${req.method} ${path} requestId=${requestId} ${message}`,
            exception instanceof Error ? exception.stack : undefined,
        );

        if (isUnavailable(exception)) {
            res.setHeader('Retry-After', '1');
            res.status(HttpStatus.SERVICE_UNAVAILABLE).json({ statusCode: HttpStatus.SERVICE_UNAVAILABLE, message: 'The server is busy, try again', requestId });
            return;
        }

        res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ statusCode: HttpStatus.INTERNAL_SERVER_ERROR, message: 'Internal server error', requestId });
    }
}
