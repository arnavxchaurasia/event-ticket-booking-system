import { Module } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import { AppController } from "./app.controller.js";
import { AppService } from "./app.service.js";
import { HealthController } from "./health/health.controller.js";
import { PrismaModule } from "./prisma/prisma.module.js";
import { AuthModule } from "./modules/auth.module.js";
import { EventsModule } from "./modules/events.module.js";
import { BookingsModule } from "./modules/bookings.module.js";
import { DomainExceptionFilter } from "./interface/http/filters/domain-exception-filter.js";

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    EventsModule,
    BookingsModule,
  ],
  controllers: [AppController, HealthController],
  providers: [
    AppService,
    { provide: APP_FILTER, useClass: DomainExceptionFilter },
  ],
})
export class AppModule {}
