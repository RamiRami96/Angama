import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import * as Sentry from '@sentry/node';
import { ChannelModel, ConfirmChannel, connect, ConsumeMessage } from 'amqplib';

const MAX_ATTEMPTS = 3;
const RECONNECT_MS = 3000;
const PREFETCH = 10; // jobs one worker takes from a queue at a time, the rest wait for other workers

type Handler = (message: any) => Promise<void>;

@Injectable()
export class QueueService implements OnApplicationShutdown {
    private readonly logger = new Logger(QueueService.name);
    private readonly consumers = new Map<string, Handler>();
    private connection?: ChannelModel;
    private channel?: Promise<ConfirmChannel>;
    private reconnectTimer?: NodeJS.Timeout;
    private closing = false;

    get enabled() {
        return Boolean(process.env.RABBITMQ_URL);
    }

    async publish(queue: string, message: object) {
        const channel = await this.getChannel();

        channel.sendToQueue(queue, Buffer.from(JSON.stringify(message)), { persistent: true });
        await channel.waitForConfirms();
    }

    async consume(queue: string, handler: Handler) {
        this.consumers.set(queue, handler);

        await this.startConsumer(queue, handler);
    }

    async replayDead(queue: string) {
        const channel = await this.getChannel();
        let count = 0;

        await channel.assertQueue(`${queue}.dead`, { durable: true });

        for (let message = await channel.get(`${queue}.dead`); message; message = await channel.get(`${queue}.dead`)) {
            channel.sendToQueue(queue, message.content, { persistent: true });
            await channel.waitForConfirms();
            channel.ack(message);
            count++;
        }

        return count;
    }

    async onApplicationShutdown() {
        this.closing = true;
        clearTimeout(this.reconnectTimer);

        await this.connection?.close().catch(() => undefined);
    }

    private async startConsumer(queue: string, handler: Handler) {
        const channel = await this.getChannel();

        await this.createQueues(channel, queue);
        await channel.prefetch(PREFETCH);
        await channel.consume(queue, async (message) => {
            if (!message) return;

            try {
                await this.process(channel, queue, handler, message);
            } catch (error) {
                // The connection dropped during the job, so nothing can be sent on this channel. RabbitMQ delivers the message again.
                this.logger.warn(`Could not answer RabbitMQ about a job from "${queue}": ${(error as Error).message}`);
            }
        });
    }

    private async createQueues(channel: ConfirmChannel, queue: string) {
        const retryDelay = Number(process.env.QUEUE_RETRY_DELAY_MS ?? 10_000);

        await channel.assertQueue(`${queue}.dead`, { durable: true });
        for (let attempt = 1; attempt < MAX_ATTEMPTS; attempt++) {
            await channel.assertQueue(`${queue}.retry.${attempt}`, { durable: true, messageTtl: retryDelay * 3 ** (attempt - 1), deadLetterExchange: '', deadLetterRoutingKey: queue });
        }
        await channel.assertQueue(queue, { durable: true, deadLetterExchange: '', deadLetterRoutingKey: `${queue}.dead` });
    }

    private async process(channel: ConfirmChannel, queue: string, handler: Handler, message: ConsumeMessage) {
        try {
            await handler(JSON.parse(message.content.toString()));
        } catch (error) {
            const attempt = Number(message.properties.headers?.['x-attempt'] ?? 1);

            this.logger.error(`A job from "${queue}" failed (attempt ${attempt} of ${MAX_ATTEMPTS}): ${(error as Error).message}`);

            // Only the last time: most jobs work at the next attempt. Without the job itself, it can hold names.
            if (attempt >= MAX_ATTEMPTS) Sentry.captureException(error, { tags: { queue } });

            channel.sendToQueue(attempt >= MAX_ATTEMPTS ? `${queue}.dead` : `${queue}.retry.${attempt}`, message.content, {
                persistent: true,
                headers: { 'x-attempt': attempt + 1 },
            });
        }

        channel.ack(message);
    }

    private getChannel() {
        return this.channel ??= this.open();
    }

    private async open() {
        let connection: ChannelModel | undefined;

        try {
            const opened = connection = await connect(process.env.RABBITMQ_URL as string);

            opened.on('error', (error) => this.logger.error(`RabbitMQ: ${error.message}`));
            opened.on('close', () => this.lost(opened));

            const channel = await opened.createConfirmChannel();

            channel.on('error', (error) => this.logger.error(`RabbitMQ channel: ${error.message}`));
            // RabbitMQ can close only the channel. Nothing works without it, so start again with a new connection.
            // setImmediate: the channel also closes in the middle of closing the connection, and that must finish first.
            channel.on('close', () => setImmediate(() => void opened.close().catch(() => undefined)));

            // RabbitMQ may have lost its queues, and it drops a message for a queue that does not exist.
            for (const queue of this.consumers.keys()) await this.createQueues(channel, queue);

            this.connection = opened;

            return channel;
        } catch (error) {
            this.channel = undefined;
            await connection?.close().catch(() => undefined);

            throw error;
        }
    }

    private lost(connection: ChannelModel) {
        if (connection !== this.connection) return;

        this.connection = undefined;
        this.channel = undefined;

        if (!this.closing && this.consumers.size) this.reconnect();
    }

    private reconnect() {
        if (this.reconnectTimer) return;

        this.logger.warn('RabbitMQ connection lost, reconnecting');

        this.reconnectTimer = setTimeout(async () => {
            this.reconnectTimer = undefined;

            try {
                for (const [queue, handler] of this.consumers) await this.startConsumer(queue, handler);
            } catch (error) {
                this.logger.error(`RabbitMQ reconnect failed: ${(error as Error).message}`);
                this.reconnect();
            }
        }, RECONNECT_MS);
    }
}
