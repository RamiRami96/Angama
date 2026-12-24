import { ConflictException, HttpException, UnauthorizedException } from '@nestjs/common';

type PrismaError = { meta?: { driverAdapterError?: { cause?: { constraint?: { index?: string } } } } } | null;

const emailTaken = () => new ConflictException('this email already registered');
const userIsGone = () => new UnauthorizedException('Log in first');

const ERRORS = new Map<string, () => HttpException>([
    ['User_email_key', emailTaken],
    ['User_email_lower_key', emailTaken],
    ['Club_hostId_fkey', userIsGone],
    ['Application_userId_fkey', userIsGone],
    ['PushToken_userId_fkey', userIsGone],
    ['RefreshToken_userId_fkey', userIsGone],
]);

export function constraintError(error: unknown): HttpException | undefined {
    const name = (error as PrismaError)?.meta?.driverAdapterError?.cause?.constraint?.index;

    return name ? ERRORS.get(name)?.() : undefined;
}
