import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import type { StringValue } from 'ms';
import { AuthController } from '../interface/http/auth.controller.js';
import { AuthService } from '../application/auth/auth.service.js';
import { PrismaUserRepository } from '../infrastructure/persistence/prisma-user.repository.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { Argon2PasswordHasher } from '../infrastructure/security/argon2-password-hasher.js';
import { JwtTokenSigner } from '../infrastructure/security/jwt-token-signer.js';
import { UuidIdGenerator } from '../infrastructure/security/uuid-id-generator.js';
import { SystemClock } from '../infrastructure/clock/system-clock.js';

@Module({
  imports: [
    PrismaModule,
    JwtModule.register({
      secret: process.env.JWT_SECRET,
      signOptions: { expiresIn: (process.env.JWT_EXPIRES_IN ?? '1h') as StringValue },
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    { provide: 'UserRepository', useClass: PrismaUserRepository },
    { provide: 'PasswordHasher', useClass: Argon2PasswordHasher },
    { provide: 'TokenSigner', useClass: JwtTokenSigner },
    { provide: 'IdGenerator', useClass: UuidIdGenerator },
    { provide: 'Clock', useClass: SystemClock },
  ],
  exports: [AuthService],
})
export class AuthModule {}
