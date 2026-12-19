import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBadRequestResponse, ApiConflictResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags, ApiTooManyRequestsResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { RegisterDto } from './dto/register.dto.js';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RefreshDto } from './dto/refresh.dto.js';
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
}
