import { Body, Controller, Post } from '@nestjs/common';
import { AuthService } from '../../application/auth/auth.service.js';
import { RegisterDto } from './dto/register.dto.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  async register(@Body() dto: RegisterDto) {
    const user = await this.auth.register(dto.email, dto.password);
    return { id: user.id, email: user.email.value, role: user.role, createdAt: user.createdAt };
  }
}
