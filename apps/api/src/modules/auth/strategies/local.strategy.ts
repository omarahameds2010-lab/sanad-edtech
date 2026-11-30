import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { Strategy } from "passport-local";
import { AuthService } from "../auth.service";

@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy) {
  constructor(private authService: AuthService) {
    super({
      usernameField: "phone",
      passwordField: "password",
      passReqToCallback: true,
    });
  }

  async validate(req: any, phone: string, password: string): Promise<any> {
    // Get tenantId from request (set by TenantResolverMiddleware)
    const tenantId = req.tenantId;

    if (!tenantId) {
      throw new UnauthorizedException("Tenant context required");
    }

    // Optional explicit space hint from `/login?tenant=ahmed-gamal`.
    const tenantSlug = req.body?.tenantSlug ?? req.body?.tenant;
    const user = await this.authService.validateUser(
      phone,
      password,
      tenantId,
      typeof tenantSlug === "string" ? tenantSlug : undefined,
    );

    return user;
  }
}
