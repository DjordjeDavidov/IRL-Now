import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { isSupabaseAuthEnabled } from "@/lib/auth/config";
import { prisma } from "@/lib/prisma";

const SESSION_COOKIE = "syncup_session";
const WEEK_IN_SECONDS = 60 * 60 * 24 * 7;
const LIFETIME_MS = WEEK_IN_SECONDS * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIGEST = /^[A-Za-z0-9_-]{43}$/;
const TOKEN = /^([A-Za-z0-9_-]{1,512})\.([A-Za-z0-9_-]{43})$/;

type SessionPayload = { v: 2; userId: string; exp: number; credential: string };

export function requireSessionConfiguration() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length !== 64 || !/^[0-9a-f]+$/i.test(secret) || secret === process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("A dedicated 32-byte hex SESSION_SECRET is required.");
  }
  return Buffer.from(secret, "hex");
}

function mac(key: Buffer, purpose: string, ...values: string[]) {
  return createHmac("sha256", key).update(JSON.stringify([purpose, ...values])).digest("base64url");
}

function matches(actual: string, expected: string) {
  return actual.length === expected.length && DIGEST.test(actual) &&
    timingSafeEqual(Buffer.from(actual), Buffer.from(expected));
}

function decode(token: string, key: Buffer): SessionPayload | null {
  const parts = TOKEN.exec(token);
  if (!parts || parts[0] !== token) return null;
  const [, value, signature] = parts;
  if (!matches(signature, mac(key, "session-v2", value))) return null;

  try {
    const payload = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as Partial<SessionPayload> | null;
    const now = Date.now();
    if (!payload || payload.v !== 2 || typeof payload.userId !== "string" ||
        payload.userId.length !== 36 || !UUID.test(payload.userId) ||
        typeof payload.exp !== "number" || !Number.isSafeInteger(payload.exp) || payload.exp <= now ||
        payload.exp > now + LIFETIME_MS || typeof payload.credential !== "string" || !DIGEST.test(payload.credential)) {
      return null;
    }
    return { v: 2, userId: payload.userId, exp: payload.exp, credential: payload.credential };
  } catch {
    return null;
  }
}

export async function createSession(userId: string, credentialHash: string) {
  const key = requireSessionConfiguration();
  if (userId.length !== 36 || !UUID.test(userId)) throw new Error("Invalid session account.");
  const payload: SessionPayload = {
    v: 2,
    userId,
    exp: Date.now() + LIFETIME_MS,
    credential: mac(key, "session-credential-v2", userId, credentialHash),
  };
  const value = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const store = await cookies();
  store.set(SESSION_COOKIE, `${value}.${mac(key, "session-v2", value)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: WEEK_IN_SECONDS,
  });
}

export async function destroySession() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  if (isSupabaseAuthEnabled()) {
    const { endSupabaseSession } = await import("@/lib/auth/supabase-server");
    try { await endSupabaseSession(); } catch { /* The local cookies have been cleared. */ }
  }
}

export async function getSessionUserId() {
  if (isSupabaseAuthEnabled()) {
    const { getSupabaseApplicationUserId } = await import("@/lib/auth/identity");
    try { return await getSupabaseApplicationUserId(); }
    catch { return null; }
  }
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  let key: Buffer;
  try {
    key = requireSessionConfiguration();
  } catch {
    return null;
  }
  const session = decode(token, key);
  if (!session) return null;

  const account = await prisma.users.findUnique({
    where: { id: session.userId, status: "ACTIVE" },
    select: { password_hash: true },
  });
  if (!account || !matches(session.credential, mac(key, "session-credential-v2", session.userId, account.password_hash))) {
    return null;
  }
  return session.userId;
}
