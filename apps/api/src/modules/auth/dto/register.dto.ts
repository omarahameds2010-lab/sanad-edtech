import {
  IsString,
  IsOptional,
  IsIn,
  MinLength,
  MaxLength,
  Matches,
} from "class-validator";

export class RegisterDto {
  @IsString()
  @MaxLength(100)
  name: string;

  @IsString()
  @Matches(/^01[0125][0-9]{8}$/, {
    message: "phone must be a valid Egyptian mobile number (e.g. 01012345678)",
  })
  phone: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;

  @IsOptional()
  @IsIn(["STUDENT", "TEACHER"])
  role?: "STUDENT" | "TEACHER";

  /**
   * Public teacher-space slug for shared domains. The API resolves it through
   * `app_resolve_tenant_by_slug()` and only honours it for student accounts;
   * the body can never select an arbitrary tenant id.
   */
  @IsOptional()
  @IsString()
  @MaxLength(80)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: "tenantSlug must be a lowercase slug",
  })
  tenantSlug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  grade?: string;

  @IsOptional()
  @IsString()
  deviceFingerprint?: string;
}
