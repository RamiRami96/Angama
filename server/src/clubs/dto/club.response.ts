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

export class ClubWeekResponse {
    @ApiProperty({ example: '2026-12-21', description: 'Monday of the week, UTC' }) week!: string;
    @ApiProperty({ example: 5 }) applications!: number;
    @ApiProperty({ example: 3, description: 'Compared with the week before' }) change!: number;
    @ApiProperty({ example: 7, description: 'All applications since the club was created, up to this week' }) runningTotal!: number;
}

export class ClubStatsResponse {
    @ApiProperty({ example: 7 }) total!: number;
    @ApiProperty({ example: 4 }) pending!: number;
    @ApiProperty({ example: 2 }) approved!: number;
    @ApiProperty({ example: 1 }) declined!: number;
    @ApiProperty({ type: Number, nullable: true, example: 67, description: 'Percent of the answered requests. Null when none is answered yet' }) approvalRate!: number | null;
    @ApiProperty({ type: [ClubWeekResponse], description: 'The last 8 weeks, oldest first' }) weeks!: ClubWeekResponse[];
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
