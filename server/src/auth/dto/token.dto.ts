import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class TokenDto {
    @ApiProperty({ description: 'The token from the link in the email', maxLength: 200 })
    @IsString() @IsNotEmpty() @MaxLength(200)
    token: string;
}
