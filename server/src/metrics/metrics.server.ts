import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { createServer, type Server } from 'node:http';
import { register } from './metrics.js';

// The worker has no HTTP server, so this small one lets Prometheus read its metrics.
@Injectable()
export class MetricsServer implements OnModuleInit, OnApplicationShutdown {
    private readonly logger = new Logger(MetricsServer.name);
    server?: Server;

    onModuleInit() {
        if (!process.env.METRICS_PORT) return;

        this.server = createServer(async (req, res) => {
            if (req.url !== '/metrics') return res.writeHead(404).end();

            res.writeHead(200, { 'content-type': register.contentType }).end(await register.metrics());
        });

        // The worker goes on without metrics, and the WorkerDown alert tells about it.
        this.server.on('error', (error) => this.logger.error(`No metrics: ${error.message}`));
        this.server.listen(Number(process.env.METRICS_PORT));
    }

    onApplicationShutdown() {
        this.server?.close();
        this.server?.closeAllConnections();
    }
}
