import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Length, MaxLength } from 'class-validator';

export class ResetPasswordDto {
    @ApiProperty({ description: 'The token from the link in the email', maxLength: 200 })
    @IsString() @IsNotEmpty() @MaxLength(200)
    token!: string;

    @ApiProperty({ example: 'new-password123', minLength: 8, maxLength: 72 })
    @IsString() @Length(8, 72)
    password: string;
}
