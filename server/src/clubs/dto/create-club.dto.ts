import { ApiProperty } from "@nestjs/swagger";
import { ArrayUnique, IsArray, IsIn, IsInt, IsISO8601, IsNotEmpty, IsString, Min } from "class-validator";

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
    @IsISO8601()
    startsAt!: string;

    @ApiProperty({ example: 60, minimum: 1, description: 'Length in minutes' })
    @IsInt() @Min(1)
    durationMin!: number;

    @ApiProperty({ example: 6, minimum: 1 })
    @IsInt() @Min(1)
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
