import { Body, Controller, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBearerAuth, ApiConflictResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags, ApiTooManyRequestsResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { RegisterDto } from './dto/register.dto.js';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RefreshDto } from './dto/refresh.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { TokenDto } from './dto/token.dto.js';
import { AuthGuard } from './auth.guard.js';
import { AuthResponse, TokenPairResponse } from './dto/auth.response.js';
import { ErrorResponse } from '../common/error.response.js';

const STRICT_LIMIT = { default: { limit: 5, ttl: 60_000 } };

@ApiTags('Auth')
@ApiBadRequestResponse({ description: 'The body is not valid', type: ErrorResponse })
@Controller('auth')
export class AuthController {
    constructor(private readonly authService: AuthService) {}

    @Post('register')
    @Throttle(STRICT_LIMIT)
    @HttpCode(200)
    @ApiOperation({ summary: 'Create an account', description: 'Returns the same tokens as login, so the user is logged in right away.' })
    @ApiOkResponse({ type: AuthResponse })
    @ApiConflictResponse({ description: 'This email is already registered', type: ErrorResponse })
    @ApiTooManyRequestsResponse({ description: 'More than 5 requests a minute from this IP address', type: ErrorResponse })
    register(@Body() dto: RegisterDto) {
        return this.authService.register(dto)
    }

    @Post('login')
    @Throttle(STRICT_LIMIT)
    @HttpCode(200)
    @ApiOperation({ summary: 'Log in with email and password' })
    @ApiOkResponse({ type: AuthResponse })
    @ApiUnauthorizedResponse({ description: 'Wrong email or password', type: ErrorResponse })
    @ApiTooManyRequestsResponse({ description: 'More than 5 requests a minute from this IP address', type: ErrorResponse })
    login(@Body() dto: LoginDto) {
        return this.authService.login(dto)
    }

    @Post('refresh')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Swap a refresh token for a new pair of tokens',
        description: 'A refresh token works once. Sending a used token again closes all sessions of that user.',
    })
    @ApiOkResponse({ type: TokenPairResponse })
    @ApiUnauthorizedResponse({ description: 'The refresh token is unknown, expired or already used', type: ErrorResponse })
    refresh(@Body() dto: RefreshDto) {
        return this.authService.refresh(dto)
    }

    @Post('logout')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'End the session of a refresh token', description: 'Always answers 204, also for an unknown token.' })
    @ApiNoContentResponse({ description: 'Logged out' })
    logout(@Body() dto: RefreshDto) {
        return this.authService.logout(dto)
    }

    @Post('verify-email')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Confirm an email with the token from the link', description: 'A token works once and for 24 hours.' })
    @ApiNoContentResponse({ description: 'Email confirmed' })
    @ApiBadRequestResponse({ description: 'The token is unknown, used or expired', type: ErrorResponse })
    verifyEmail(@Body() dto: TokenDto) {
        return this.authService.verifyEmail(dto)
    }

    @Post('resend-verification')
    @Throttle(STRICT_LIMIT)
    @UseGuards(AuthGuard)
    @ApiBearerAuth()
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Send the confirmation email again' })
    @ApiNoContentResponse({ description: 'Email sent' })
    @ApiUnauthorizedResponse({ description: 'Missing or invalid access token', type: ErrorResponse })
    @ApiTooManyRequestsResponse({ description: 'More than 5 requests a minute from this IP address', type: ErrorResponse })
    resendVerification(@Req() req: { userId: string }) {
        return this.authService.resendVerification(req.userId)
    }

    @Post('forgot-password')
    @Throttle(STRICT_LIMIT)
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Email a link to choose a new password', description: 'Always answers 204, also for an unknown email, so nobody can find out who is registered. The link works once and for 1 hour.' })
    @ApiNoContentResponse({ description: 'If the email is registered, a link was sent' })
    @ApiTooManyRequestsResponse({ description: 'More than 5 requests a minute from this IP address', type: ErrorResponse })
    forgotPassword(@Body() dto: ForgotPasswordDto) {
        return this.authService.forgotPassword(dto)
    }

    @Post('reset-password')
    @Throttle(STRICT_LIMIT)
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Choose a new password with the token from the email', description: 'Also logs the user out everywhere: all refresh tokens stop working.' })
    @ApiNoContentResponse({ description: 'Password changed' })
    @ApiBadRequestResponse({ description: 'The token is unknown, used or expired, or the password is not valid', type: ErrorResponse })
    @ApiTooManyRequestsResponse({ description: 'More than 5 requests a minute from this IP address', type: ErrorResponse })
    resetPassword(@Body() dto: ResetPasswordDto) {
        return this.authService.resetPassword(dto)
    }
}
