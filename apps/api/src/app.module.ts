import { BullModule } from "@nestjs/bull";
import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ConfigModule } from "@nestjs/config";
import { TerminusModule } from "@nestjs/terminus";
import { ThrottlerModule } from "@nestjs/throttler";
import { LoggerModule } from "nestjs-pino";
import { HealthController } from "./common/health.controller";
import { ClientIpThrottlerGuard } from "./common/guards/client-ip-throttler.guard";
import { redisConnectionOptions } from "./common/redis/redis-connection";
import { RedisThrottlerStorage } from "./common/throttler/redis-throttler.storage";
import { PrismaModule } from "./common/prisma/prisma.module";
import { TenantModule } from "./modules/tenants/tenant.module";
import { AuthModule } from "./modules/auth/auth.module";
import { UsersModule } from "./modules/users/users.module";
import { AuditModule } from "./modules/audit/audit.module";
import { OutboxModule } from "./modules/outbox/outbox.module";
import { AuthorizationModule } from "./modules/authorization/authorization.module";
import { FeatureFlagsModule } from "./modules/feature-flags/feature-flags.module";
import { EntitlementsModule } from "./modules/entitlements/entitlements.module";
import { PlansModule } from "./modules/plans/plans.module";
import { VideoProtectionModule } from "./modules/video-protection/video-protection.module";
import { PaymentsModule } from "./modules/payments/payments.module";
import { VideoModule } from "./modules/video/video.module";
import { CoursesModule } from "./modules/courses/courses.module";
import { AnalyticsModule } from "./modules/analytics/analytics.module";
import { CertificatesModule } from "./modules/certificates/certificates.module";
import { NotificationsModule } from "./modules/notifications/notifications.module";
import { FinanceModule } from "./modules/finance/finance.module";
import { SanadModule } from "./modules/sanad/sanad.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [".env.local", ".env"],
    }),
    LoggerModule.forRoot({
      pinoHttp: {
        transport:
          process.env.NODE_ENV === "development"
            ? { target: "pino-pretty" }
            : undefined,
        level: process.env.LOG_LEVEL || "info",
      },
    }),
    // One shared Redis/Bull configuration for the exam-expiry worker and the
    // outbox sweep. Feature modules only register their named queues.
    BullModule.forRoot({ redis: redisConnectionOptions() }),
    // Global per-IP ceiling. Auth routes add stricter per-handler limits in
    // AuthController; health and provider webhooks opt out below. The Redis
    // store keeps the counter shared across API instances; see
    // RedisThrottlerStorage for the per-instance fallback.
    ThrottlerModule.forRootAsync({
      useFactory: () => {
        const configured = Number(process.env.RATE_LIMIT_PER_MINUTE);
        return {
          throttlers: [
            {
              ttl: 60_000,
              limit:
                Number.isInteger(configured) && configured > 0
                  ? configured
                  : 120,
            },
          ],
          storage: new RedisThrottlerStorage(),
        };
      },
    }),
    PrismaModule,
    TenantModule,
    TerminusModule,
    AuthModule,
    UsersModule,
    AuditModule,
    OutboxModule,
    AuthorizationModule,
    FeatureFlagsModule,
    EntitlementsModule,
    PlansModule,
    VideoProtectionModule,
    PaymentsModule,
    VideoModule,
    CoursesModule,
    AnalyticsModule,
    CertificatesModule,
    NotificationsModule,
    FinanceModule,
    SanadModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ClientIpThrottlerGuard,
    },
  ],
})
export class AppModule {}
