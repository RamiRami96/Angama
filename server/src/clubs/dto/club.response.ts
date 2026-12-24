import { ApiProperty } from '@nestjs/swagger';

export class OrganizerResponse {
    @ApiProperty() id!: string;
    @ApiProperty({ example: 'Hosty' }) name!: string;
}

export class ClubResponse {
    @ApiProperty() id!: string;
    @ApiProperty({ enum: ['speaking', 'game'] }) type!: string;
    @ApiProperty({ example: 'Zebra' }) title!: string;
    @ApiProperty({ example: 'Practice English together' }) description!: string;
    @ApiProperty({ format: 'date-time' }) startsAt!: string;
    @ApiProperty({ example: 60 }) durationMin!: number;
    @ApiProperty({ example: 'Online' }) place!: string;
    @ApiProperty({ example: 'English' }) language!: string;
    @ApiProperty({ example: 'All levels' }) level!: string;
    @ApiProperty({ example: 6 }) seatsTotal!: number;
    @ApiProperty({ example: 2, description: 'Number of approved members' }) seatsTaken!: number;
    @ApiProperty({ type: [String], example: ['English'] }) interests!: string[];
    @ApiProperty({ enum: ['host', 'none', 'pending', 'approved', 'declined'], description: 'How the current user relates to this club' })
    myStatus!: string;
    @ApiProperty({ type: OrganizerResponse }) organizer!: OrganizerResponse;
}

export class ClubsPageResponse {
    @ApiProperty({ type: [ClubResponse] }) items!: ClubResponse[];
    @ApiProperty({ type: String, nullable: true, description: 'Send it as cursor to get the next page. Null on the last page' }) nextCursor!: string | null;
}

// The raw row returned by DELETE /v1/clubs/:id
export class DeletedClubResponse {
    @ApiProperty() id!: string;
    @ApiProperty() hostId!: string;
    @ApiProperty({ enum: ['speaking', 'game'] }) type!: string;
    @ApiProperty() title!: string;
    @ApiProperty() description!: string;
    @ApiProperty({ format: 'date-time' }) startsAt!: string;
    @ApiProperty() durationMin!: number;
    @ApiProperty() place!: string;
    @ApiProperty() language!: string;
    @ApiProperty() level!: string;
    @ApiProperty() seatsTotal!: number;
    @ApiProperty({ format: 'date-time' }) createdAt!: string;
}
