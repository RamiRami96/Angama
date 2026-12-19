import { ApiProperty } from "@nestjs/swagger";
import { IsString, MaxLength } from "class-validator";

export class ApplyDto {
    @ApiProperty({ example: 'Please let me in', maxLength: 500, description: 'A note for the host' })
    @IsString() @MaxLength(500)
    message: string;
}
