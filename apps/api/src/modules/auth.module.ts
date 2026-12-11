import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import type { StringValue } from 'ms';
import { AuthController } from '../interface/http/auth.controller.js';
import { AuthService } from '../application/auth/auth.service.js';
import { PrismaUserRepository } from '../infrastructure/persistence/prisma-user.repository.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { Argon2PasswordHasher } from '../infrastructure/security/argon2-password-hasher.js';
import { JwtTokenSigner } from '../infrastructure/security/jwt-token-signer.js';
import { UuidIdGenerator } from '../infrastructure/security/uuid-id-generator.js';
import { SystemClock } from '../infrastructure/clock/system-clock.js';
import { JwtAuthGuard } from '../interface/http/guards/jwt-auth.guard.js';
import { RolesGuard } from '../interface/http/guards/roles.guard.js';

@Module({
  imports: [
    PrismaModule,
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: process.env.JWT_SECRET,
        signOptions: { expiresIn: (process.env.JWT_EXPIRES_IN ?? '1h') as StringValue },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    {
      provide: 'UserRepository',
      useFactory: (prisma: PrismaService) => new PrismaUserRepository(prisma),
      inject: [PrismaService],
    },
    { provide: 'PasswordHasher', useClass: Argon2PasswordHasher },
    { provide: 'TokenSigner', useClass: JwtTokenSigner },
    { provide: 'IdGenerator', useClass: UuidIdGenerator },
    { provide: 'Clock', useClass: SystemClock },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [AuthService],
})
export class AuthModule {}
