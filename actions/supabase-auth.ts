"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { z } from "zod";
import { authConfig, providerAllowed, RECOVERY_COOKIE } from "@/lib/auth/config";
import { socialProviderAvailability } from "@/lib/auth/providers";
import { endSupabaseSession, recoveryAuthClient, serverAuthClient, verifiedSupabaseUser } from "@/lib/auth/supabase-server";
import { linkLegacyAccount, rejectOldAppTokens, type AuthDestination } from "@/lib/auth/identity";
import { fromZodError, loginSchema, newPasswordSchema, type FormState } from "@/lib/validation";

const emailSchema = z.object({ email: z.email("Enter a valid email address.").max(254) });
const newCredentials = emailSchema.extend({ password: newPasswordSchema });
const serviceUnavailable = "Authentication is temporarily unavailable.";

export async function signUpAction(_: FormState, form: FormData): Promise<FormState> {
  const parsed = newCredentials.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return fromZodError(parsed.error);
  const config = authConfig();
  const client = await serverAuthClient();
  if (!config || !client) return { message: serviceUnavailable };
  try {
    const { error, data } = await client.auth.signUp({
      email: parsed.data.email.toLowerCase(), password: parsed.data.password,
      options: { emailRedirectTo: `${config.origin}/auth/confirm` },
    });
    if (data.session) {
      // Fail closed if Confirm Email was disabled in the project dashboard.
      await endSupabaseSession();
      return { message: serviceUnavailable };
    }
    if (error && !["user_already_exists", "email_exists"].includes(error.code ?? "")) {
      return { message: error.code === "weak_password" ? "Choose a stronger password." : "Could not create an account. Try again later." };
    }
  } catch { return { message: serviceUnavailable }; }
  redirect("/check-email");
}

export async function startSocialAction(form: FormData) {
  const provider = form.get("provider");
  const returnTo = form.get("returnTo") === "register" ? "/register" : "/login";
  const failure = `${returnTo}?notice=oauth`;
  const config = authConfig();
  if ((provider !== "google" && provider !== "apple") || !config || !providerAllowed(provider)) redirect(failure);
  if (!(await socialProviderAvailability())[provider]) redirect(failure);
  let url: string | null = null;
  try {
    const client = await serverAuthClient();
    const result = await client?.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${config.origin}/auth/callback?from=${returnTo.slice(1)}`, skipBrowserRedirect: true },
    });
    if (result?.data.url && new URL(result.data.url).origin === config.url) url = result.data.url;
  } catch { /* Redirect without provider error details. */ }
  redirect(url ?? failure);
}

export async function requestRecoveryAction(_: FormState, form: FormData): Promise<FormState> {
  const parsed = emailSchema.safeParse({ email: form.get("email") });
  if (!parsed.success) return fromZodError(parsed.error);
  const config = authConfig();
  const client = await serverAuthClient();
  if (!config || !client) return { message: serviceUnavailable };
  try {
    await client.auth.resetPasswordForEmail(parsed.data.email.toLowerCase(), { redirectTo: `${config.origin}/auth/confirm` });
  } catch { /* The same response applies to unknown addresses and provider failures. */ }
  redirect("/check-email?flow=recovery");
}

export async function resetPasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const parsed = z.object({ password: newPasswordSchema }).safeParse({ password: form.get("password") });
  if (!parsed.success) return fromZodError(parsed.error);
  const store = await cookies();
  const tokenHash = store.get(RECOVERY_COOKIE)?.value;
  if (!tokenHash) redirect("/reset-password?notice=expired");
  const client = recoveryAuthClient();
  if (!client) return { message: serviceUnavailable };
  store.delete(RECOVERY_COOKIE);

  let outcome: "expired" | "failed" | "reset" = "failed";
  try {
    const verified = await client.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" });
    if (verified.error || !verified.data.user || !verified.data.session) outcome = "expired";
    else {
      // Advance the app cutoff before changing credentials. A failed write must not leave old app sessions valid.
      await rejectOldAppTokens(verified.data.user.id);
      const { error } = await client.auth.updateUser({ password: parsed.data.password });
      if (!error) {
        const { error: signOutError } = await client.auth.signOut({ scope: "global" });
        if (!signOutError) await rejectOldAppTokens(verified.data.user.id);
        await endSupabaseSession().catch(() => undefined);
        outcome = "reset";
      }
    }
  } catch { /* Public state does not include backend details. */ }
  if (outcome === "reset") redirect("/login?notice=reset");
  redirect(`/reset-password?notice=${outcome}`);
}

export async function claimLegacyAction(_: FormState, form: FormData): Promise<FormState> {
  // Reuse the login validation for the existing password, which can predate the new policy.
  const password = loginSchema.shape.password.safeParse(form.get("password"));
  if (!password.success) return { message: "Enter your existing IRL Now password." };
  let next: AuthDestination | null;
  try {
    const verified = await verifiedSupabaseUser();
    next = verified ? await linkLegacyAccount(verified.user, password.data) : null;
  } catch { next = null; }
  if (!next) return { message: "Unable to link the account. Check your password and try again." };
  redirect(next);
}

export async function cancelLinkAction() {
  await endSupabaseSession().catch(() => undefined);
  redirect("/login");
}
