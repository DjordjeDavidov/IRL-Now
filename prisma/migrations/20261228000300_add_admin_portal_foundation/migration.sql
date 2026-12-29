-- CreateTable
CREATE TABLE "admin_staff" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "auth_user_id" UUID NOT NULL,
    "role" VARCHAR(24) NOT NULL,
    "status" VARCHAR(12) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "mfa_setup_at" TIMESTAMPTZ(6),
    "recovery_pending" BOOLEAN NOT NULL DEFAULT false,
    "recovery_until" TIMESTAMPTZ(6),

    CONSTRAINT "admin_staff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_invitations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "staff_id" UUID NOT NULL,
    "invited_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "accepted_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "admin_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_totp_factors" (
    "id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "admin_totp_factors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_sessions" (
    "id" CHAR(64) NOT NULL,
    "staff_id" UUID NOT NULL,
    "provider_session_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL,
    "mfa_at" TIMESTAMPTZ(6),
    "factor_id" UUID,
    "enrollment_id" UUID,
    "enrollment_started_at" TIMESTAMPTZ(6),
    "mfa_failures" INTEGER NOT NULL DEFAULT 0,
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "admin_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_audit_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "actor_staff_id" UUID,
    "target_staff_id" UUID,
    "action" VARCHAR(40) NOT NULL,
    "reason" VARCHAR(32),
    "result" VARCHAR(12) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "admin_staff_auth_user_id_key" ON "admin_staff"("auth_user_id");

-- CreateIndex
CREATE INDEX "admin_staff_status_role_idx" ON "admin_staff"("status", "role");

-- CreateIndex
CREATE INDEX "admin_invitations_staff_id_expires_at_idx" ON "admin_invitations"("staff_id", "expires_at");

-- CreateIndex
CREATE INDEX "admin_totp_factors_staff_id_revoked_at_idx" ON "admin_totp_factors"("staff_id", "revoked_at");

-- CreateIndex
CREATE UNIQUE INDEX "admin_sessions_provider_session_id_key" ON "admin_sessions"("provider_session_id");

-- CreateIndex
CREATE INDEX "admin_sessions_staff_id_revoked_at_idx" ON "admin_sessions"("staff_id", "revoked_at");

-- CreateIndex
CREATE INDEX "admin_audit_events_created_at_id_idx" ON "admin_audit_events"("created_at", "id");

-- CreateIndex
CREATE INDEX "admin_audit_events_actor_staff_id_created_at_idx" ON "admin_audit_events"("actor_staff_id", "created_at");

-- AddForeignKey
ALTER TABLE "admin_invitations" ADD CONSTRAINT "admin_invitations_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "admin_staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_totp_factors" ADD CONSTRAINT "admin_totp_factors_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "admin_staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_sessions" ADD CONSTRAINT "admin_sessions_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "admin_staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- These tables can only be reached by the application database connection.
DO $$
DECLARE name text;
BEGIN
  FOREACH name IN ARRAY ARRAY['admin_staff','admin_invitations','admin_totp_factors','admin_sessions','admin_audit_events'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', name);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC', name);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon', name);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM authenticated', name);
    END IF;
  END LOOP;
END $$;

ALTER TABLE public.admin_staff ADD CONSTRAINT admin_staff_role_check CHECK (
  role IN ('OWNER', 'MODERATOR', 'SUPPORT', 'ANALYST', 'BUSINESS_MANAGER', 'FINANCE_MANAGER', 'CONTENT_MANAGER')
);
ALTER TABLE public.admin_staff ADD CONSTRAINT admin_staff_status_check CHECK (
  status IN ('ACTIVE', 'PENDING', 'SUSPENDED', 'REVOKED')
);
ALTER TABLE public.admin_audit_events ADD CONSTRAINT admin_audit_result_check CHECK (result IN ('SUCCESS', 'DENIED', 'FAILED'));

-- The runtime never updates an audit entry. A database trigger also blocks accidental or direct mutation.
CREATE FUNCTION public.irl_admin_audit_immutable() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  RAISE EXCEPTION 'Admin audit events are append-only' USING ERRCODE = '55000';
END;
$$;
REVOKE ALL ON FUNCTION public.irl_admin_audit_immutable() FROM PUBLIC;
CREATE TRIGGER admin_audit_no_change BEFORE UPDATE OR DELETE OR TRUNCATE ON public.admin_audit_events
FOR EACH STATEMENT EXECUTE FUNCTION public.irl_admin_audit_immutable();

CREATE FUNCTION public.irl_admin_protect_owner() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF OLD.role = 'OWNER' AND OLD.status = 'ACTIVE'
     AND (TG_OP = 'DELETE' OR NEW.role <> 'OWNER' OR NEW.status <> 'ACTIVE') THEN
    PERFORM pg_advisory_xact_lock(hashtext('irl-admin-staff-v1'));
    IF NOT EXISTS (
      SELECT 1 FROM public.admin_staff WHERE id <> OLD.id AND role = 'OWNER' AND status = 'ACTIVE' AND NOT recovery_pending
    ) THEN
      RAISE EXCEPTION 'An active Owner is required' USING ERRCODE = '55000';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.irl_admin_protect_owner() FROM PUBLIC;
CREATE TRIGGER admin_staff_keep_owner BEFORE UPDATE OF role, status OR DELETE ON public.admin_staff
FOR EACH ROW EXECUTE FUNCTION public.irl_admin_protect_owner();
CREATE TRIGGER admin_staff_no_truncate BEFORE TRUNCATE ON public.admin_staff
FOR EACH STATEMENT EXECUTE FUNCTION public.irl_admin_audit_immutable();
