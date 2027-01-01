import { NotFoundException } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { PrismaService } from '../../prisma/prisma.service.js';
import { WithdrawApplicationCommand } from './withdraw-application.command.js';

@CommandHandler(WithdrawApplicationCommand)
export class WithdrawApplicationHandler implements ICommandHandler<WithdrawApplicationCommand> {
    constructor(
        private readonly prisma: PrismaService,
    ) {}

    async execute({ applicationId, userId }: WithdrawApplicationCommand): Promise<void> {
        const deleted = await this.prisma.$executeRaw`
            DELETE FROM "Application"
            WHERE id = ${applicationId} AND "userId" = ${userId} AND status = 'pending'
        `

        if (!deleted) throw new NotFoundException('Application not found');
    }
}
