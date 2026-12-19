import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class MailService {
    private readonly logger = new Logger(MailService.name);

    async send(to: string, subject: string, text: string) {
        this.logger.log(`Mail to ${to}: ${subject}\n${text}`);
    }
}
