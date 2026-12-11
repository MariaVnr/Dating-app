import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  loginSchema,
  registerSchema,
  type LoginDto,
  resendOtpSchema,
  verifyOtpSchema,
  type RegisterDto,
  type ResendOtpDto,
  type VerifyOtpDto,
} from '@dating/shared';
import { CurrentUser, type JwtPayload } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AuthService } from './auth.service';

/** /api/auth — реєстрація з OTP, вхід, вихід (UC-01, UC-02, UC-13; FR-2…FR-5). */
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /** UC-01: POST /api/auth/register -> 201 { email }; на пошту надходить OTP-код. */
  @Public()
  @Post('register')
  register(@Body(new ZodValidationPipe(registerSchema)) dto: RegisterDto) {
    return this.authService.register(dto);
  }

  /** UC-01: POST /api/auth/verify-otp { email, code } -> 200 { accessToken }; акаунт стає ACTIVE. */
  @Public()
  @Post('verify-otp')
  @HttpCode(HttpStatus.OK) // за замовчуванням Nest повертає на POST 201, але тут нічого не створюється
  verifyOtp(@Body(new ZodValidationPipe(verifyOtpSchema)) dto: VerifyOtpDto) {
    return this.authService.verifyOtp(dto);
  }

  /** UC-01: POST /api/auth/resend-otp { email } -> 200 { email }; новий код, якщо акаунт ще PENDING. */
  @Public()
  @Post('resend-otp')
  @HttpCode(HttpStatus.OK)
  resendOtp(@Body(new ZodValidationPipe(resendOtpSchema)) dto: ResendOtpDto) {
    return this.authService.resendOtp(dto);
  }

  /** UC-02: POST /api/auth/login { email, password } -> 200 { accessToken }. */
  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body(new ZodValidationPipe(loginSchema)) dto: LoginDto) {
    return this.authService.login(dto);
  }

  /** GET /api/auth/me -> дані поточного користувача. Без @Public: потрібен дійсний токен. */
  @Get('me')
  me(@CurrentUser() user: JwtPayload) {
    return this.authService.me(user.sub);
  }

  /** UC-13: POST /api/auth/logout -> 204; анулює всі токени користувача. */
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT) // 204 — успіх без тіла відповіді
  logout(@CurrentUser() user: JwtPayload) {
    return this.authService.logout(user.sub);
  }
}
