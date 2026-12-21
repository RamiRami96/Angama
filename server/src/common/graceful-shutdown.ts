import { BeforeApplicationShutdown, Injectable } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';

const DRAIN_MS = 8000;

@Injectable()
export class GracefulShutdown implements BeforeApplicationShutdown {
    constructor(private readonly host: HttpAdapterHost) {}

    async beforeApplicationShutdown() {
        const server = this.host.httpAdapter.getHttpServer();
        const closeIdle = setInterval(() => server.closeIdleConnections(), 100);

        await Promise.race([
            new Promise((resolve) => server.close(resolve)),
            new Promise((resolve) => setTimeout(resolve, DRAIN_MS)),
        ]);

        clearInterval(closeIdle);
    }
}
