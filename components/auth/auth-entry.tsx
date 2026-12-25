import Link from "next/link";
import { startSocialAction } from "@/actions/supabase-auth";
import { authConfig, legalUrl } from "@/lib/auth/config";
import { socialProviderAvailability } from "@/lib/auth/providers";
import { AuthSocialButtons } from "./auth-social-buttons";
import styles from "./auth.module.css";

const notices: Record<string, string> = {
  cancelled: "Sign-in was cancelled. You can try again.",
  oauth: "Social sign-in could not be completed. Try again or use email.",
  expired: "That email link is invalid or expired. Request a new link or try signing in.",
  unavailable: "We couldn’t open your account. Try again or use account recovery.",
  "signout-first": "Log out before opening this verification link for another account.",
  reset: "Your password has been updated. Log in with your new password.",
  legacy: "Register and verify the email you used for IRL Now. Then enter your old IRL Now password to keep your existing account.",
};

export function EntryNotice({ notice }: { notice?: string | string[] }) {
  const message = typeof notice === "string" && Object.hasOwn(notices, notice) ? notices[notice] : null;
  const tone = notice === "reset" ? styles.confirmed : notice === "legacy" ? styles.info : "";
  return message ? <p className={`${styles.notice} ${tone}`} role="status">{message}</p> : null;
}

export async function SocialActions({ returnTo }: { returnTo: "login" | "register" }) {
  const { google, apple } = await socialProviderAvailability();
  const googleUnavailable = authConfig() ? "Google sign-in is currently unavailable." : "Google sign-in requires Supabase Auth in this environment.";
  return (
    <>
      <div className={styles.divider}><span />or<span /></div>
      <form action={startSocialAction} className={styles.social}>
        <input type="hidden" name="returnTo" value={returnTo} />
        <AuthSocialButtons google={google} apple={apple} />
        {(!google || !apple) && <p className={styles.help}>{!google && googleUnavailable}{!google && !apple && " "}{!apple && "Apple sign-in is currently unavailable."}</p>}
      </form>
    </>
  );
}

export function LegalNotice() {
  const terms = legalUrl(process.env.IRL_TERMS_URL);
  const privacy = legalUrl(process.env.IRL_PRIVACY_URL);
  return terms && privacy ? (
    <p className={styles.legal}>By continuing, you agree to the <Link href={terms}>Terms of Service</Link> and acknowledge the <Link href={privacy}>Privacy Policy</Link>.</p>
  ) : <p className={styles.legal}>Terms of Service and Privacy Policy are pending publication.</p>;
}
