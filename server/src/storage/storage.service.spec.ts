import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { StorageService } from './storage.service.js';

describe('StorageService', () => {
  let server: Server;
  let seen: { method?: string; url?: string; contentType?: string; body: string }[];

  beforeEach(async () => {
    seen = [];
    server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', () => {
        seen.push({ method: req.method, url: req.url, contentType: req.headers['content-type'], body: Buffer.concat(chunks).toString() });
        res.writeHead(200, { ETag: '"abc"' }).end();
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    vi.stubEnv('AWS_ENDPOINT_URL', `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
    vi.stubEnv('AWS_REGION', 'auto');
    vi.stubEnv('AWS_ACCESS_KEY_ID', 'key');
    vi.stubEnv('AWS_SECRET_ACCESS_KEY', 'secret');
    vi.stubEnv('S3_BUCKET', 'angama');
    vi.stubEnv('S3_PUBLIC_URL', 'https://files.test');
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    await new Promise((resolve) => server.close(resolve));
  });

  it('puts the file into the bucket with its content type and returns its public address', async () => {
    const url = await new StorageService().upload('avatars/a.png', Buffer.from('png-bytes'), 'image/png');

    expect(seen).toEqual([{ method: 'PUT', url: '/angama/avatars/a.png?x-id=PutObject', contentType: 'image/png', body: 'png-bytes' }]);
    expect(url).toBe('https://files.test/avatars/a.png');
  });

  it('saves the file in the uploads folder when no bucket is set', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'angama-'));
    vi.spyOn(process, 'cwd').mockReturnValue(dir);
    vi.stubEnv('S3_BUCKET', '');
    vi.stubEnv('PUBLIC_URL', 'http://192.168.1.20:3000');

    const url = await new StorageService().upload('avatars/a.png', Buffer.from('png-bytes'), 'image/png');

    expect(await readFile(join(dir, 'uploads/avatars/a.png'), 'utf8')).toBe('png-bytes');
    expect(url).toBe('http://192.168.1.20:3000/uploads/avatars/a.png');
    expect(seen).toHaveLength(0);
    await rm(dir, { recursive: true });
  });

  it('deletes the file from the bucket by the key in its address', async () => {
    await new StorageService().remove('https://files.test/avatars/a.png');

    expect(seen).toEqual([expect.objectContaining({ method: 'DELETE', url: '/angama/avatars/a.png?x-id=DeleteObject' })]);
  });

  it('deletes the file from the uploads folder when no bucket is set', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'angama-'));
    vi.spyOn(process, 'cwd').mockReturnValue(dir);
    vi.stubEnv('S3_BUCKET', '');
    const storage = new StorageService();
    await storage.upload('avatars/a.png', Buffer.from('png-bytes'), 'image/png');

    await storage.remove('http://localhost:3000/uploads/avatars/a.png');

    await expect(readFile(join(dir, 'uploads/avatars/a.png'))).rejects.toThrow();
    await rm(dir, { recursive: true });
  });

  it('ignores an address that is not one of its avatars', async () => {
    await new StorageService().remove('https://elsewhere.test/photo.png');
    await new StorageService().remove('https://files.test/avatars/../secret.png');

    expect(seen).toHaveLength(0);
  });
});
