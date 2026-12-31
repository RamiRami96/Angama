import type { INestApplication } from '@nestjs/common';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import request from 'supertest';

export const TOKEN = '123:very-secret-token';
export const SECRET = 'e2e-webhook-secret';

type Button = { text: string; callback_data: string; url?: string };
type Body = { chat_id?: number; text?: string; reply_markup?: { inline_keyboard?: Button[][] } };
type Answer = { status?: number; body?: object; delayMs?: number };

// Stands in for api.telegram.org: keeps every call it accepts and answers what the test asks for.
export class FakeTelegram {
  calls: { method: string; body: Body }[] = [];
  sentAt: number[] = [];
  answers: Answer[] = [];
  url = '';
  busy = 0;
  mostBusy = 0;
  private server!: Server;

  get sent() {
    return this.bodies('sendMessage');
  }

  bodies(method: string) {
    return this.calls.filter((call) => call.method === method).map(({ body }) => body);
  }

  // The buttons the user sees now, in the message that was sent or changed last.
  get buttons() {
    const last = this.calls.findLast(({ method }) => method === 'sendMessage' || method === 'editMessageText');

    return last?.body.reply_markup?.inline_keyboard?.flat() ?? [];
  }

  async start() {
    this.server = createServer(async (req, res) => {
      let text = '';
      for await (const chunk of req) text += chunk;

      const method = req.url!.split('/').pop() as string;
      const reply = (status: number, body: object) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));

      if (method === 'getMe') return reply(200, { ok: true, result: { id: 1, is_bot: true, first_name: 'Test', username: 'test_bot' } });

      const answer = this.answers.shift() ?? {};
      this.busy++;
      this.mostBusy = Math.max(this.mostBusy, this.busy);
      if (answer.delayMs) await sleep(answer.delayMs);
      this.busy--;

      if (answer.status) return reply(answer.status, { ok: false, error_code: answer.status, description: 'Refused by the test', ...answer.body });

      this.sentAt.push(Date.now());
      this.calls.push({ method, body: JSON.parse(text) });
      reply(200, { ok: true, result: { message_id: 1, date: 0, chat: { id: 1, type: 'private' }, text: '' } });
    });
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve));

    this.url = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;

    return this.url;
  }

  reset() {
    Object.assign(this, { calls: [], sentAt: [], answers: [], busy: 0, mostBusy: 0 });
  }

  stop() {
    this.server.closeAllConnections();
    return new Promise((resolve) => this.server.close(resolve));
  }
}

export function turnBotOn(apiUrl: string) {
  vi.stubEnv('TELEGRAM_BOT_ENABLED', 'true');
  vi.stubEnv('TELEGRAM_BOT_TOKEN', TOKEN);
  vi.stubEnv('TELEGRAM_WEBHOOK_SECRET', SECRET);
  vi.stubEnv('TELEGRAM_API_URL', apiUrl);
}

let lastId = Date.now(); // Redis remembers the updates of the last run

export const nextUpdateId = () => ++lastId;

export const textUpdate = (text: string, chatId = 42, firstName = 'Dana', type = 'private') => ({
  update_id: nextUpdateId(),
  message: {
    message_id: 1, date: 0, text,
    from: { id: chatId, is_bot: false, first_name: firstName },
    chat: { id: chatId, type, first_name: firstName },
    entities: text.startsWith('/') ? [{ type: 'bot_command', offset: 0, length: text.split(' ')[0].length }] : undefined,
  },
});

export const startUpdate = (chatId = 42, type = 'private') => textUpdate('/start', chatId, 'Dana', type);

export const pressUpdate = (data: string, chatId = 42) => ({
  update_id: nextUpdateId(),
  callback_query: {
    id: String(lastId), chat_instance: '1', data,
    from: { id: chatId, is_bot: false, first_name: 'Dana' },
    message: { message_id: 1, date: 1, text: 'question', chat: { id: chatId, type: 'private', first_name: 'Dana' } },
  },
});

export const send = (app: INestApplication, update: object, secret: string | null = SECRET) => {
  const call = request(app.getHttpServer()).post('/telegram/webhook');

  return (secret === null ? call : call.set('X-Telegram-Bot-Api-Secret-Token', secret)).send(update);
};
