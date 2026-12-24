import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsISO8601, IsOptional, IsString, Matches } from "class-validator";

export class ClubFiltersDto {
    @ApiPropertyOptional({ enum: ['speaking', 'game'] })
    @IsOptional() @IsIn(['speaking', 'game'])
    type?: 'speaking' | 'game';

    @ApiPropertyOptional({ description: 'Finds any part of the title, the place or the organizer name, and whole English words (in any form) of the title and the description' })
    @IsOptional() @IsString()
    search?: string;

    @ApiPropertyOptional({ enum: ['true'], description: 'Only online clubs' })
    @IsOptional() @IsIn(['true'])
    online?: 'true'

    @ApiPropertyOptional({ enum: ['true'], description: 'Only clubs that start within 7 days' })
    @IsOptional() @IsIn(['true'])
    week?: 'true'

    @ApiPropertyOptional({ enum: ['true'], description: 'Only clubs that still have free seats' })
    @IsOptional() @IsIn(['true'])
    freeSeats?: 'true'

    @ApiPropertyOptional({ example: 'English' })
    @IsOptional() @IsString()
    language?: string

    @ApiPropertyOptional({ example: '2030-01-15', description: 'Day of the club, YYYY-MM-DD' })
    @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsISO8601({ strict: true })
    date?: string;

    @ApiPropertyOptional({ description: 'nextCursor of the previous page. Leave it out for the first page' })
    @IsOptional() @IsString()
    cursor?: string;
}
