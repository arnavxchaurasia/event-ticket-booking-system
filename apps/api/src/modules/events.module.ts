import { Module } from '@nestjs/common';
import { EventsController } from '../interface/http/events.controller.js';
import { EventsService } from '../application/events/events.service.js';
import { PrismaEventRepository } from '../infrastructure/persistence/prisma-event.repository.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SystemClock } from '../infrastructure/clock/system-clock.js';
import { UuidIdGenerator } from '../infrastructure/security/uuid-id-generator.js';

@Module({
  imports: [PrismaModule],
  controllers: [EventsController],
  providers: [
    EventsService,
    {
      provide: 'EventRepository',
      useFactory: (prisma: PrismaService) => new PrismaEventRepository(prisma),
      inject: [PrismaService],
    },
    { provide: 'Clock', useClass: SystemClock },
    { provide: 'IdGenerator', useClass: UuidIdGenerator },
  ],
  exports: [EventsService],
})
export class EventsModule {}
