import { QueueService } from '../dist/queue/queue.service.js';

const queue = process.argv[2];

if (!queue) {
    console.error('Usage: pnpm replay <queue>   (for example: pnpm replay telegram)');
    process.exit(1);
}

const service = new QueueService();

console.log(`Moved ${await service.replayDead(queue)} messages from ${queue}.dead back to ${queue}`);
await service.onApplicationShutdown();
