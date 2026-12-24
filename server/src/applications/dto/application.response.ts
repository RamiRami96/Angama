import { ApiProperty } from '@nestjs/swagger';

export class ApplicationResponse {
    @ApiProperty() id!: string;
    @ApiProperty() userId!: string;
    @ApiProperty() clubId!: string;
    @ApiProperty({ example: 'Please let me in' }) message!: string;
    @ApiProperty({ enum: ['pending', 'approved', 'declined'] }) status!: string;
    @ApiProperty({ format: 'date-time' }) createdAt!: string;
    @ApiProperty({ type: String, format: 'date-time', nullable: true }) reviewedAt!: string | null;
}

export class RequesterResponse {
    @ApiProperty() id!: string;
    @ApiProperty({ example: 'Guesty' }) name!: string;
    @ApiProperty({ type: [String], example: ['English'] }) interests!: string[];
}

export class RequestItemResponse {
    @ApiProperty({ description: 'Application id: use it in PATCH /v1/requests/{id}' }) id!: string;
    @ApiProperty() clubId!: string;
    @ApiProperty({ example: 'Please let me in' }) message!: string;
    @ApiProperty({ type: RequesterResponse }) user!: RequesterResponse;
}

export class RequestsPageResponse {
    @ApiProperty({ type: [RequestItemResponse] }) items!: RequestItemResponse[];
    @ApiProperty({ type: String, nullable: true, description: 'Send it as cursor to get the next page. Null on the last page' }) nextCursor!: string | null;
    @ApiProperty({ description: 'Number of pending requests in all pages' }) total!: number;
}
