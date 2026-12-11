import type { Booking } from '../entities/booking.js';

export interface BookingRepository {
  /** Atomic: conditional seat decrement + booking INSERT in one tx.
   *  Throws InsufficientSeatsError if the decrement affects 0 rows. */
  createWithSeatDecrement(booking: Booking): Promise<void>;

  /** Atomic: flip this booking to cancelled IFF still confirmed, then return
   *  its seats to the event — in one tx. Throws BookingAlreadyCancelledError
   *  if another tx already cancelled it (0 rows flipped) so seats return once. */
  cancelConfirmed(booking: Booking): Promise<void>;

  findById(id: string): Promise<Booking | null>;
  findByUser(userId: string): Promise<Booking[]>;
}
