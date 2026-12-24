import { Body, Controller, Delete, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBearerAuth, ApiConflictResponse, ApiCreatedResponse, ApiForbiddenResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiParam, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { CreateClubCommand } from './commands/create-club.command.js';
import { DeleteClubCommand } from './commands/delete-club.command.js';
import { FindClubQuery } from './queries/find-club.query.js';
import { FindClubStatsQuery } from './queries/find-club-stats.query.js';
import { FindClubsQuery } from './queries/find-clubs.query.js';
import { Club } from '../generated/prisma/client.js';
import { CreateClubDto } from './dto/create-club.dto.js';
import { ClubFiltersDto } from './dto/club-filters.dto.js';
import { ClubResponse, ClubsPageResponse, ClubStatsResponse, DeletedClubResponse } from './dto/club.response.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { ErrorResponse } from '../common/error.response.js';

@ApiTags('Clubs')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid access token', type: ErrorResponse })
@UseGuards(AuthGuard)
@Controller('clubs')
export class ClubsController {
    constructor(
        private readonly commandBus: CommandBus,
        private readonly queryBus: QueryBus,
    ) {}

    @Get()
    @ApiOperation({ summary: 'List upcoming clubs', description: 'Only clubs that have not started yet, ordered by start time, 20 per page. All filters are optional and can be combined.' })
    @ApiOkResponse({ type: ClubsPageResponse })
    @ApiBadRequestResponse({ description: 'A filter or the cursor is not valid', type: ErrorResponse })
    findAll(@Query() filters: ClubFiltersDto, @Req() req: { userId: string }) {
        return this.queryBus.execute(new FindClubsQuery(filters, req.userId))
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get one club' })
    @ApiParam({ name: 'id', description: 'Club id' })
    @ApiOkResponse({ type: ClubResponse })
    @ApiNotFoundResponse({ description: 'No club with this id', type: ErrorResponse })
    findOne(@Param('id') id: string, @Req() req: { userId: string }) {
        return this.queryBus.execute(new FindClubQuery(id, req.userId))
    }

    @Get(':id/stats')
    @ApiOperation({ summary: 'Get the statistics of your club', description: 'Host only. Withdrawn applications and members who left are not counted, because they are deleted.' })
    @ApiParam({ name: 'id', description: 'Club id' })
    @ApiOkResponse({ type: ClubStatsResponse })
    @ApiForbiddenResponse({ description: 'You are not the host of this club', type: ErrorResponse })
    @ApiNotFoundResponse({ description: 'No club with this id', type: ErrorResponse })
    findStats(@Param('id') id: string, @Req() req: { userId: string }) {
        return this.queryBus.execute(new FindClubStatsQuery(id, req.userId))
    }

    @Post()
    @ApiOperation({ summary: 'Create a club', description: 'The current user becomes the host. A user can host only one club.' })
    @ApiCreatedResponse({ type: ClubResponse })
    @ApiBadRequestResponse({ description: 'The body is not valid', type: ErrorResponse })
    @ApiConflictResponse({ description: 'The user already hosts a club', type: ErrorResponse })
    async create(@Body() dto: CreateClubDto, @Req() req: { userId: string }) {
        const clubId = await this.commandBus.execute(new CreateClubCommand(req.userId, dto));

        return this.queryBus.execute(new FindClubQuery(clubId, req.userId))
    }

    @Delete(':id')
    @ApiOperation({ summary: 'Delete your club', description: 'Also deletes all applications to it.' })
    @ApiParam({ name: 'id', description: 'Club id' })
    @ApiOkResponse({ type: DeletedClubResponse })
    @ApiNotFoundResponse({ description: 'No club with this id that you host', type: ErrorResponse })
    remove(@Param('id') id: string, @Req() req: { userId: string }): Promise<Club> {
        return this.commandBus.execute(new DeleteClubCommand(id, req.userId))
    }
}
