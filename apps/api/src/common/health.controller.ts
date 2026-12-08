import { Controller, Get } from "@nestjs/common";
import {
  HealthCheck,
  HealthCheckService,
  PrismaHealthIndicator,
} from "@nestjs/terminus";
import { SkipThrottle } from "@nestjs/throttler";
import { PrismaService } from "../modules/tenants/prisma.service";

// Railway and uptime probes must never be throttled: a 429 would look like a
// database outage and could trigger a restart loop.
@SkipThrottle()
@Controller("")
export class HealthController {
  /**
   * Terminus defaults the database ping to 1000 ms. That is fine for a local
   * database but a hosted one (Supabase) needs a TLS handshake plus network
   * round trips; a tight timeout makes the watchdog kill a healthy API.
   */
  private readonly dbTimeoutMs = (() => {
    const configured = Number(process.env.HEALTH_DB_TIMEOUT_MS);
    return Number.isInteger(configured) && configured > 0 ? configured : 5000;
  })();

  constructor(
    private health: HealthCheckService,
    private prismaHealth: PrismaHealthIndicator,
    private prisma: PrismaService,
  ) {}

  @Get("health")
  @HealthCheck()
  healthCheck() {
    return this.health.check([
      () =>
        this.prismaHealth.pingCheck("database", this.prisma, {
          timeout: this.dbTimeoutMs,
        }),
    ]);
  }

  @Get("ready")
  @HealthCheck()
  readyCheck() {
    return this.health.check([
      () =>
        this.prismaHealth.pingCheck("database", this.prisma, {
          timeout: this.dbTimeoutMs,
        }),
    ]);
  }
}
