import { ApiProperty } from "@nestjs/swagger";
import { IsNotEmpty, IsString, MaxLength } from "class-validator";

export class RefreshDto {
    @ApiProperty({ description: 'The refreshToken from login, register or the last refresh', maxLength: 200 })
    @IsString() @IsNotEmpty() @MaxLength(200)
    refreshToken!: string;
}
