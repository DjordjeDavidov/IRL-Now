"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { z } from "zod";
import { authConfig, providerAllowed, RECOVERY_COOKIE } from "@/lib/auth/config";
import { socialProviderAvailability } from "@/lib/auth/providers";
import { endSupabaseSession, recoveryAuthClient, serverAuthClient, verifiedSupabaseUser } from "@/lib/auth/supabase-server";
import { linkLegacyAccount, rejectOldAppTokens, resolveVerifiedIdentity, type AuthDestination } from "@/lib/auth/identity";
import { fromZodError, loginSchema, newPasswordSchema, type FormState } from "@/lib/validation";

const emailSchema = z.object({ email: z.email("Enter a valid email address.").max(254) });
const newCredentials = emailSchema.extend({ password: newPasswordSchema });
const serviceUnavailable = "Authentication is temporarily unavailable.";

function permitsAutoConfirmedDevelopmentSignup(origin: string) {
  return process.env.NODE_ENV === "development" && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname);
}

function signupError(code: string | undefined): FormState {
  switch (code) {
    case "email_address_invalid":
      return {
        message: "Check the email address.",
        errors: { email: ["Use an email address on a supported domain. Reserved test domains such as example.invalid are rejected."] },
      };
    case "email_address_not_authorized":
      return { message: "The email service could not send a confirmation to that address." };
    case "email_provider_disabled":
    case "signup_disabled":
      return { message: "Email sign-ups are disabled for this environment." };
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return { message: "Too many signup attempts. Wait a few minutes and try again." };
    case "weak_password":
      return { message: "Choose a stronger password." };
    default:
      return { message: "Could not create an account. Try again later." };
  }
}

export async function signUpAction(_: FormState, form: FormData): Promise<FormState> {
  const parsed = newCredentials.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return fromZodError(parsed.error);
  const config = authConfig();
  const client = await serverAuthClient();
  if (!config || !client) return { message: serviceUnavailable };
  let next: AuthDestination | null = null;
  let providerIssuedSession = false;
  try {
    const { error, data } = await client.auth.signUp({
      email: parsed.data.email.toLowerCase(), password: parsed.data.password,
      options: { emailRedirectTo: `${config.origin}/auth/confirm` },
    });
    if (data.session) {
      providerIssuedSession = true;
      const verified = permitsAutoConfirmedDevelopmentSignup(config.origin) ? await verifiedSupabaseUser() : null;
      if (verified && verified.user.id === data.user?.id && verified.user.email?.toLowerCase() === parsed.data.email.toLowerCase()) {
        next = await resolveVerifiedIdentity(verified.user);
      }
      // Direct dev signup provisions new identities only. Legacy linking still requires the original credential.
      if (!next || next === "/auth/link" || next === "/login?notice=unavailable") {
        await endSupabaseSession();
        return { message: serviceUnavailable };
      }
    }
    if (error && !["user_already_exists", "email_exists"].includes(error.code ?? "")) {
      return signupError(error.code);
    }
  } catch {
    if (providerIssuedSession) await endSupabaseSession().catch(() => {});
    return { message: serviceUnavailable };
  }
  redirect(next ?? "/check-email");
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
