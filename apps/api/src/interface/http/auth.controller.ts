import { Body, Controller, Post } from '@nestjs/common';
import { AuthService } from '../../application/auth/auth.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  async register(@Body() dto: RegisterDto) {
    const user = await this.auth.register(dto.email, dto.password);
    return { id: user.id, email: user.email.value, role: user.role, createdAt: user.createdAt };
  }

  @Post('login')
  async login(@Body() dto: LoginDto) {
    const { accessToken, user } = await this.auth.login(dto.email, dto.password);
    return { accessToken, user: { id: user.id, email: user.email.value, role: user.role, createdAt: user.createdAt } };
  }
}
