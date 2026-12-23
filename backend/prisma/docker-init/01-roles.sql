-- Creates the non-superuser runtime role used by integration tests and local RLS verification.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'agriloop_runtime') THEN
    CREATE ROLE agriloop_runtime LOGIN PASSWORD 'agriloop_runtime_dev' NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
END
$$;

GRANT CONNECT ON DATABASE agriloop TO agriloop_runtime;
GRANT USAGE ON SCHEMA public TO agriloop_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO agriloop_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO agriloop_runtime;
