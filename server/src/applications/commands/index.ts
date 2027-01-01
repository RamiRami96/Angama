import { ApplyToClubHandler } from './apply-to-club.handler.js';
import { LeaveClubHandler } from './leave-club.handler.js';
import { RemoveMemberHandler } from './remove-member.handler.js';
import { ReviewRequestHandler } from './review-request.handler.js';
import { WithdrawApplicationHandler } from './withdraw-application.handler.js';

export const CommandHandlers = [ApplyToClubHandler, ReviewRequestHandler, WithdrawApplicationHandler, LeaveClubHandler, RemoveMemberHandler];
