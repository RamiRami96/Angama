import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApplicationsService } from './applications.service.js';
import { ApplyDto } from './dto/apply.dto.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { ReviewDto } from './dto/review.dto.js';

@UseGuards(AuthGuard)
@Controller()
export class ApplicationsController {
    constructor(private readonly applicationsService: ApplicationsService) {}

    @Post('clubs/:id/applications')
    apply(@Param('id') id: string,  @Req() req: { userId: string }, @Body() dto: ApplyDto) {
        return this.applicationsService.apply(id, req.userId, dto)
    }

    @Get('clubs/:id/requests')
    findRequests(@Param('id') id: string, @Query('page') page: string | undefined, @Req() req: { userId: string }) {
        return this.applicationsService.findRequests(id, req.userId, page)
    }

    @Patch('requests/:id')
    review(@Param('id') id: string, @Body() dto: ReviewDto, @Req() req: { userId: string }) {
        return this.applicationsService.review(id, req.userId, dto)
    }

    @Delete('applications/:id')
    withdraw(@Param('id') id: string, @Req() req: { userId: string }) {
        return this.applicationsService.withdraw(id, req.userId)
    }

    @Delete('clubs/:id/participation')
    leave(@Param('id') id: string, @Req() req: { userId: string }) {
        return this.applicationsService.leave(id, req.userId)
    }
}
