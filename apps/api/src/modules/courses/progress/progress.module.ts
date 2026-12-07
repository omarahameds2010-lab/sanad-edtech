import { Module } from "@nestjs/common";
import { ProgressService } from "./progress.service";
import { CertificatesModule } from "../../certificates/certificates.module";

@Module({
  imports: [CertificatesModule],
  providers: [ProgressService],
  exports: [ProgressService],
})
export class ProgressModule {}
