import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { TokenSigner, TokenPayload } from '../../domain/ports/token-signer.js';

@Injectable()
export class JwtTokenSigner implements TokenSigner {
  constructor(private readonly jwt: JwtService) {}
  sign(payload: TokenPayload): string { return this.jwt.sign(payload); }
}
