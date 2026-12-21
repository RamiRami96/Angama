import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { Channel, ChannelModel, connect } from 'amqplib';

@Injectable()
export class QueueService implements OnApplicationShutdown {
    private readonly logger = new Logger(QueueService.name);
    private connection?: Promise<ChannelModel>;
    private channel?: Promise<Channel>;

    get enabled() {
        return Boolean(process.env.RABBITMQ_URL);
    }

    async publish(queue: string, message: object) {
        const channel = await this.getChannel();

        channel.sendToQueue(queue, Buffer.from(JSON.stringify(message)), { persistent: true });
    }

    async consume(queue: string, handler: (message: any) => Promise<void>) {
        const channel = await this.getChannel();

        await channel.assertQueue(`${queue}.dead`, { durable: true });
        await channel.assertQueue(queue, { durable: true, deadLetterExchange: '', deadLetterRoutingKey: `${queue}.dead` });

        await channel.consume(queue, async (message) => {
            if (!message) return;

            try {
                await handler(JSON.parse(message.content.toString()));
                channel.ack(message);
            } catch (error) {
                this.logger.error(`A job from "${queue}" failed: ${(error as Error).message}`);
                channel.nack(message, false, false);
            }
        });
    }

    async onApplicationShutdown() {
        await this.connection?.then((connection) => connection.close(), () => undefined);
    }

    private getChannel() {
        this.connection ??= connect(process.env.RABBITMQ_URL as string).then((connection) => {
            connection.on('error', (error) => this.logger.error(`RabbitMQ: ${error.message}`));
            return connection;
        });

        return this.channel ??= this.connection.then((connection) => connection.createChannel());
    }
}
