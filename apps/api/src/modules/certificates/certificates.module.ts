import { Module } from "@nestjs/common";
import {
  CertificatesPublicController,
  TeacherCertificatesController,
} from "./certificates.controller";
import { CertificatesService } from "./certificates.service";
import { NotificationsModule } from "../notifications/notifications.module";

@Module({
  imports: [NotificationsModule],
  controllers: [CertificatesPublicController, TeacherCertificatesController],
  providers: [CertificatesService],
  exports: [CertificatesService],
})
export class CertificatesModule {}
