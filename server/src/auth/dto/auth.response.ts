import { ApiProperty } from '@nestjs/swagger';

export class TokenPairResponse {
    @ApiProperty({ description: 'Access token (JWT). Send it as "Authorization: Bearer <token>"' })
    token!: string;

    @ApiProperty({ description: 'Single-use token for POST /v1/auth/refresh' })
    refreshToken!: string;
}

export class AuthUserResponse {
    @ApiProperty() id!: string;
    @ApiProperty({ example: 'Dana' }) name!: string;
    @ApiProperty({ example: 'dana@example.com' }) email!: string;
    @ApiProperty({ example: '' }) city!: string;
    @ApiProperty({ type: String, nullable: true }) avatarUrl!: string | null;
    @ApiProperty({ type: [String], example: ['English', 'Debate'] }) interests!: string[];
    @ApiProperty({ enum: ['user', 'organizer'] }) role!: string;
    @ApiProperty({ type: String, nullable: true, description: 'Id of the club the user hosts, if any' }) hostedClubId!: string | null;
}

export class AuthResponse extends TokenPairResponse {
    @ApiProperty({ type: AuthUserResponse })
    user!: AuthUserResponse;
}
