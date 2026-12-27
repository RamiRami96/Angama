import { BeforeApplicationShutdown, Injectable } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';

const DRAIN_MS = 8000;

@Injectable()
export class GracefulShutdown implements BeforeApplicationShutdown {
    shuttingDown = false;

    constructor(private readonly host: HttpAdapterHost) {}

    async beforeApplicationShutdown() {
        this.shuttingDown = true;

        // A load balancer that polls /ready needs time to notice before the port closes.
        const delay = Number(process.env.SHUTDOWN_DELAY_MS ?? 0);
        if (delay) await new Promise((resolve) => setTimeout(resolve, delay));

        const server = this.host.httpAdapter.getHttpServer();
        const closeIdle = setInterval(() => server.closeIdleConnections(), 100);

        await Promise.race([
            new Promise((resolve) => server.close(resolve)),
            new Promise((resolve) => setTimeout(resolve, DRAIN_MS)),
        ]);

        clearInterval(closeIdle);
    }
}
