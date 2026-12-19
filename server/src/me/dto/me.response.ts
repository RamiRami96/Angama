import { ApiProperty } from '@nestjs/swagger';
import { ClubResponse } from '../../clubs/dto/club.response.js';

export class MeResponse {
    @ApiProperty() id: string;
    @ApiProperty({ example: 'Dana' }) name: string;
    @ApiProperty({ example: 'dana@example.com' }) email: string;
    @ApiProperty({ example: 'Berlin' }) city: string;
    @ApiProperty({ type: String, nullable: true, example: 'https://files.example.com/avatars/3f2c.jpg' }) avatarUrl: string | null;
    @ApiProperty({ type: [String], example: ['English', 'Debate'] }) interests: string[];
    @ApiProperty({ type: String, nullable: true, description: 'Id of the club the user hosts, if any' }) hostedClubId: string | null;
    @ApiProperty({ enum: ['user', 'organizer'] }) role: string;
    @ApiProperty({ description: 'False until the email is confirmed. Changing the email makes it false again' }) emailVerified: boolean;
}

export class MyApplicationResponse {
    @ApiProperty({ description: 'Application id' }) id: string;
    @ApiProperty({ enum: ['pending', 'approved', 'declined'] }) status: string;
    @ApiProperty({ example: 'Please let me in' }) message: string;
    @ApiProperty({ type: ClubResponse }) club: ClubResponse;
}

export class GoingPageResponse {
    @ApiProperty({ type: [ClubResponse] }) items: ClubResponse[];
    @ApiProperty({ type: Number, nullable: true, description: 'Number of the next page, or null on the last page' }) nextPage: number | null;
    @ApiProperty({ description: 'Number of clubs in all pages' }) total: number;
}
