import { Injectable } from '@nestjs/common';
import argon2 from 'argon2';
import type { PasswordHasher } from '../../domain/ports/password-hasher.js';

@Injectable()
export class Argon2PasswordHasher implements PasswordHasher {
  hash(plain: string): Promise<string> { return argon2.hash(plain); }
  verify(plain: string, hash: string): Promise<boolean> { return argon2.verify(hash, plain); }
}
