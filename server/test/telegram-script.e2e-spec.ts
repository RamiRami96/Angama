import { HttpStatus, INestApplication } from '@nestjs/common';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { CacheService } from '../src/cache/cache.service.js';
import { texts } from '../src/telegram/texts.js';
import { FakeTelegram, SECRET, send, textUpdate, turnBotOn } from './fake-telegram.js';
import { closeTestApp, createTestApp, resetDb } from './helpers.js';

describe('pnpm telegram set (e2e)', () => {
  const telegram = new FakeTelegram();
  let app: INestApplication;

  beforeAll(async () => {
    turnBotOn(await telegram.start());
    app = await createTestApp();
    await resetDb(app);
    await vi.waitFor(() => app.get(CacheService).isMarked('ready?'));
  });

  afterAll(async () => {
    await closeTestApp(app);
    await telegram.stop();
    vi.unstubAllEnvs();
  });

  it('sets the webhook, and a menu with every command of /help, which the bot answers', async () => {
    await promisify(execFile)('node', ['scripts/telegram.mjs', 'set', 'https://example.com/'], { env: process.env });

    expect(telegram.bodies('setWebhook')).toEqual([expect.objectContaining({ url: 'https://example.com/telegram/webhook', secret_token: SECRET })]);

    const [menu] = telegram.bodies('setMyCommands') as unknown as { commands: { command: string }[]; scope: object }[];
    const names = menu.commands.map(({ command }) => `/${command}`);
    expect(menu.scope).toEqual({ type: 'all_private_chats' }); // the bot is silent in groups
    expect(names).toEqual(texts.help.match(/^\/\w+/gm));

    for (const name of names) {
      telegram.reset();
      await send(app, textUpdate(name)).expect(HttpStatus.OK);
      expect(telegram.sent).toHaveLength(1);
      expect(telegram.sent[0].text).not.toBe(texts.unknown);
    }
  });
});
