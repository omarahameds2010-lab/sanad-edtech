import { Module } from "@nestjs/common";
import { AssignmentsService } from "./assignments.service";
import { AssignmentsController } from "./assignments.controller";
import { PaymentsModule } from "../../payments/payments.module";
import { ProgressionModule } from "../progression/progression.module";
import { SanadModule } from "../../sanad/sanad.module";
import { NotificationsModule } from "../../notifications/notifications.module";
import { CertificatesModule } from "../../certificates/certificates.module";

@Module({
  imports: [
    PaymentsModule,
    ProgressionModule,
    SanadModule,
    NotificationsModule,
    CertificatesModule,
  ],
  controllers: [AssignmentsController],
  providers: [AssignmentsService],
  exports: [AssignmentsService],
})
export class AssignmentsModule {}
