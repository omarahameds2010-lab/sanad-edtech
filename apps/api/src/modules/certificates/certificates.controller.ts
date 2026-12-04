import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Request,
  UseGuards,
} from "@nestjs/common";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import {
  CanCreateCertificate,
  CanManageCertificate,
  RequirePermission,
} from "../authorization/authorization.decorators";
import {
  CertificatesService,
  IssueCertificateInput,
} from "./certificates.service";

/**
 * Public certificate verification. No auth guard: the lookup is by the
 * unguessable certificate code and stays inside the resolved tenant scope.
 * The response never exposes student PII beyond the issued certificate facts.
 *
 * `mine` is the signed-in student's own certificate list and is guarded.
 */
@Controller("v1/certificates")
export class CertificatesPublicController {
  constructor(private readonly certificatesService: CertificatesService) {}

  @Get("verify/:code")
  async verify(@Param("code") code: string, @Request() req) {
    return this.certificatesService.verify(req.tenantId, code);
  }

  @Get("mine")
  @UseGuards(JwtAuthGuard)
  @RequirePermission({ action: "read", resourceType: "certificate" })
  async listMine(@Request() req) {
    const certificates = await this.certificatesService.listForStudent(
      req.tenantId,
      req.user.sub,
    );
    return { certificates };
  }
}

/**
 * Teacher/admin certificate issuance and management. `courseId` in the path is
 * the resource id the permission engine checks against the teacher's course
 * grant; revocation is checked against the certificate id.
 */
@Controller("v1/teacher/certificates")
export class TeacherCertificatesController {
  constructor(private readonly certificatesService: CertificatesService) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  @RequirePermission({ action: "read", resourceType: "certificate" })
  async list(@Request() req, @Query("courseId") courseId?: string) {
    const certificates = await this.certificatesService.list(
      req.tenantId,
      courseId,
    );
    return { certificates };
  }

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

  @Post(":certificateId/revoke")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @CanManageCertificate()
  async revoke(
    @Request() req,
    @Param("certificateId") certificateId: string,
  ) {
    const certificate = await this.certificatesService.revoke(
      req.tenantId,
      certificateId,
    );
    return { certificate };
  }
}
