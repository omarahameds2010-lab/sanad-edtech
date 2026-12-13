import { Controller, Get, Request } from "@nestjs/common";
import { RequirePermission } from "../authorization/authorization.decorators";
import { AuditService } from "./audit.service";

/**
 * Audit-chain verification for the tenant's admins.
 *
 * The chain is per tenant, and the tenant comes from the authenticated request
 * scope (never from the URL), so one admin can never verify another tenant's
 * chain.
 */
@Controller("v1/admin/audit")
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get("verify")
  @RequirePermission({ action: "read", resourceType: "auditLog" })
  async verify(@Request() req) {
    return this.auditService.verifyChain(req.tenantId);
  }
}
