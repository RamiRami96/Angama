import { Body, Controller, Delete, Get, MessageEvent, Param, Patch, Post, Query, Req, Sse, UseGuards } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBearerAuth, ApiConflictResponse, ApiCreatedResponse, ApiForbiddenResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiParam, ApiProduces, ApiQuery, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Observable } from 'rxjs';
import { ApplyDto } from './dto/apply.dto.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { ReviewDto } from './dto/review.dto.js';
import { ApplyToClubCommand } from './commands/apply-to-club.command.js';
import { LeaveClubCommand } from './commands/leave-club.command.js';
import { ReviewRequestCommand } from './commands/review-request.command.js';
import { WithdrawApplicationCommand } from './commands/withdraw-application.command.js';
import { FindRequestsQuery } from './queries/find-requests.query.js';
import { ApplicationResponse, RequestsPageResponse } from './dto/application.response.js';
import { ErrorResponse } from '../common/error.response.js';
import { RequestsStream } from './requests.stream.js';

@ApiTags('Applications')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid access token', type: ErrorResponse })
@UseGuards(AuthGuard)
@Controller()
export class ApplicationsController {
    constructor(
        private readonly commandBus: CommandBus,
        private readonly queryBus: QueryBus,
        private readonly requestsStream: RequestsStream,
    ) {}

    @Post('clubs/:id/applications')
    @ApiOperation({ summary: 'Apply to join a club', description: 'Creates a pending application that the host can approve or decline.' })
    @ApiParam({ name: 'id', description: 'Club id' })
    @ApiCreatedResponse({ type: ApplicationResponse })
    @ApiBadRequestResponse({ description: 'The body is not valid, or you host this club', type: ErrorResponse })
    @ApiNotFoundResponse({ description: 'No club with this id', type: ErrorResponse })
    @ApiConflictResponse({ description: 'You already applied, or the club is full or has started', type: ErrorResponse })
    apply(@Param('id') id: string,  @Req() req: { userId: string }, @Body() dto: ApplyDto) {
        return this.commandBus.execute(new ApplyToClubCommand(id, req.userId, dto.message))
    }

    @Get('clubs/:id/requests')
    @ApiOperation({ summary: 'List pending requests to your club', description: 'Host only. Oldest first, 5 per page.' })
    @ApiParam({ name: 'id', description: 'Club id' })
    @ApiQuery({ name: 'cursor', required: false, description: 'nextCursor of the previous page. Leave it out for the first page' })
    @ApiOkResponse({ type: RequestsPageResponse })
    @ApiBadRequestResponse({ description: 'The cursor is not valid', type: ErrorResponse })
    @ApiForbiddenResponse({ description: 'You are not the host of this club', type: ErrorResponse })
    @ApiNotFoundResponse({ description: 'No club with this id', type: ErrorResponse })
    findRequests(@Param('id') id: string, @Query('cursor') cursor: string | undefined, @Req() req: { userId: string }) {
        return this.queryBus.execute(new FindRequestsQuery(id, req.userId, cursor))
    }

    @Sse('requests/stream')
    @ApiOperation({ summary: 'Live stream of new requests to your clubs', description: 'Server-Sent Events. Sends a "request" event with the new application each time someone applies to a club you host. Reload the requests list to see who applied. Swagger UI cannot read this stream; use an SSE client that can send the Authorization header.' })
    @ApiProduces('text/event-stream')
    @ApiOkResponse({ description: 'An open event stream' })
    streamRequests(@Req() req: { userId: string }): Observable<MessageEvent> {
        return this.requestsStream.forHost(req.userId);
    }

    @Patch('requests/:id')
    @ApiOperation({ summary: 'Approve or decline a request', description: 'Host only. A request can be reviewed once. Approving fails when the club is full.' })
    @ApiParam({ name: 'id', description: 'Application id (the id of an item from the requests list)' })
    @ApiOkResponse({ type: ApplicationResponse })
    @ApiBadRequestResponse({ description: 'The status is not "approved" or "declined"', type: ErrorResponse })
    @ApiForbiddenResponse({ description: 'You are not the host of this club', type: ErrorResponse })
    @ApiNotFoundResponse({ description: 'No request with this id', type: ErrorResponse })
    @ApiConflictResponse({ description: 'The request was already reviewed, or the club is full', type: ErrorResponse })
    review(@Param('id') id: string, @Body() dto: ReviewDto, @Req() req: { userId: string }) {
        return this.commandBus.execute(new ReviewRequestCommand(id, req.userId, dto.status))
    }

    @Delete('applications/:id')
    @ApiOperation({ summary: 'Withdraw a pending application' })
    @ApiParam({ name: 'id', description: 'Application id' })
    @ApiOkResponse({ type: ApplicationResponse })
    @ApiNotFoundResponse({ description: 'You have no pending application with this id', type: ErrorResponse })
    withdraw(@Param('id') id: string, @Req() req: { userId: string }) {
        return this.commandBus.execute(new WithdrawApplicationCommand(id, req.userId))
    }

    @Delete('clubs/:id/participation')
    @ApiOperation({ summary: 'Leave a club you were approved for', description: 'Frees your seat.' })
    @ApiParam({ name: 'id', description: 'Club id' })
    @ApiOkResponse({ type: ApplicationResponse })
    @ApiNotFoundResponse({ description: 'You are not a member of this club', type: ErrorResponse })
    leave(@Param('id') id: string, @Req() req: { userId: string }) {
        return this.commandBus.execute(new LeaveClubCommand(id, req.userId))
    }
}
