import { Body, Controller, Delete, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ClubsService } from './clubs.service.js';
import { Club } from '../generated/prisma/client.js';
import { CreateClubDto } from './dto/create-club.dto.js';
import { ClubFiltersDto } from './dto/club-filters.dto.js';
import { AuthGuard } from '../auth/auth.guard.js';

@UseGuards(AuthGuard)
@Controller('clubs')
export class ClubsController {
    constructor(private readonly clubsService: ClubsService){}

    @Get()
    findAll(@Query() filters: ClubFiltersDto, @Req() req: { userId: string }): Promise<Club[]> {
        return this.clubsService.findAll(filters, req.userId)
    }

    @Get(':id')
    findOne(@Param('id') id: string, @Req() req: { userId: string }): Promise<Club> {
        return this.clubsService.findOne(id, req.userId)
    }

    @Post()
    create(@Body() dto: CreateClubDto, @Req() req: { userId: string }) {
        return this.clubsService.create(dto, req.userId)
    }

    @Delete(':id')
    remove(@Param('id') id: string, @Req() req: { userId: string }): Promise<Club> {
        return this.clubsService.remove(id, req.userId)
    }
}
