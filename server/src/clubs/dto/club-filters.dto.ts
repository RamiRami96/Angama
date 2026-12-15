import { IsIn, IsISO8601, IsOptional, IsString, Matches } from "class-validator";

export class ClubFiltersDto {
    @IsOptional() @IsIn(['speaking', 'game'])
    type?: 'speaking' | 'game';

    @IsOptional() @IsString()
    search?: string;

    @IsOptional() @IsIn(['true'])
    online?: 'true'

    @IsOptional() @IsIn(['true'])
    week?: 'true'

    @IsOptional() @IsIn(['true'])
    freeSeats?: 'true'

    @IsOptional() @IsString()
    language?: string

    @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsISO8601({ strict: true })
    date?: string;
}