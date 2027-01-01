import { BadRequestException, HttpException, UnauthorizedException } from '@nestjs/common';

type PrismaError = { meta?: { driverAdapterError?: { cause?: { originalCode?: string; constraint?: { index?: string } } } } } | null;

const NULL_CHARACTER = '22021'; // PostgreSQL cannot store \u0000 in a text

const userIsGone = () => new UnauthorizedException('Log in first');

const ERRORS = new Map<string, () => HttpException>([
    ['Club_hostId_fkey', userIsGone],
    ['Application_userId_fkey', userIsGone],
    ['PushToken_userId_fkey', userIsGone],
]);

export function constraintError(error: unknown): HttpException | undefined {
    const cause = (error as PrismaError)?.meta?.driverAdapterError?.cause;

    if (cause?.originalCode === NULL_CHARACTER) return new BadRequestException('Text must not contain a null character');

    const name = cause?.constraint?.index;

    return name ? ERRORS.get(name)?.() : undefined;
}
