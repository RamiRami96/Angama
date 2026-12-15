import { ArrayNotEmpty, ArrayUnique, IsArray, IsEmail, IsString, Length, MaxLength } from "class-validator";

export class UpdateMeDto {
    @IsString() @Length(2, 50)
    name: string;

    @IsEmail()
    email: string;

    @IsString() @MaxLength(50)
    city: string;

    @IsArray() @ArrayNotEmpty() @ArrayUnique() @IsString({ each: true })
    interests: string[];
}