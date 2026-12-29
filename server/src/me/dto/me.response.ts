import { ApiProperty } from '@nestjs/swagger';
import { ClubResponse } from '../../clubs/dto/club.response.js';

export class MeResponse {
    @ApiProperty() id: string;
    @ApiProperty({ example: 'Dana' }) name: string;
    @ApiProperty({ type: String, nullable: true, example: 'dana@example.com', description: 'Null for a Telegram user' }) email: string | null;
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

export class NotificationResponse {
    @ApiProperty() id: string;
    @ApiProperty({ enum: ['request_received', 'request_approved', 'request_declined'] }) type: string;
    @ApiProperty({ example: { requestId: '3f2c', clubId: '9a1b', clubTitle: 'English Speaking Club' } }) data: { requestId: string; clubId: string; clubTitle: string };
    @ApiProperty() read: boolean;
    @ApiProperty() createdAt: Date;
}

export class NotificationsResponse {
    @ApiProperty({ type: [NotificationResponse], description: 'The latest 50, newest first' }) items: NotificationResponse[];
    @ApiProperty({ description: 'How many notifications are still unread, in total' }) unread: number;
}

export class GoingPageResponse {
    @ApiProperty({ type: [ClubResponse] }) items: ClubResponse[];
    @ApiProperty({ type: String, nullable: true, description: 'Send it as cursor to get the next page. Null on the last page' }) nextCursor: string | null;
    @ApiProperty({ description: 'Number of clubs in all pages' }) total: number;
}
