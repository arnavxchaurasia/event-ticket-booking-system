export interface TokenPayload { sub: string; role: string; }
export interface TokenSigner { sign(payload: TokenPayload): string; }
