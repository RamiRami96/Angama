import { ApiProperty } from "@nestjs/swagger";
import { IsIn } from "class-validator";

export class ReviewDto {
    @ApiProperty({ enum: ['approved', 'declined'] })
    @IsIn(['approved', 'declined'])
    status: 'approved' | 'declined';
}
