-- New self-registered teachers get their own empty tenant. app_user has no
-- INSERT privilege on `tenants` (and FORCE RLS); provisioning goes through
-- one narrow SECURITY DEFINER helper. It cannot select/read other tenants or
-- add anything to an existing tenant.
CREATE OR REPLACE FUNCTION app_create_tenant_for_teacher(
  p_name text,
  p_slug text
)
RETURNS text
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  INSERT INTO public."tenants" ("id", "name", "slug", "planId", "status", "createdAt", "updatedAt")
  VALUES (gen_random_uuid(), p_name, p_slug, 'starter', 'ACTIVE', now(), now())
  RETURNING "id"::text;
$$;

REVOKE ALL ON FUNCTION app_create_tenant_for_teacher(text, text) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'app_user') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION app_create_tenant_for_teacher(text, text) TO app_user';
  END IF;
END
$$;
