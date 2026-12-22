import { Injectable, MessageEvent, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { filter, map, Observable, Subject } from 'rxjs';
import { CacheService } from '../cache/cache.service.js';
import type { Application } from '../generated/prisma/client.js';

const CHANNEL = 'requests';

type Item = { hostId: string; application: Application };

@Injectable()
export class RequestsStream implements OnModuleInit, OnModuleDestroy {
    private readonly applications = new Subject<Item>();

    constructor(private readonly cache: CacheService) {}

    onModuleInit() {
        this.cache.subscribe(CHANNEL, (message) => this.applications.next(JSON.parse(message))).catch(() => undefined);
    }

    emit(hostId: string, application: Application) {
        const item = { hostId, application };

        this.cache.publish(CHANNEL, JSON.stringify(item)).catch(() => this.applications.next(item));
    }

    onModuleDestroy() {
        this.applications.complete();
    }

    forHost(hostId: string): Observable<MessageEvent> {
        return this.applications.pipe(
            filter((item) => item.hostId === hostId),
            map(({ application }) => ({ type: 'request', data: application })),
        );
    }
}
