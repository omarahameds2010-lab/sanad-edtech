import { Module } from "@nestjs/common";
import { ExamsService } from "./exams.service";
import { ExamsController } from "./exams.controller";
import { PaymentsModule } from "../../payments/payments.module";
import { ProgressionModule } from "../progression/progression.module";
import { ExamExpiryModule } from "./expiry/exam-expiry.module";
import { NotificationsModule } from "../../notifications/notifications.module";
import { CertificatesModule } from "../../certificates/certificates.module";

@Module({
  imports: [
    PaymentsModule,
    ProgressionModule,
    ExamExpiryModule,
    NotificationsModule,
    CertificatesModule,
  ],
  controllers: [ExamsController],
  providers: [ExamsService],
  exports: [ExamsService],
})
export class ExamsModule {}
