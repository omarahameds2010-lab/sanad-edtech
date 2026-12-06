import { Controller, Get, Param, Query, Request } from "@nestjs/common";
import { RequirePermission } from "../authorization/authorization.decorators";
import { FinanceService, FinanceTransactionsQuery } from "./finance.service";

/**
 * Teacher finance statement.
 *
 * Tenant-scoped by the Host-resolved tenant (RLS + explicit `tenantId`), and
 * gated by the existing `payment: read` permission. Read-only: no ledger
 * writes happen here.
 */
@Controller("v1/teacher/finance")
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @Get("overview")
  @RequirePermission({ action: "read", resourceType: "payment" })
  overview(@Request() req, @Query("period") period?: string) {
    return this.financeService.getOverview(req.tenantId, period);
  }

  @Get("transactions")
  @RequirePermission({ action: "read", resourceType: "payment" })
  transactions(@Request() req, @Query() query: FinanceTransactionsQuery) {
    return this.financeService.getTransactions(req.tenantId, query);
  }

  @Get("transactions/:entryId")
  @RequirePermission({ action: "read", resourceType: "payment" })
  transaction(@Request() req, @Param("entryId") entryId: string) {
    return this.financeService.getTransaction(req.tenantId, entryId);
  }

  @Get("trend")
  @RequirePermission({ action: "read", resourceType: "payment" })
  trend(@Request() req, @Query("months") months?: string) {
    return this.financeService.getTrend(req.tenantId, months);
  }

  @Get("breakdown")
  @RequirePermission({ action: "read", resourceType: "payment" })
  breakdown(@Request() req, @Query("period") period?: string) {
    return this.financeService.getCourseBreakdown(req.tenantId, period);
  }
}
