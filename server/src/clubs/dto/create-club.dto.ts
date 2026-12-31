import { ApiProperty } from "@nestjs/swagger";
import { ArrayUnique, IsArray, IsIn, IsInt, IsISO8601, IsString, Length, Matches, Max, Min, MinLength } from "class-validator";
import {
    CLUB_TYPES, DESCRIPTION_MAX, DESCRIPTION_MIN, DURATIONS, LANGUAGES, PLACE_MIN, SEATS_MAX, SEATS_MIN, TITLE_MAX, TITLE_MIN,
} from "../club-rules.js";

// ISO 8601 also has forms that new Date() cannot read, such as 2030-W01-1 or 2030-01-15T18
const JS_DATE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/i;

export class CreateClubDto {
    @ApiProperty({ example: 'Zebra', minLength: TITLE_MIN, maxLength: TITLE_MAX })
    @IsString() @Length(TITLE_MIN, TITLE_MAX)
    title!: string;

    @ApiProperty({ example: 'Practice English together', minLength: DESCRIPTION_MIN, maxLength: DESCRIPTION_MAX })
    @IsString() @Length(DESCRIPTION_MIN, DESCRIPTION_MAX)
    description!: string;

    @ApiProperty({ enum: CLUB_TYPES })
    @IsIn(CLUB_TYPES)
    type!: (typeof CLUB_TYPES)[number];

    @ApiProperty({ example: '2030-01-15T18:00:00.000Z', description: 'ISO 8601 date and time, in the future' })
    @Matches(JS_DATE, { message: 'startsAt must be a valid ISO 8601 date string' }) @IsISO8601({ strict: true })
    startsAt!: string;

    @ApiProperty({ example: 60, enum: DURATIONS, description: 'Length in minutes' })
    @IsIn(DURATIONS)
    durationMin!: number;

    @ApiProperty({ example: 6, minimum: SEATS_MIN, maximum: SEATS_MAX })
    @IsInt() @Min(SEATS_MIN) @Max(SEATS_MAX)
    seatsTotal!: number;

    @ApiProperty({ example: 'English', enum: LANGUAGES })
    @IsIn(LANGUAGES)
    language!: string;

    @ApiProperty({ example: 'Online', minLength: PLACE_MIN })
    @IsString() @MinLength(PLACE_MIN)
    place!: string;

    @ApiProperty({ type: [String], example: ['English'], description: 'Names of interests. Names that do not exist are ignored' })
    @IsArray() @ArrayUnique() @IsString({ each: true })
    interests!: string[];
}
