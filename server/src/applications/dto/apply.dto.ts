import { IsString, MaxLength } from "class-validator";

export class ApplyDto {
    @IsString() @MaxLength(500) message: string;
}