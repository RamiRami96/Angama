import { ApiProperty } from "@nestjs/swagger";
import { IsString, MaxLength } from "class-validator";
import { MESSAGE_MAX } from '../commands/apply-to-club.command.js';

export class ApplyDto {
    @ApiProperty({ example: 'Please let me in', maxLength: MESSAGE_MAX, description: 'A note for the host' })
    @IsString() @MaxLength(MESSAGE_MAX)
    message: string;
}
