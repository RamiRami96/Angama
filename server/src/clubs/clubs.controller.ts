import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ClubsService } from './clubs.service.js';
import { Club } from '../generated/prisma/client.js';
import { CreateClubDto } from './dto/create-club.dto.js';
import { ClubFiltersDto } from './dto/club-filters.dto.js';

@Controller('clubs')
export class ClubsController {
    constructor(private readonly clubsService: ClubsService){}

    private readonly _mockUserId = '123'

    @Get()
    findAll(@Query() filters: ClubFiltersDto): Promise<Club[]> {
        return this.clubsService.findAll(filters, this._mockUserId)
    }

    @Get(':id')
    findOne(@Param('id') id:string): Promise<Club> {
        return this.clubsService.findOne(id, this._mockUserId)
    }

    @Post()
    create(@Body() dto: CreateClubDto) {
        return this.clubsService.create(dto, this._mockUserId)
    }

    @Delete(':id')
    remove(@Param('id') id: string): Promise<Club> {
        return this.clubsService.remove(id, this._mockUserId)
    }
}
