-- Split Ahmed Gamal's workspace from the Salih/Sanad demo tenant.
--
-- No table shape changes are needed: the existing tenantId RLS model already
-- provides full isolation. These helpers only let authentication cross the
-- pre-authentication boundary in a narrow, security-definer way. Application
-- code still reads tenant data with app.tenant_id set to one tenant at a time.

-- Resolve a tenant by primary key for a *verified* JWT. The caller has not yet
-- had a request tenant context established, so app_user cannot SELECT tenants.
CREATE OR REPLACE FUNCTION app_resolve_tenant_by_id(p_tenant_id text)
RETURNS TABLE (id text, slug text, name text, status text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT t."id"::text, t."slug"::text, t."name"::text, t."status"::text
  FROM public."tenants" t
  WHERE t."id"::text = p_tenant_id
    AND t."status" = 'ACTIVE'
  LIMIT 1;
$$;

-- Optional explicit teacher-space hint (?tenant=ahmed-gamal on /login).
CREATE OR REPLACE FUNCTION app_resolve_tenant_by_slug(p_slug text)
RETURNS TABLE (id text, slug text, name text, status text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT t."id"::text, t."slug"::text, t."name"::text, t."status"::text
  FROM public."tenants" t
  WHERE t."slug" = p_slug
    AND t."status" = 'ACTIVE'
  LIMIT 1;
$$;

-- Refresh/logout requests carry no verified access token yet. Find only the
-- tenant id for the random refresh-token lookup; token verification and every
-- session check still run inside that tenant's RLS context in AuthService.
CREATE OR REPLACE FUNCTION app_resolve_tenant_by_refresh_lookup(p_lookup text)
RETURNS TABLE (tenant_id text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT s."tenantId"::text
  FROM public."sessions" s
  WHERE s."refreshTokenLookup" = p_lookup
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION app_resolve_tenant_by_id(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION app_resolve_tenant_by_slug(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION app_resolve_tenant_by_refresh_lookup(text) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'app_user') THEN
    GRANT EXECUTE ON FUNCTION app_resolve_tenant_by_id(text) TO app_user;
    GRANT EXECUTE ON FUNCTION app_resolve_tenant_by_slug(text) TO app_user;
    GRANT EXECUTE ON FUNCTION app_resolve_tenant_by_refresh_lookup(text) TO app_user;
  ELSE
    RAISE NOTICE 'Tenant auth helpers installed; grant EXECUTE to app_user manually';
  END IF;
END $$;
