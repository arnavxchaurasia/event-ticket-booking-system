import { Module } from '@nestjs/common';
import { BookingsController } from '../interface/http/bookings.controller.js';
import { BookingsService } from '../application/bookings/bookings.service.js';
import { PrismaBookingRepository } from '../infrastructure/persistence/prisma-booking.repository.js';
import { PrismaEventRepository } from '../infrastructure/persistence/prisma-event.repository.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SystemClock } from '../infrastructure/clock/system-clock.js';
import { UuidIdGenerator } from '../infrastructure/security/uuid-id-generator.js';

@Module({
  imports: [PrismaModule],
  controllers: [BookingsController],
  providers: [
    BookingsService,
    {
      provide: 'BookingRepository',
      useFactory: (prisma: PrismaService) => new PrismaBookingRepository(prisma),
      inject: [PrismaService],
    },
    {
      provide: 'EventRepository',
      useFactory: (prisma: PrismaService) => new PrismaEventRepository(prisma),
      inject: [PrismaService],
    },
    { provide: 'Clock', useClass: SystemClock },
    { provide: 'IdGenerator', useClass: UuidIdGenerator },
  ],
  exports: [BookingsService],
})
export class BookingsModule {}
