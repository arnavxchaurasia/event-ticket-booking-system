import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { LoggerModule } from "nestjs-pino";
import { AppController } from "./app.controller.js";
import { AppService } from "./app.service.js";
import { HealthController } from "./health/health.controller.js";
import { PrismaModule } from "./prisma/prisma.module.js";
import { AuthModule } from "./modules/auth.module.js";
import { EventsModule } from "./modules/events.module.js";
import { BookingsModule } from "./modules/bookings.module.js";
import { DomainExceptionFilter } from "./interface/http/filters/domain-exception-filter.js";
import { createPinoHttpOptions } from "./infrastructure/observability/pino.config.js";

@Module({
  imports: [
    LoggerModule.forRoot({ pinoHttp: createPinoHttpOptions() }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }]),
    PrismaModule,
    AuthModule,
    EventsModule,
    BookingsModule,
  ],
  controllers: [AppController, HealthController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: DomainExceptionFilter },
  ],
})
export class AppModule {}
