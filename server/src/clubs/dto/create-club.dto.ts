import { ApiProperty } from "@nestjs/swagger";
import { ArrayUnique, IsArray, IsIn, IsInt, IsISO8601, IsNotEmpty, IsString, Matches, Max, Min } from "class-validator";

const INT_MAX = 2_147_483_647; // the largest INTEGER in PostgreSQL
// ISO 8601 also has forms that new Date() cannot read, such as 2030-W01-1 or 2030-01-15T18
const JS_DATE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/i;

export class CreateClubDto {
    @ApiProperty({ example: 'Zebra' })
    @IsString() @IsNotEmpty()
    title!: string;

    @ApiProperty({ example: 'Practice English together' })
    @IsString() @IsNotEmpty()
    description!: string;

    @ApiProperty({ enum: ['speaking', 'game'] })
    @IsIn(['speaking', 'game'])
    type!: 'speaking' | 'game';

    @ApiProperty({ example: '2030-01-15T18:00:00.000Z', description: 'ISO 8601 date and time, in the future' })
    @Matches(JS_DATE, { message: 'startsAt must be a valid ISO 8601 date string' }) @IsISO8601({ strict: true })
    startsAt!: string;

    @ApiProperty({ example: 60, minimum: 1, description: 'Length in minutes' })
    @IsInt() @Min(1) @Max(INT_MAX)
    durationMin!: number;

    @ApiProperty({ example: 6, minimum: 1 })
    @IsInt() @Min(1) @Max(INT_MAX)
    seatsTotal!: number;

    @ApiProperty({ example: 'English' })
    @IsString() @IsNotEmpty()
    language!: string;

    @ApiProperty({ example: 'Online' })
    @IsString() @IsNotEmpty()
    place!: string;

    @ApiProperty({ type: [String], example: ['English'], description: 'Names of interests. Names that do not exist are ignored' })
    @IsArray() @ArrayUnique() @IsString({ each: true })
    interests!: string[];
}
