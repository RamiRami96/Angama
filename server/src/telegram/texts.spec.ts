import { texts } from './texts.js';

describe('privacy text', () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it('says whom to ask, only when the contact is set', () => {
    vi.stubEnv('TELEGRAM_CONTACT', '@angama_help');
    expect(texts.privacy()).toMatch(/\n\nQuestions: @angama_help$/);

    vi.stubEnv('TELEGRAM_CONTACT', '');
    expect(texts.privacy()).not.toContain('Questions');
  });

  it('names the real button that deletes the account, and fits into one message', () => {
    expect(texts.privacy()).toContain(`${texts.profile}, ${texts.deleteAccount}`);
    expect(texts.privacy().length).toBeLessThan(4096);
  });
});
