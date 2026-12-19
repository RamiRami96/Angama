import { ApiProperty } from "@nestjs/swagger";
import { ArrayNotEmpty, ArrayUnique, IsArray, IsEmail, IsString, Length } from "class-validator";

export class RegisterDto {
    @ApiProperty({ example: 'Dana', minLength: 2, maxLength: 50 })
    @IsString() @Length(2, 50)
    name!: string;

    @ApiProperty({ example: 'dana@example.com', description: 'Saved in lower case' })
    @IsEmail()
    email!: string;

    @ApiProperty({ example: 'password123', minLength: 8, maxLength: 72 })
    @IsString() @Length(8, 72)
    password!: string;

    @ApiProperty({ type: [String], example: ['English', 'Debate'], description: 'Names of interests. Names that do not exist are ignored' })
    @IsArray() @ArrayNotEmpty() @ArrayUnique() @IsString({ each: true })
    interests!: string[];
}
