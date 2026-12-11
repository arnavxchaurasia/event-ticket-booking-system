import { Controller, Get } from "@nestjs/common";
import { Public } from "../interface/http/decorators/public.js";

@Controller("health")
export class HealthController {
  @Public()
  @Get()
  check() {
    return { status: "ok" };
  }
}
