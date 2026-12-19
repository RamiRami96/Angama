import { Injectable, MessageEvent } from '@nestjs/common';
import { filter, map, Observable, Subject } from 'rxjs';
import type { Application } from '../generated/prisma/client.js';

@Injectable()
export class RequestsStream {
    private readonly applications = new Subject<{ hostId: string; application: Application }>();

    emit(hostId: string, application: Application) {
        this.applications.next({ hostId, application });
    }

    forHost(hostId: string): Observable<MessageEvent> {
        return this.applications.pipe(
            filter((item) => item.hostId === hostId),
            map(({ application }) => ({ type: 'request', data: application })),
        );
    }
}
