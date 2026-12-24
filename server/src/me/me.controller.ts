import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBearerAuth, ApiBody, ApiConflictResponse, ApiConsumes, ApiForbiddenResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiQuery, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { AuthGuard } from '../auth/auth.guard.js';
import { MeService } from './me.service.js';
import { PushService } from '../push/push.service.js';
import { RegisterPushTokenDto } from './dto/register-push-token.dto.js';
import { DeleteAccountDto } from './dto/delete-account.dto.js';
import { UpdateMeDto } from './dto/update-me.dto.js';
import { FileInterceptor } from '@nestjs/platform-express';
import { AvatarFile } from './me.model.js';
import { GoingPageResponse, MeResponse, MyApplicationResponse, NotificationsResponse } from './dto/me.response.js';
import { ErrorResponse } from '../common/error.response.js';

@ApiTags('Me')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid access token', type: ErrorResponse })
@UseGuards(AuthGuard)
@Controller('me')
export class MeController {
    constructor(
        private readonly meService: MeService,
        private readonly push: PushService,
    ) {}

    @Get()
    @ApiOperation({ summary: 'Get your profile' })
    @ApiOkResponse({ type: MeResponse })
    findMe(@Req() req: { userId: string }) {
        return this.meService.findMe(req.userId)
    }

    @Delete()
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Delete your account', description: 'Needs your password. Removes you and everything of yours: your club with its requests, your own requests, notifications, phones and photo. It cannot be undone.' })
    @ApiNoContentResponse()
    @ApiForbiddenResponse({ description: 'Wrong password', type: ErrorResponse })
    remove(@Body() dto: DeleteAccountDto, @Req() req: { userId: string }) {
        return this.meService.remove(req.userId, dto.password)
    }

    @Patch()
    @ApiOperation({ summary: 'Update your profile', description: 'Replaces name, email, city and the whole list of interests.' })
    @ApiOkResponse({ type: MeResponse })
    @ApiBadRequestResponse({ description: 'The body is not valid', type: ErrorResponse })
    @ApiConflictResponse({ description: 'This email belongs to another account', type: ErrorResponse })
    update(@Body() dto: UpdateMeDto, @Req() req: { userId: string }) {
        return this.meService.update(req.userId, dto)
    }

    @Get('applications')
    @ApiOperation({ summary: 'List your applications', description: 'All statuses, newest first, each with its club.' })
    @ApiOkResponse({ type: [MyApplicationResponse] })
    findApplications(@Req() req: { userId: string }) {
        return this.meService.findAllApplications(req.userId)
    }

    @Get('going')
    @ApiOperation({ summary: 'List clubs you are approved for', description: 'Ordered by start time, 5 per page.' })
    @ApiQuery({ name: 'cursor', required: false, description: 'nextCursor of the previous page. Leave it out for the first page' })
    @ApiOkResponse({ type: GoingPageResponse })
    @ApiBadRequestResponse({ description: 'The cursor is not valid', type: ErrorResponse })
    findGoing(@Query('cursor') cursor: string | undefined, @Req() req: { userId: string}) {
        return this.meService.findGoing(req.userId, cursor)
    }

    @Get('notifications')
    @ApiOperation({ summary: 'List your notifications', description: 'Hosts get one for every new request, guests get one when a request is approved or declined.' })
    @ApiOkResponse({ type: NotificationsResponse })
    findNotifications(@Req() req: { userId: string }) {
        return this.meService.findNotifications(req.userId)
    }

    @Post('notifications/read')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Mark all your notifications as read' })
    @ApiNoContentResponse()
    readNotifications(@Req() req: { userId: string }) {
        return this.meService.readNotifications(req.userId)
    }

    @Post('push-token')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Save this phone for push notifications', description: 'Call it after every login. A token that belonged to another account moves to yours.' })
    @ApiNoContentResponse()
    @ApiBadRequestResponse({ description: 'Not an Expo push token', type: ErrorResponse })
    registerPushToken(@Body() dto: RegisterPushTokenDto, @Req() req: { userId: string }) {
        return this.push.register(req.userId, dto.token)
    }

    @Delete('push-token/:token')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Forget this phone', description: 'Call it on logout so the next person on this phone does not get your pushes. Only removes a token that is yours.' })
    @ApiNoContentResponse()
    forgetPushToken(@Param('token') token: string, @Req() req: { userId: string }) {
        return this.push.forget(req.userId, token)
    }

    @Post('avatar')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
    @ApiOperation({ summary: 'Upload your photo', description: 'JPEG, PNG or WebP, up to 5 MB. The picture is stored in S3-compatible storage and its address is the avatarUrl in your profile.' })
    @ApiConsumes('multipart/form-data')
    @ApiBody({ schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary' } } } })
    @ApiOkResponse({ type: MeResponse })
    @ApiBadRequestResponse({ description: 'No file, or not a JPEG, PNG or WebP picture', type: ErrorResponse })
    uploadAvatar(@UploadedFile() file: AvatarFile | undefined, @Req() req: { userId: string }) {
        return this.meService.uploadAvatar(req.userId, file)
    }
}
