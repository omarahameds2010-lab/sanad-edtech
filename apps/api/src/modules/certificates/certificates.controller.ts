import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Request,
  UseGuards,
} from "@nestjs/common";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { CanCreateCertificate } from "../authorization/authorization.decorators";
import {
  CertificatesService,
  IssueCertificateInput,
} from "./certificates.service";

/**
 * Public certificate verification. No auth guard: the lookup is by the
 * unguessable certificate code and stays inside the resolved tenant scope.
 * The response never exposes student PII beyond the issued certificate facts.
 */
@Controller("v1/certificates")
export class CertificatesPublicController {
  constructor(private readonly certificatesService: CertificatesService) {}

  @Get("verify/:code")
  async verify(@Param("code") code: string, @Request() req) {
    return this.certificatesService.verify(req.tenantId, code);
  }
}

/**
 * Teacher/admin certificate issuance. `courseId` in the path is the resource
 * id the permission engine checks against the teacher's course grant.
 */
@Controller("v1/teacher/certificates")
export class TeacherCertificatesController {
  constructor(private readonly certificatesService: CertificatesService) {}

  @Post(":courseId")
  @HttpCode(201)
  @UseGuards(JwtAuthGuard)
  @CanCreateCertificate()
  async issue(
    @Request() req,
    @Param("courseId") courseId: string,
    @Body() body: IssueCertificateInput,
  ) {
    const certificate = await this.certificatesService.issue({
      tenantId: req.tenantId,
      courseId,
      studentUserId: body.studentUserId,
      studentName: body.studentName,
      subject: body.subject,
      performanceLevel: body.performanceLevel,
      courseLevel: body.courseLevel,
      createdById: req.user?.sub,
    });
    return { certificate };
  }
}
