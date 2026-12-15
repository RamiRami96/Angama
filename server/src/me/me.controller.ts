import { Body, Controller, Get, Patch, Post, Query, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.js';
import { MeService } from './me.service.js';
import { UpdateMeDto } from './dto/update-me.dto.js';
import { FileInterceptor } from '@nestjs/platform-express';
import { AvatarFile } from './me.model.js';

@UseGuards(AuthGuard)
@Controller('me')
export class MeController {
    constructor(private readonly meService: MeService) {}

    @Get()
    findMe(@Req() req: { userId: string }) {
        return this.meService.findMe(req.userId)
    }

    @Patch()
    update(@Body() dto: UpdateMeDto, @Req() req: { userId: string }) {
        return this.meService.update(req.userId, dto)
    }

    @Get('applications')
    findApplications(@Req() req: { userId: string }) {
        return this.meService.findAllApplications(req.userId)
    }

    @Get('going')
    findGoing(@Query('page') page: string | undefined, @Req() req: { userId: string}) {
        return this.meService.findGoing(req.userId, page)
    }

    @Post('avatar')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
    uploadAvatar(@UploadedFile() file: AvatarFile | undefined, @Req() req: { userId: string }) {
        return this.meService.uploadAvatar(req.userId, file)
    }
}
