import { ExceptionFilter, Catch, ArgumentsHost, HttpStatus, HttpException } from '@nestjs/common';
import { DomainError } from '../../../domain/errors/domain-error.js';
import { EmailTakenError } from '../../../domain/errors/email-taken.error.js';
import { InvalidPasswordError } from '../../../domain/errors/invalid-password.error.js';
import { InvalidCredentialsError } from '../../../domain/errors/invalid-credentials.error.js';
import { InvalidEmailError } from '../../../domain/errors/invalid-email.error.js';

const MAP: Array<{ type: new (...a: any[]) => DomainError; status: number; code: string }> = [
  { type: EmailTakenError, status: HttpStatus.CONFLICT, code: 'EMAIL_TAKEN' },
  { type: InvalidPasswordError, status: HttpStatus.BAD_REQUEST, code: 'VALIDATION_ERROR' },
  { type: InvalidEmailError, status: HttpStatus.BAD_REQUEST, code: 'VALIDATION_ERROR' },
  { type: InvalidCredentialsError, status: HttpStatus.UNAUTHORIZED, code: 'UNAUTHORIZED' },
];

@Catch(DomainError, HttpException)
export class DomainExceptionFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();
    if (error instanceof HttpException) {
      const status = error.getStatus();
      const code = status === HttpStatus.UNAUTHORIZED ? 'UNAUTHORIZED' : status === HttpStatus.FORBIDDEN ? 'FORBIDDEN' : 'ERROR';
      res.status(status).json({ error: { code, message: error.message } });
      return;
    }
    const domainError = error as DomainError;
    const match = MAP.find((m) => domainError instanceof m.type);
    const status = match?.status ?? HttpStatus.UNPROCESSABLE_ENTITY;
    const code = match?.code ?? 'DOMAIN_ERROR';
    res.status(status).json({ error: { code, message: domainError.message } });
  }
}
