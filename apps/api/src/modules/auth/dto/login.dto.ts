import { IsString, IsOptional } from "class-validator";

export class LoginDto {
  @IsString()
  phone: string;

  @IsString()
  password: string;

  @IsOptional()
  @IsString()
  deviceFingerprint?: string;

  /** Optional teacher-space hint; credentials still must match that tenant. */
  @IsOptional()
  @IsString()
  tenantSlug?: string;
}
