import { BadRequestException, ConflictException } from '@nestjs/common';

export class AlreadyHostingException extends ConflictException {
    constructor() { super('You already host a club'); }
}

export class ClubInPastException extends BadRequestException {
    constructor() { super('The club must start in the future'); }
}
