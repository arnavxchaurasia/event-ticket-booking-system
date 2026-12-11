import { ExceptionFilter, Catch, ArgumentsHost, HttpStatus, HttpException } from '@nestjs/common';
import { DomainError } from '../../../domain/errors/domain-error.js';
import { EmailTakenError } from '../../../domain/errors/email-taken.error.js';
import { InvalidPasswordError } from '../../../domain/errors/invalid-password.error.js';
import { InvalidCredentialsError } from '../../../domain/errors/invalid-credentials.error.js';
import { InvalidEmailError } from '../../../domain/errors/invalid-email.error.js';
import { InvalidEventCodeError } from '../../../domain/errors/invalid-event-code.error.js';
import { InvalidMoneyError } from '../../../domain/errors/invalid-money.error.js';
import { InvalidTicketQuantityError } from '../../../domain/errors/invalid-ticket-quantity.error.js';
import { EventCodeTakenError } from '../../../domain/errors/event-code-taken.error.js';
import { EventNotFoundError } from '../../../domain/errors/event-not-found.error.js';
import { EventHasBookingsError } from '../../../domain/errors/event-has-bookings.error.js';
import { EventStartsInPastError } from '../../../domain/errors/event-starts-in-past.error.js';
import { InsufficientSeatsError } from '../../../domain/errors/insufficient-seats.error.js';
import { BookingNotFoundError } from '../../../domain/errors/booking-not-found.error.js';
import { NotBookingOwnerError } from '../../../domain/errors/not-booking-owner.error.js';
import { BookingAlreadyCancelledError } from '../../../domain/errors/booking-already-cancelled.error.js';
import { CannotCancelAfterStartError } from '../../../domain/errors/cannot-cancel-after-start.error.js';
import { EventAlreadyStartedError } from '../../../domain/errors/event-already-started.error.js';

const MAP: Array<{ type: new (...a: any[]) => DomainError; status: number; code: string }> = [
  { type: EmailTakenError, status: HttpStatus.CONFLICT, code: 'EMAIL_TAKEN' },
  { type: InvalidPasswordError, status: HttpStatus.BAD_REQUEST, code: 'VALIDATION_ERROR' },
  { type: InvalidEmailError, status: HttpStatus.BAD_REQUEST, code: 'VALIDATION_ERROR' },
  { type: InvalidEventCodeError, status: HttpStatus.BAD_REQUEST, code: 'VALIDATION_ERROR' },
  { type: InvalidMoneyError, status: HttpStatus.BAD_REQUEST, code: 'VALIDATION_ERROR' },
  { type: InvalidTicketQuantityError, status: HttpStatus.BAD_REQUEST, code: 'VALIDATION_ERROR' },
  { type: InvalidCredentialsError, status: HttpStatus.UNAUTHORIZED, code: 'UNAUTHORIZED' },
  { type: EventCodeTakenError, status: HttpStatus.CONFLICT, code: 'EVENT_CODE_TAKEN' },
  { type: EventNotFoundError, status: HttpStatus.NOT_FOUND, code: 'EVENT_NOT_FOUND' },
  { type: EventHasBookingsError, status: HttpStatus.CONFLICT, code: 'EVENT_HAS_BOOKINGS' },
  { type: EventStartsInPastError, status: HttpStatus.BAD_REQUEST, code: 'VALIDATION_ERROR' },
  { type: InsufficientSeatsError, status: HttpStatus.CONFLICT, code: 'INSUFFICIENT_SEATS' },
  { type: BookingNotFoundError, status: HttpStatus.NOT_FOUND, code: 'BOOKING_NOT_FOUND' },
  { type: NotBookingOwnerError, status: HttpStatus.FORBIDDEN, code: 'FORBIDDEN' },
  { type: BookingAlreadyCancelledError, status: HttpStatus.CONFLICT, code: 'BOOKING_ALREADY_CANCELLED' },
  { type: CannotCancelAfterStartError, status: HttpStatus.UNPROCESSABLE_ENTITY, code: 'EVENT_ALREADY_STARTED' },
  { type: EventAlreadyStartedError, status: HttpStatus.UNPROCESSABLE_ENTITY, code: 'EVENT_ALREADY_STARTED' },
];

@Catch(DomainError, HttpException)
export class DomainExceptionFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();
    if (error instanceof HttpException) {
      const status = error.getStatus();
      const code =
        status === HttpStatus.UNAUTHORIZED
          ? 'UNAUTHORIZED'
          : status === HttpStatus.FORBIDDEN
            ? 'FORBIDDEN'
            : status === HttpStatus.BAD_REQUEST
              ? 'VALIDATION_ERROR'
              : status === HttpStatus.NOT_FOUND
                ? 'NOT_FOUND'
                : 'ERROR';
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
