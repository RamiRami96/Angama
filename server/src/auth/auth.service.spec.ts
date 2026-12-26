import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import { performance } from 'node:perf_hooks';
import { AuthService } from './auth.service.js';
import type { MailService } from '../mail/mail.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

describe('AuthService', () => {
  const prisma = { $queryRaw: vi.fn(), $executeRaw: vi.fn(), $transaction: vi.fn() };
  const jwt = { signAsync: vi.fn() };
  const mail = { send: vi.fn() };
  let service: AuthService;

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (callback) => callback(prisma));
    jwt.signAsync.mockResolvedValue('jwt-token');
    service = new AuthService(
      prisma as unknown as PrismaService,
      jwt as unknown as JwtService,
      mail as unknown as MailService,
    );
  });

  describe('register', () => {
    const dto = { name: 'Mira', email: 'Mira@X.io', password: 'password123', interests: ['English', 'Debate'] };
    const created = { id: 'u1', name: 'Mira', email: 'mira@x.io', city: '', avatarUrl: null };

    it('throws 409 when the email is already taken and creates nothing', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.register(dto)).rejects.toThrow(ConflictException);
      expect(prisma.$executeRaw).not.toHaveBeenCalled();
      expect(jwt.signAsync).not.toHaveBeenCalled();
    });

    it('stores a lowercase email and a hashed password, never the plain one', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([created]);

      await service.register(dto);

      const [name, email, passwordHash] = prisma.$queryRaw.mock.calls[0].slice(1);
      expect(name).toBe('Mira');
      expect(email).toBe('mira@x.io');
      expect(passwordHash).not.toBe('password123');
      expect(await bcrypt.compare('password123', passwordHash)).toBe(true);
    });

    it('links the interests and returns a token with the user', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([created]);

      const result = await service.register(dto);

      // links the interests, stores the email token, stores the refresh token
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(3);
      expect(jwt.signAsync).toHaveBeenCalledWith({ sub: 'u1' });
      expect(result).toEqual({
        token: 'jwt-token',
        refreshToken: expect.any(String),
        user: { ...created, interests: ['English', 'Debate'], role: 'user', hostedClubId: null },
      });
    });
  });

  describe('email confirmation mail', () => {
    it('mails a token to the new user, and stores only its hash', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'u1', name: 'Mira', email: 'mira@x.io', city: '', avatarUrl: null }]);

      await service.register({ name: 'Mira', email: 'mira@x.io', password: 'password123', interests: [] });

      const [to, , text] = mail.send.mock.calls[0];
      const token = text.match(/token: (\S+)$/)?.[1];
      expect(to).toBe('mira@x.io');
      expect(token).toBeTruthy();
      const [, , tokenHash] = prisma.$executeRaw.mock.calls[1].slice(1);
      expect(tokenHash).toMatch(/^[0-9a-f]{64}$/);
      expect(tokenHash).not.toBe(token);
    });
  });

  describe('verifyEmail', () => {
    it('throws 400 when the token is unknown, used or expired', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.verifyEmail({ token: 'x' })).rejects.toThrow(BadRequestException);
    });

    it('looks the token up by its hash, never by the token itself', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'u1' }]);

      await service.verifyEmail({ token: 'secret' });

      const [tokenHash] = prisma.$queryRaw.mock.calls[0].slice(1);
      expect(tokenHash).toMatch(/^[0-9a-f]{64}$/);
    });
  });

  describe('resendVerification', () => {
    it('throws 401 when the user is gone', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.resendVerification('u1')).rejects.toThrow(UnauthorizedException);
    });

    it('sends a new token', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ email: 'm@x.io' }]);

      await service.resendVerification('u1');

      expect(mail.send).toHaveBeenCalledWith('m@x.io', expect.any(String), expect.stringContaining('token: '), prisma);
    });
  });

  describe('forgotPassword', () => {
    it('sends nothing and does not fail for an unknown email', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.forgotPassword({ email: 'No@x.io' })).resolves.toBeUndefined();
      expect(mail.send).not.toHaveBeenCalled();
    });

    it('sends a reset token to a known email', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'u1' }]);

      await service.forgotPassword({ email: 'M@x.io' });

      expect(mail.send).toHaveBeenCalledWith('m@x.io', expect.any(String), expect.stringContaining('token: '), prisma);
    });
  });

  describe('resetPassword', () => {
    it('throws 400 when the token is unknown, used or expired', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.resetPassword({ token: 'x', password: 'new-password1' })).rejects.toThrow(BadRequestException);
    });

    it('stores a hash of the new password, not the password', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'u1' }]);

      await service.resetPassword({ token: 'x', password: 'new-password1' });

      const [, passwordHash] = prisma.$queryRaw.mock.calls[0].slice(1);
      expect(passwordHash).not.toBe('new-password1');
      expect(await bcrypt.compare('new-password1', passwordHash)).toBe(true);
    });
  });

  describe('login', () => {
    let row: Record<string, unknown>;

    beforeEach(async () => {
      row = {
        id: 'u1',
        name: 'Mira',
        email: 'mira@x.io',
        passwordHash: await bcrypt.hash('password123', 4),
        city: '',
        avatarUrl: null,
        interests: ['English'],
        hostedClubId: null,
      };
    });

    it('throws 401 when the email is unknown', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.login({ email: 'no@x.io', password: 'password123' })).rejects.toThrow(UnauthorizedException);
    });

    it('throws 401 with the same message when the password is wrong', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([row]);

      await expect(service.login({ email: 'mira@x.io', password: 'wrong-password' })).rejects.toThrow(
        'Wrong email or password',
      );
      expect(jwt.signAsync).not.toHaveBeenCalled();
    });

    it('looks the email up in lowercase', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([row]);

      await service.login({ email: 'MIRA@X.io', password: 'password123' });

      expect(prisma.$queryRaw.mock.calls[0].slice(1)).toEqual(['mira@x.io']);
    });

    it('returns a token and the user without the password hash', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([row]);

      const result = await service.login({ email: 'mira@x.io', password: 'password123' });

      expect(result.token).toBe('jwt-token');
      expect(jwt.signAsync).toHaveBeenCalledWith({ sub: 'u1' });
      expect(result.user).not.toHaveProperty('passwordHash');
      expect(result.user).toMatchObject({ id: 'u1', role: 'user', hostedClubId: null });
    });

    it('checks a password hash made before the change from bcryptjs, and leaves the event loop free for other requests', async () => {
      const madeByBcryptjs = '$2b$10$AyDSXqTFBBDMzT9Qt7xinOwZiGiWis24QDRHYc/DLJYkOB1Q7gQ.W';
      prisma.$queryRaw.mockResolvedValue([{ ...row, passwordHash: madeByBcryptjs }]);
      const before = performance.eventLoopUtilization();

      await Promise.all(Array.from({ length: 4 }, () => service.login({ email: 'mira@x.io', password: 'password123' })));

      expect(performance.eventLoopUtilization(before).utilization).toBeLessThan(0.5);
    });

    it('gives role "organizer" to a user who hosts a club', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ ...row, hostedClubId: 'c1' }]);

      const result = await service.login({ email: 'mira@x.io', password: 'password123' });

      expect(result.user).toMatchObject({ role: 'organizer', hostedClubId: 'c1' });
    });
  });
  describe('refresh tokens', () => {
    // values passed into the n-th $executeRaw call (the first argument is the SQL text)
    const executeValues = (call: number) => prisma.$executeRaw.mock.calls[call].slice(1);

    it('stores only a hash of the refresh token it hands out', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'u1', name: 'Mira', email: 'm@x.io', city: '', avatarUrl: null }]);

      const { refreshToken } = await service.register({ name: 'Mira', email: 'm@x.io', password: 'password123', interests: [] });

      const [userId, tokenHash] = executeValues(2);
      expect(userId).toBe('u1');
      expect(tokenHash).toMatch(/^[0-9a-f]{64}$/);
      expect(tokenHash).not.toBe(refreshToken);
    });

    it('gives every login a different refresh token', async () => {
      const row = { id: 'u1', name: 'Mira', email: 'm@x.io', passwordHash: await bcrypt.hash('password123', 4), city: '', avatarUrl: null, interests: [], hostedClubId: null };
      prisma.$queryRaw.mockResolvedValue([row]);

      const first = await service.login({ email: 'm@x.io', password: 'password123' });
      const second = await service.login({ email: 'm@x.io', password: 'password123' });

      expect(first.refreshToken).not.toBe(second.refreshToken);
    });

    describe('refresh', () => {
      it('issues a new pair for a valid token', async () => {
        prisma.$queryRaw.mockResolvedValueOnce([{ userId: 'u1' }]);

        const result = await service.refresh({ refreshToken: 'old-token' });

        expect(result).toEqual({ token: 'jwt-token', refreshToken: expect.any(String) });
        expect(result.refreshToken).not.toBe('old-token');
        expect(jwt.signAsync).toHaveBeenCalledWith({ sub: 'u1' });
      });

      it('looks the token up by its hash, never by the token itself', async () => {
        prisma.$queryRaw.mockResolvedValueOnce([{ userId: 'u1' }]);

        await service.refresh({ refreshToken: 'old-token' });

        const [tokenHash] = prisma.$queryRaw.mock.calls[0].slice(1);
        expect(tokenHash).toMatch(/^[0-9a-f]{64}$/);
        expect(tokenHash).not.toBe('old-token');
      });

      it('throws 401 and issues nothing for an unknown, expired or used token', async () => {
        prisma.$queryRaw.mockResolvedValueOnce([]);

        await expect(service.refresh({ refreshToken: 'bad' })).rejects.toThrow(UnauthorizedException);
        expect(jwt.signAsync).not.toHaveBeenCalled();
      });

      it('closes the sessions of the owner when a used token comes back', async () => {
        prisma.$queryRaw.mockResolvedValueOnce([]);

        await expect(service.refresh({ refreshToken: 'used' })).rejects.toThrow(UnauthorizedException);

        // the revoke-all statement was sent, with the hash of the token that came back
        expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
        expect(executeValues(0)[0]).toBe(prisma.$queryRaw.mock.calls[0][1]);
      });
    });

    describe('logout', () => {
      it('revokes the token by its hash', async () => {
        await service.logout({ refreshToken: 'some-token' });

        expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
        expect(executeValues(0)[0]).toMatch(/^[0-9a-f]{64}$/);
      });

      it('does not fail for a token that does not exist', async () => {
        prisma.$executeRaw.mockResolvedValueOnce(0);

        await expect(service.logout({ refreshToken: 'nope' })).resolves.toBeUndefined();
      });
    });
  });
});
