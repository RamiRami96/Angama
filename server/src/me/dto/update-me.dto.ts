import { ApiProperty } from "@nestjs/swagger";
import { ArrayNotEmpty, ArrayUnique, IsArray, IsEmail, IsString, Length, MaxLength } from "class-validator";

export class UpdateMeDto {
    @ApiProperty({ example: 'Dana', minLength: 2, maxLength: 50 })
    @IsString() @Length(2, 50)
    name: string;

    @ApiProperty({ example: 'dana@example.com' })
    @IsEmail()
    email: string;

    @ApiProperty({ example: 'Berlin', maxLength: 50 })
    @IsString() @MaxLength(50)
    city: string;

    @ApiProperty({ type: [String], example: ['English'], description: 'Replaces the whole list. Names that do not exist are ignored' })
    @IsArray() @ArrayNotEmpty() @ArrayUnique() @IsString({ each: true })
    interests: string[];
}
