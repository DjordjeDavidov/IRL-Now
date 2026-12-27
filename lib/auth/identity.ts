import "server-only";
import bcrypt from "bcrypt";
import { randomUUID } from "node:crypto";
import type { User } from "@supabase/supabase-js";
import { prisma } from "@/lib/prisma";
import { signedInDestination } from "@/server/onboarding";
import { verifiedSupabaseUser } from "./supabase-server";

export const LEGACY_DUMMY_HASH = "$2b$10$xHMK783AQlnwGKjks3JhrObL831sAYEjIY7MMkp8GfZ7LM9F4PjTG";

const identitySelect = {
  id: true, status: true, auth_tokens_valid_after: true, profiles: { select: { full_name: true } },
} as const;

export type AuthDestination = "/home" | "/onboarding" | "/business/manage" | "/auth/link" | "/login?notice=unavailable";

async function destination(account: { id: string; status: string; profiles: { full_name: string | null } | null }): Promise<AuthDestination> {
  if (account.status !== "ACTIVE") return "/login?notice=unavailable";
  return signedInDestination(account.id, account.profiles?.full_name);
}

export async function resolveVerifiedIdentity(user: User): Promise<AuthDestination> {
  if (!user.email || !user.email_confirmed_at) return "/login?notice=unavailable";
  const linked = await prisma.users.findUnique({ where: { supabase_auth_id: user.id }, select: identitySelect });
  if (linked) return destination(linked);

  const email = user.email.trim().toLowerCase();
  const existing = await prisma.users.findUnique({
    where: { email }, select: { status: true, supabase_auth_id: true },
  });
  if (existing) return existing.status === "ACTIVE" && !existing.supabase_auth_id ? "/auth/link" : "/login?notice=unavailable";

  try {
    await prisma.users.create({
      data: {
        email, supabase_auth_id: user.id, email_verified: true,
        username: `member_${randomUUID().replaceAll("-", "").slice(0, 22)}`,
        // This value is deliberately not a password hash and cannot authenticate via legacy bcrypt.
        password_hash: "supabase-managed",
      },
      select: { id: true },
    });
    return "/onboarding";
  } catch (error) {
    // Another callback may have provisioned this identity while this request was in flight.
    if (!(error instanceof Error) || !("code" in error) || error.code !== "P2002") throw error;
    const raced = await prisma.users.findUnique({ where: { supabase_auth_id: user.id }, select: identitySelect });
    if (raced) return destination(raced);
    const collision = await prisma.users.findUnique({ where: { email }, select: { status: true, supabase_auth_id: true } });
    return collision?.status === "ACTIVE" && !collision.supabase_auth_id ? "/auth/link" : "/login?notice=unavailable";
  }
}

export async function linkLegacyAccount(user: User, password: string): Promise<AuthDestination | null> {
  if (!user.email || !user.email_confirmed_at) return null;
  const account = await prisma.users.findUnique({
    where: { email: user.email.trim().toLowerCase(), status: "ACTIVE", AND: [{ supabase_auth_id: null }] },
    select: { ...identitySelect, password_hash: true },
  });
  const valid = await bcrypt.compare(password, account?.password_hash || LEGACY_DUMMY_HASH);
  if (!valid || !account) return null;
  // Condition the update on the credential snapshot and leave the application primary key alone.
  const changed = await prisma.users.updateMany({
    where: { id: account.id, status: "ACTIVE", supabase_auth_id: null, password_hash: account.password_hash },
    data: { supabase_auth_id: user.id, email_verified: true },
  });
  return changed.count === 1 ? destination(account) : null;
}

export async function getSupabaseApplicationUserId() {
  const verified = await verifiedSupabaseUser();
  if (!verified) return null;
  const account = await prisma.users.findUnique({
    where: { supabase_auth_id: verified.user.id, status: "ACTIVE" },
    select: { id: true, auth_tokens_valid_after: true },
  });
  if (!account) return null;
  if (account.auth_tokens_valid_after) {
    const { data, error } = await verified.client.auth.getClaims();
    const issued = data?.claims.iat;
    if (error || data?.claims.sub !== verified.user.id || typeof issued !== "number" ||
        issued * 1000 < account.auth_tokens_valid_after.getTime()) return null;
  }
  return account.id;
}

export async function rejectOldAppTokens(supabaseId: string) {
  const cutoff = new Date(Math.floor(Date.now() / 1000) * 1000 + 1000);
  await prisma.users.updateMany({
    where: { supabase_auth_id: supabaseId, OR: [{ auth_tokens_valid_after: null }, { auth_tokens_valid_after: { lt: cutoff } }] },
    data: { auth_tokens_valid_after: cutoff },
  });
}
