import { Module } from "@nestjs/common";
import { AppController } from "./app.controller.js";
import { AppService } from "./app.service.js";
import { HealthController } from "./health/health.controller.js";
import { PrismaModule } from "./prisma/prisma.module.js";
import { AuthModule } from "./modules/auth.module.js";
import { EventsModule } from "./modules/events.module.js";
import { BookingsModule } from "./modules/bookings.module.js";

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    EventsModule,
    BookingsModule,
  ],
  controllers: [AppController, HealthController],
  providers: [AppService],
})
export class AppModule {}
