import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { AuthService } from '../../application/auth/auth.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { Public } from './decorators/public.js';
import { CurrentUser } from './decorators/current-user.js';
import { Roles } from './decorators/roles.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  async register(@Body() dto: RegisterDto) {
    const user = await this.auth.register(dto.email, dto.password);
    return { id: user.id, email: user.email.value, role: user.role, createdAt: user.createdAt };
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginDto) {
    const { accessToken, user } = await this.auth.login(dto.email, dto.password);
    return { accessToken, user: { id: user.id, email: user.email.value, role: user.role, createdAt: user.createdAt } };
  }

  @Get('me')
  me(@CurrentUser() user: { id: string; role: string }) {
    return user;
  }

  @Get('admin')
  @Roles('admin')
  admin(@CurrentUser() user: { id: string; role: string }) {
    return user;
  }
}
