import { ArrayNotEmpty, ArrayUnique, IsArray, IsEmail, IsString, Length } from "class-validator";

export class RegisterDto {
    @IsString() @Length(2, 50)
    name!: string;

    @IsEmail()
    email!: string;

    @IsString() @Length(8, 72)
    password!: string;

    @IsArray() @ArrayNotEmpty() @ArrayUnique() @IsString({ each: true })
    interests!: string[];
}