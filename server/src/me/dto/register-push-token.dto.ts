import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';

export class RegisterPushTokenDto {
    @ApiProperty({ example: 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]', description: 'The token the Expo notifications library gives the phone' })
    @IsString() @Matches(/^Expo(nent)?PushToken\[[^\]]+\]$/)
    token: string;
}
