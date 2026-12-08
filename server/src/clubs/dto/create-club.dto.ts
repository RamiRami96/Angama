import { ArrayUnique, IsArray, IsIn, IsInt, IsISO8601, IsNotEmpty, IsString, Min } from "class-validator";

export class CreateClubDto {
    @IsString() @IsNotEmpty() title!: string;
    @IsString() @IsNotEmpty() description!: string;
    @IsIn(['speaking', 'game']) type!: 'speaking' | 'game';
    @IsISO8601() startsAt!: string;
    @IsInt() @Min(1) durationMin!: number;
    @IsInt() @Min(1) seatsTotal!: number;
    @IsString() @IsNotEmpty() language!: string;
    @IsString() @IsNotEmpty() place!: string;
    @IsArray() @ArrayUnique() @IsString({ each: true }) interests!: string[];
}