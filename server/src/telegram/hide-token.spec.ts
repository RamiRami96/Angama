import { hideBotToken } from './hide-token.js';

describe('hideBotToken', () => {
  it('replaces the token in the address of a Telegram call', () => {
    expect(hideBotToken({ protocol: 'https:', hostname: 'api.telegram.org', path: '/bot123:secret/sendMessage' }))
      .toEqual({ 'url.full': 'https://api.telegram.org/bot<hidden>/sendMessage' });
  });

  it('also covers file downloads and another host', () => {
    expect(hideBotToken({ protocol: 'http:', hostname: 'localhost', path: '/file/bot123:secret/photo.jpg' }))
      .toEqual({ 'url.full': 'http://localhost/file/bot<hidden>/photo.jpg' });
  });

  it('leaves other addresses alone', () => {
    expect(hideBotToken({ protocol: 'https:', hostname: 'exp.host', path: '/--/api/v2/push/send' })).toEqual({});
    expect(hideBotToken({})).toEqual({});
  });
});
