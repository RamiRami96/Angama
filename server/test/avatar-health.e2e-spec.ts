import { HttpStatus, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { authHeader, closeTestApp, createTestApp, registerUser, removed, resetDb, uploads } from './helpers.js';

describe('Avatars and health check (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => { app = await createTestApp(); });
  afterAll(() => closeTestApp(app));
  beforeEach(async () => {
    await resetDb(app);
    uploads.length = 0;
    removed.length = 0;
  });

  const upload = (token: string, file: Buffer, type: string) =>
    request(app.getHttpServer()).post('/v1/me/avatar').set(authHeader(token)).attach('file', file, { filename: 'me', contentType: type });

  describe('avatar', () => {
    it('stores the photo in the file storage and saves its address in the profile', async () => {
      const user = await registerUser(app);

      const res = await upload(user.token, Buffer.from('png-bytes'), 'image/png').expect(HttpStatus.CREATED);

      expect(uploads).toHaveLength(1);
      expect(uploads[0]).toMatchObject({ contentType: 'image/png' });
      expect(uploads[0].body.toString()).toBe('png-bytes');
      expect(res.body.avatarUrl).toBe(`https://files.test/${uploads[0].key}`);

      const me = await request(app.getHttpServer()).get('/v1/me').set(authHeader(user.token)).expect(HttpStatus.OK);
      expect(me.body.avatarUrl).toBe(res.body.avatarUrl);
    });

    it('deletes the old photo when a new one is uploaded, and not before', async () => {
      const user = await registerUser(app);

      const first = await upload(user.token, Buffer.from('one'), 'image/png').expect(HttpStatus.CREATED);
      expect(removed).toEqual([]);

      await upload(user.token, Buffer.from('two'), 'image/png').expect(HttpStatus.CREATED);
      expect(removed).toEqual([first.body.avatarUrl]);
    });

    it('refuses a file that is not a JPEG, PNG or WebP picture', async () => {
      const user = await registerUser(app);

      await upload(user.token, Buffer.from('gif'), 'image/gif').expect(HttpStatus.BAD_REQUEST);

      expect(uploads).toHaveLength(0);
    });
  });

  describe('health check', () => {
    it.each(['/live', '/ready', '/health'])('answers 200 on %s without a token or a version', async (path) => {
      const res = await request(app.getHttpServer()).get(path).expect(HttpStatus.OK);

      expect(res.body).toEqual({ status: 'ok' });
    });
  });
});
