import { Body, Controller, Post } from '@nestjs/common';
import { registerSchema, type RegisterDto } from '@dating/shared';
import { Public } from '../common/decorators/public.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AuthService } from './auth.service';

/** /api/auth — реєстрація з OTP, вхід, вихід (UC-01, UC-02, UC-13; FR-2…FR-5). */
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /** UC-01: POST /api/auth/register → 201 { email }; на пошту надходить OTP-код. */
  @Public()
  @Post('register')
  register(@Body(new ZodValidationPipe(registerSchema)) dto: RegisterDto) {
    return this.authService.register(dto);
  }
}
