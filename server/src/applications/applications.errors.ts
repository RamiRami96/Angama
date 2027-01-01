import { BadRequestException, ConflictException } from '@nestjs/common';

// One class for each reason, so callers do not have to compare texts.
export class OwnClubException extends BadRequestException {
    constructor() { super('You host this club'); }
}

export class ClubStartedException extends ConflictException {
    constructor() { super('This club has already started'); }
}

export class ClubOverException extends ConflictException {
    constructor() { super('This club is already over'); }
}

export class ClubFullException extends ConflictException {
    constructor() { super('This club is full'); }
}

export class AlreadyAppliedException extends ConflictException {
    constructor() { super('You already applied'); }
}

export class NotMemberException extends ConflictException {
    constructor() { super('This user is not a member of the club'); }
}

export class AlreadyReviewedException extends ConflictException {
    constructor() { super('Request already reviewed'); }
}
