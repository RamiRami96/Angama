import { existsSync } from 'node:fs';
import { register } from 'node:module';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { ExpressInstrumentation, ExpressLayerType } from '@opentelemetry/instrumentation-express';
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { PgInstrumentation } from '@opentelemetry/instrumentation-pg';
import * as Sentry from '@sentry/node';
import { hideBotToken } from './telegram/hide-token.js';

// This file runs before ConfigModule reads .env. Variables that are already set win.
if (existsSync('.env')) process.loadEnvFile();

if (process.env.OTEL_EXPORTER_OTLP_ENDPOINT || process.env.OTEL_TRACES_EXPORTER) {
    register('@opentelemetry/instrumentation/hook.mjs', import.meta.url);

    new NodeSDK({
        serviceName: process.env.OTEL_SERVICE_NAME ?? 'angama-server',
        instrumentations: [new HttpInstrumentation({ startOutgoingSpanHook: hideBotToken }), new ExpressInstrumentation({ ignoreLayersType: [ExpressLayerType.MIDDLEWARE] }), new PgInstrumentation()],
    }).start();
}

Sentry.init({ dsn: process.env.SENTRY_DSN, defaultIntegrations: false });
