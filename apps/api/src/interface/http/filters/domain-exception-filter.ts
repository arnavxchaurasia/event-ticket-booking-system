import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpStatus,
  HttpException,
  Logger,
} from '@nestjs/common';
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
import { SeatReleaseExceedsCapacityError } from '../../../domain/errors/seat-release-exceeds-capacity.error.js';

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
  { type: SeatReleaseExceedsCapacityError, status: HttpStatus.UNPROCESSABLE_ENTITY, code: 'SEAT_RELEASE_EXCEEDS_CAPACITY' },
];

const HTTP_CODE_MAP: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'VALIDATION_ERROR',
  [HttpStatus.UNAUTHORIZED]: 'UNAUTHORIZED',
  [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.TOO_MANY_REQUESTS]: 'TOO_MANY_REQUESTS',
};

function extractHttpMessage(error: HttpException): string {
  const response = error.getResponse();
  if (typeof response === 'string') return response;
  if (typeof response === 'object' && response !== null && 'message' in response) {
    const msg = (response as { message: unknown }).message;
    if (Array.isArray(msg)) return msg.join('; ');
    if (typeof msg === 'string') return msg;
  }
  return error.message;
}

@Catch()
export class DomainExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(DomainExceptionFilter.name);

  catch(error: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse();
    const req = ctx.getRequest();

    if (error instanceof DomainError) {
      const match = MAP.find((m) => error instanceof m.type);
      const status = match?.status ?? HttpStatus.UNPROCESSABLE_ENTITY;
      const code = match?.code ?? 'DOMAIN_ERROR';
      res.status(status).json({ error: { code, message: error.message } });
      return;
    }

    if (error instanceof HttpException) {
      const status = error.getStatus();
      const code = HTTP_CODE_MAP[status] ?? 'ERROR';
      res.status(status).json({ error: { code, message: extractHttpMessage(error) } });
      return;
    }

    const requestId = req?.id ?? req?.headers?.['x-request-id'];
    this.logger.error(
      { err: error, requestId },
      error instanceof Error ? error.message : 'Unexpected error',
    );
    res
      .status(HttpStatus.INTERNAL_SERVER_ERROR)
      .json({ error: { code: 'INTERNAL', message: 'Internal server error' } });
  }
}
