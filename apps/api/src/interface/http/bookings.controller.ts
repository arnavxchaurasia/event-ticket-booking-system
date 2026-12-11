import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { BookingsService } from '../../application/bookings/bookings.service.js';
import type { Booking } from '../../domain/entities/booking.js';
import { CurrentUser } from './decorators/current-user.js';
import { BookTicketsDto } from './dto/book-tickets.dto.js';

export interface BookingResponse {
  id: string;
  eventId: string;
  tickets: number;
  totalPriceCents: number;
  status: string;
  createdAt: string;
  cancelledAt: string | null;
}

export function toBookingResponse(booking: Booking): BookingResponse {
  return {
    id: booking.id,
    eventId: booking.eventId,
    tickets: booking.tickets.value,
    totalPriceCents: booking.totalPrice.toCents(),
    status: booking.status,
    createdAt: booking.createdAt.toISOString(),
    cancelledAt: booking.cancelledAt ? booking.cancelledAt.toISOString() : null,
  };
}

@Controller()
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Post('events/:id/book')
  @HttpCode(201)
  async book(
    @Param('id') eventId: string,
    @Body() dto: BookTicketsDto,
    @CurrentUser() user: { id: string; role: string },
  ): Promise<BookingResponse> {
    const booking = await this.bookings.book(user.id, eventId, dto.tickets);
    return toBookingResponse(booking);
  }

  @Get('bookings/me')
  async myBookings(
    @CurrentUser() user: { id: string; role: string },
  ): Promise<BookingResponse[]> {
    const list = await this.bookings.myBookings(user.id);
    return list.map(toBookingResponse);
  }

  @Post('bookings/:id/cancel')
  @HttpCode(200)
  async cancel(
    @Param('id') bookingId: string,
    @CurrentUser() user: { id: string; role: string },
  ): Promise<BookingResponse> {
    const booking = await this.bookings.cancel(bookingId, user.id);
    return toBookingResponse(booking);
  }
}
