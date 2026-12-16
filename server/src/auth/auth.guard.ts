import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const [type, token] = request.headers.authorization?.split(' ') ?? [];

    if (type !== 'Bearer' || !token) throw new UnauthorizedException('Log in first')

    let userId: unknown;

    try {
      const payload = await this.jwt.verifyAsync(token);
      userId = payload.sub
    } catch {
      throw new UnauthorizedException('Log in first')
    }

    const users = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM "User" WHERE id = ${userId}
    `

    if (!users.length) throw new UnauthorizedException('Log in first')

    request.userId = userId;

    return true;
  }
}
