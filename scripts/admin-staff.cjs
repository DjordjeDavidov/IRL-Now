const { loadEnvConfig } = require("@next/env");
const { PrismaClient } = require("@prisma/client");

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const [command, subject, project, ...extra] = process.argv.slice(2);
const allowed = ["bootstrap", "lock-recovery", "allow-recovery"];

function databaseMatches(raw, reference) {
  const url = new URL(raw);
  const account = decodeURIComponent(url.username);
  return url.protocol === "postgresql:" && url.pathname === "/postgres" &&
    ((url.hostname === "db." + reference + ".supabase.co" && account === "postgres") ||
      (url.hostname.endsWith(".pooler.supabase.com") && account === "postgres." + reference));
}

async function run() {
  if (extra.length || !allowed.includes(command) || !uuid.test(subject ?? "") || !/^[a-z0-9]{20}$/.test(project ?? "")) {
    throw new Error("Usage: npm run admin:staff -- <bootstrap|lock-recovery|allow-recovery> <verified-auth-user-uuid> <development-project-ref>");
  }
  loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
  const origin = new URL(process.env.IRL_AUTH_SITE_URL ?? "");
  const auth = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  if (!["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname) ||
    auth.origin !== "https://" + project + ".supabase.co" ||
    !databaseMatches(process.env.DATABASE_URL, project) || !databaseMatches(process.env.DIRECT_URL, project)) {
    throw new Error("The configured loopback application, Supabase Auth and database must match the supplied development project.");
  }

  const db = new PrismaClient({ datasourceUrl: process.env.DIRECT_URL });
  try {
    const result = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('irl-admin-staff-v1'))`;
      const [identity] = await tx.$queryRaw`
        SELECT EXISTS (SELECT 1 FROM auth.users WHERE id = ${subject}::uuid
          AND email_confirmed_at IS NOT NULL AND NOT is_anonymous AND deleted_at IS NULL
          AND (banned_until IS NULL OR banned_until <= now())) AS verified
      `;
      if (!identity?.verified) return "The verified Auth identity is unavailable.";
      const staff = await tx.admin_staff.findUnique({ where: { auth_user_id: subject } });
      if (command === "bootstrap") {
        if (staff || await tx.admin_staff.count({ where: { role: "OWNER" } }) > 0) return "An Owner has already been provisioned or the identity already has a staff record.";
        const created = await tx.admin_staff.create({ data: { auth_user_id: subject, role: "OWNER", status: "ACTIVE" } });
        await tx.admin_audit_events.create({ data: { target_staff_id: created.id, action: "OWNER_BOOTSTRAP", reason: "PROJECT_OPERATOR", result: "SUCCESS" } });
        return true;
      }
      if (!staff || staff.status !== "ACTIVE" || !staff.mfa_setup_at) return "Recovery requires an existing active staff record.";
      if (command === "lock-recovery") {
        const now = new Date();
        await tx.admin_staff.update({ where: { id: staff.id }, data: { recovery_pending: true, recovery_until: null } });
        await tx.admin_sessions.updateMany({ where: { staff_id: staff.id, revoked_at: null }, data: { revoked_at: now } });
        await tx.admin_totp_factors.updateMany({ where: { staff_id: staff.id, revoked_at: null }, data: { revoked_at: now } });
        await tx.admin_audit_events.create({ data: { target_staff_id: staff.id, action: "RECOVERY_LOCKED", reason: "PROJECT_OPERATOR", result: "SUCCESS" } });
        return true;
      }
      if (!staff.recovery_pending || staff.recovery_until) return "Lock staff recovery before opening a new enrollment window.";
      const [clear] = await tx.$queryRaw`
        SELECT NOT EXISTS (SELECT 1 FROM auth.sessions WHERE user_id = ${subject}::uuid AND (not_after IS NULL OR not_after > now()))
          AND NOT EXISTS (SELECT 1 FROM auth.mfa_factors WHERE user_id = ${subject}::uuid AND status = 'verified') AS ready
      `;
      if (!clear?.ready) return "Supabase still has an active session or a verified factor for this identity.";
      await tx.admin_staff.update({ where: { id: staff.id }, data: { recovery_until: new Date(Date.now() + 15 * 60_000) } });
      await tx.admin_audit_events.create({ data: { target_staff_id: staff.id, action: "RECOVERY_AUTHORIZED", reason: "PROJECT_OPERATOR", result: "SUCCESS" } });
      return true;
    });
    if (result !== true) {
      console.error(result);
      process.exitCode = 1;
    } else {
      console.log(command === "bootstrap" ? "Owner provisioned. Continue at /admin/login." : command === "lock-recovery"
        ? "Staff access and existing staff factors revoked. Complete the verified Supabase recovery procedure."
        : "The verified staff account can enroll a new authenticator within 15 minutes.");
    }
  } catch {
    console.error("The staff operation failed. Check the development connection and the Sprint 10.1 migration.");
    process.exitCode = 1;
  } finally {
    await db.$disconnect();
  }
}

run().catch(() => {
  console.error("Invalid arguments or development environment. Supply an explicit verified Auth UUID and matching development project reference.");
  process.exitCode = 1;
});
