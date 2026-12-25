import "server-only";
import { redirect } from "next/navigation";
import { resolveVerifiedIdentity, type AuthDestination } from "./identity";
import { endSupabaseSession, serverAuthClient, verifiedSupabaseUser } from "./supabase-server";
import type { FormState } from "@/lib/validation";

const serviceUnavailable = "Authentication is temporarily unavailable.";

export async function supabaseLogin(email: string, password: string): Promise<FormState> {
  const client = await serverAuthClient();
  if (!client) return { message: serviceUnavailable };
  let next: AuthDestination;
  try {
    const { error } = await client.auth.signInWithPassword({ email: email.toLowerCase(), password });
    if (error) return { message: "Unable to log in. Check your details and confirm your email." };
    const verified = await verifiedSupabaseUser();
    next = verified ? await resolveVerifiedIdentity(verified.user) : "/login?notice=unavailable";
    if (next === "/login?notice=unavailable") await endSupabaseSession();
  } catch {
    await endSupabaseSession().catch(() => undefined);
    return { message: serviceUnavailable };
  }
  redirect(next);
}
