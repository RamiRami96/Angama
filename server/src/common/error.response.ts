import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ErrorResponse {
    @ApiProperty({ example: 404 })
    statusCode!: number;

    @ApiProperty({ example: 'Club not found', description: 'A text, or a list of texts for validation errors' })
    message!: string | string[];

    @ApiPropertyOptional({ example: 'Not Found' })
    error?: string;

    @ApiProperty({ example: '0b9f6a4e-6d51-4a43-9b44-3d3c6b9f5c11', description: 'Same value as the x-request-id header; quote it when reporting a problem' })
    requestId!: string;
}
