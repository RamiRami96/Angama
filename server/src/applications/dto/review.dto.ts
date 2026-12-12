import { IsIn } from "class-validator";

export class ReviewDto {
    @IsIn(['approved', 'declined']) status: 'approved' | 'declinded';
}