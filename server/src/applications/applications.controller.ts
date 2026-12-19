import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBearerAuth, ApiConflictResponse, ApiCreatedResponse, ApiForbiddenResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiParam, ApiQuery, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { ApplicationsService } from './applications.service.js';
import { ApplyDto } from './dto/apply.dto.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { ReviewDto } from './dto/review.dto.js';
import { ApplicationResponse, RequestsPageResponse } from './dto/application.response.js';
import { ErrorResponse } from '../common/error.response.js';

@ApiTags('Applications')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid access token', type: ErrorResponse })
@UseGuards(AuthGuard)
@Controller()
export class ApplicationsController {
    constructor(private readonly applicationsService: ApplicationsService) {}

    @Post('clubs/:id/applications')
    @ApiOperation({ summary: 'Apply to join a club', description: 'Creates a pending application that the host can approve or decline.' })
    @ApiParam({ name: 'id', description: 'Club id' })
    @ApiCreatedResponse({ type: ApplicationResponse })
    @ApiBadRequestResponse({ description: 'The body is not valid, or you host this club', type: ErrorResponse })
    @ApiNotFoundResponse({ description: 'No club with this id', type: ErrorResponse })
    @ApiConflictResponse({ description: 'You already applied, or the club is full', type: ErrorResponse })
    apply(@Param('id') id: string,  @Req() req: { userId: string }, @Body() dto: ApplyDto) {
        return this.applicationsService.apply(id, req.userId, dto)
    }

    @Get('clubs/:id/requests')
    @ApiOperation({ summary: 'List pending requests to your club', description: 'Host only. Oldest first, 5 per page.' })
    @ApiParam({ name: 'id', description: 'Club id' })
    @ApiQuery({ name: 'page', required: false, example: 1, description: 'Page number, starting at 1' })
    @ApiOkResponse({ type: RequestsPageResponse })
    @ApiForbiddenResponse({ description: 'You are not the host of this club', type: ErrorResponse })
    @ApiNotFoundResponse({ description: 'No club with this id', type: ErrorResponse })
    findRequests(@Param('id') id: string, @Query('page') page: string | undefined, @Req() req: { userId: string }) {
        return this.applicationsService.findRequests(id, req.userId, page)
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
        return this.applicationsService.review(id, req.userId, dto)
    }

    @Delete('applications/:id')
    @ApiOperation({ summary: 'Withdraw a pending application' })
    @ApiParam({ name: 'id', description: 'Application id' })
    @ApiOkResponse({ type: ApplicationResponse })
    @ApiNotFoundResponse({ description: 'You have no pending application with this id', type: ErrorResponse })
    withdraw(@Param('id') id: string, @Req() req: { userId: string }) {
        return this.applicationsService.withdraw(id, req.userId)
    }

    @Delete('clubs/:id/participation')
    @ApiOperation({ summary: 'Leave a club you were approved for', description: 'Frees your seat.' })
    @ApiParam({ name: 'id', description: 'Club id' })
    @ApiOkResponse({ type: ApplicationResponse })
    @ApiNotFoundResponse({ description: 'You are not a member of this club', type: ErrorResponse })
    leave(@Param('id') id: string, @Req() req: { userId: string }) {
        return this.applicationsService.leave(id, req.userId)
    }
}
