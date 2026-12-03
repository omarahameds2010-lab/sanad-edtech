import { Module } from "@nestjs/common";
import { CertificatesPublicController, TeacherCertificatesController } from "./certificates.controller";
import { CertificatesService } from "./certificates.service";

@Module({
  controllers: [CertificatesPublicController, TeacherCertificatesController],
  providers: [CertificatesService],
  exports: [CertificatesService],
})
export class CertificatesModule {}
