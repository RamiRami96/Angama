import { Injectable, Logger } from '@nestjs/common';
import { OutboxService } from '../outbox/outbox.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

export const PUSH_QUEUE = 'push';

export type Push = { userId: string; title: string; body: string };

@Injectable()
export class PushService {
    private readonly logger = new Logger(PushService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly outbox: OutboxService,
    ) {}

    async register(userId: string, token: string) {
        await this.prisma.$executeRaw`
            INSERT INTO "PushToken" (token, "userId") VALUES (${token}, ${userId})
            ON CONFLICT (token) DO UPDATE SET "userId" = EXCLUDED."userId"
        `
    }

    async forget(userId: string, token: string) {
        await this.prisma.$executeRaw`DELETE FROM "PushToken" WHERE token = ${token} AND "userId" = ${userId}`
    }

    async send(userId: string, title: string, body: string) {
        const push = { userId, title, body };

        if (process.env.RABBITMQ_URL) {
            await this.outbox.add(PUSH_QUEUE, push);
            return;
        }

        this.deliver(push).catch((error: Error) => this.logger.error(`Could not send the push to ${userId}: ${error.message || error}`));
    }

    async deliver({ userId, title, body }: Push) {
        const rows = await this.prisma.$queryRaw<{ token: string }[]>`SELECT token FROM "PushToken" WHERE "userId" = ${userId}`;

        if (!rows.length) return;

        const res = await fetch(process.env.EXPO_PUSH_URL ?? 'https://exp.host/--/api/v2/push/send', {
            method: 'POST',
            headers: {
                'content-type': 'application/json',
                ...(process.env.EXPO_ACCESS_TOKEN && { authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` }),
            },
            body: JSON.stringify(rows.map(({ token }) => ({ to: token, title, body, sound: 'default' }))),
        });

        if (!res.ok) throw new Error(`Expo answered ${res.status}`);

        const { data } = (await res.json()) as { data: { details?: { error?: string } }[] };
        const dead = rows.filter((_, index) => data[index]?.details?.error === 'DeviceNotRegistered').map(({ token }) => token);

        if (dead.length) await this.prisma.$executeRaw`DELETE FROM "PushToken" WHERE token = ANY(${dead})`;
    }
}
