import { ConflictException, UnauthorizedException } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { AuthService } from './auth.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

describe('AuthService', () => {
  const prisma = { $queryRaw: vi.fn(), $executeRaw: vi.fn(), $transaction: vi.fn() };
  const jwt = { signAsync: vi.fn() };
  let service: AuthService;

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (callback) => callback(prisma));
    jwt.signAsync.mockResolvedValue('jwt-token');
    service = new AuthService(prisma as unknown as PrismaService, jwt as unknown as JwtService);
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

      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
      expect(jwt.signAsync).toHaveBeenCalledWith({ sub: 'u1' });
      expect(result).toEqual({
        token: 'jwt-token',
        user: { ...created, interests: ['English', 'Debate'], role: 'user', hostedClubId: null },
      });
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

    it('gives role "organizer" to a user who hosts a club', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ ...row, hostedClubId: 'c1' }]);

      const result = await service.login({ email: 'mira@x.io', password: 'password123' });

      expect(result.user).toMatchObject({ role: 'organizer', hostedClubId: 'c1' });
    });
  });
});
