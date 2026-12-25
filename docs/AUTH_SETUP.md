# Supabase Auth setup and cutover

IRL-103 is implemented locally and gated. Start with a separate Supabase project and database containing synthetic application users. Use an HTTPS staging origin for provider testing. The loopback allowance in the app is for local development.

## Application settings

| Setting | Required value |
| --- | --- |
| `IRL_AUTH_MODE` | `supabase` after the additive schema is applied and the generated client matches it. With the flag unset, the app uses legacy sign-in and sessions. The redesigned registration and recovery use Supabase and require the flag. |
| `IRL_AUTH_SITE_URL` | Canonical app origin such as `https://staging.example.com`, with no path, query or credentials. |
| `NEXT_PUBLIC_SUPABASE_URL` | Same environment's Supabase project origin. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Same project's publishable key. The code also supports its legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`. |
| `IRL_AUTH_GOOGLE`, `IRL_AUTH_APPLE` | Optional. In Supabase mode, provider availability comes from the project's Auth settings and refreshes at most once per minute. Set either to `false` to disable that provider in the app. |
| `IRL_TERMS_URL`, `IRL_PRIVACY_URL` | Approved HTTPS document URLs or live, approved site-relative routes. Verify both destinations before enabling public registration. |

The existing database and Supabase Storage settings remain in use. Auth uses only the publishable key. Store credentials in the appropriate environment's configuration and never expose service-role configuration in client bundles.

For local testing, set `IRL_AUTH_SITE_URL` to the exact loopback origin used in the browser, including the port. Google and Apple OAuth store their PKCE verifier on that host. Add the corresponding callback URLs to the project's redirect allowlist. Activate Supabase mode for normal use after verifying the additive schema on the database used by that environment.

## Supabase Dashboard

1. In **Authentication → URL Configuration**, set **Site URL** to `IRL_AUTH_SITE_URL`. Add these exact redirect URLs for the environment. Replace `<app-origin>` with that same origin.

   ```text
   <app-origin>/auth/callback?from=login
   <app-origin>/auth/callback?from=register
   <app-origin>/auth/confirm
   ```

2. In the email provider settings, enable sign-ups and **Confirm email**. Use a password policy compatible with the app minimum of eight characters, an uppercase letter, a number and a symbol. The app enforces a maximum of 72 UTF-8 bytes. Set an agreed short JWT expiry and review refresh-token rotation, attack protection and Auth rate limits before enabling the mode.
3. Configure custom SMTP with an approved authenticated sender. In **Authentication → Email Templates**, use direct links to the app with the token hash. Disable email click tracking where it rewrites authentication links. Confirm delivery and test expired and repeated link use. The recovery link stages an HTTP-only cookie for up to 15 minutes and consumes the provider OTP on the reset form POST.

   ```text
   Confirm signup: {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email
   Reset password: {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery
   ```

Use the [Supabase SSR guide](https://supabase.com/docs/guides/auth/server-side/creating-a-client?environment=route-handler&framework=nextjs) and [custom email template examples](https://supabase.com/docs/guides/auth/auth-email-templates).

## Google Cloud

1. In Google Auth Platform, configure branding, support contact, audience and authorized domains. Add test users while the OAuth app is in testing. Request the default OpenID Connect scopes `openid`, `email` and `profile`.
2. Create a **Web application** OAuth client. Set **Authorized redirect URIs** to the exact Google callback shown by Supabase, normally `https://<project-ref>.supabase.co/auth/v1/callback`. The custom app's `/auth/callback` is on Supabase's allowlist in the previous section.
3. In **Supabase → Authentication → Sign In / Providers → Google**, enter the Google client ID and secret and enable the provider. Test a new verified account, returning account, collision, cancellation and blocked account in staging.
4. Complete applicable Google publishing and branding reviews before public use. [Supabase Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Google branding](https://developers.google.com/identity/branding-guidelines)

## Apple Developer

1. Enable **Sign in with Apple** on a primary App ID. Create a **Services ID** for the website and associate it with that primary App ID. Register the Supabase Auth callback hostname and full HTTPS return URL displayed by Supabase, normally `https://<project-ref>.supabase.co/auth/v1/callback`. Use the corresponding custom domain if the project uses one.
2. Create a Sign in with Apple key for that primary App ID. Use the Team ID, Key ID, Services ID and private key to generate the Apple client-secret JWT using the supported Supabase procedure. Enter the Services ID and generated secret under **Supabase → Authentication → Sign In / Providers → Apple**. Schedule rotation before the six-month maximum expiry. Keep the private signing key in secure operator storage.
3. Register approved sender domains or addresses for Apple's private email relay when emailing relay addresses. Test **Share My Email** and **Hide My Email**, a returning user, cancellation and account linking. [Supabase Apple setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-apple) · [Apple branding](https://developer.apple.com/design/human-interface-guidelines/sign-in-with-apple/)

## Identity, staging acceptance and rollback

- The proposed migration `prisma/migrations/20261225000100_add_supabase_identity/migration.sql` adds a nullable, unique Supabase UUID and an optional application token cutoff. Run Prisma schema validation and generation. Apply the additive database change only in an authorized environment after review. The application primary key and its relationship tables stay in place. The mapping is independent of email after linking.
- A user claiming a legacy profile registers with the email on the existing account, verifies it with Supabase and presents the existing IRL Now password on `/auth/link`. The conditional write binds the verified provider UUID to the original row. Supabase handles recovery of the new provider password. No legacy hashes were exported or imported in this iteration.
- For users who lost their legacy password, establish an approved support channel and verified recovery procedure before cutover. Require a verified Supabase identity plus documented independent proof of control of the original account. Use a second reviewer for manual bindings, check both IDs and current account status, and retain an auditable record with a reversible binding. When independent proof is unavailable, the record stays unlinked. The availability of this recovery channel is a cutover gate.
- A different verified address, including Apple's private relay, cannot safely identify an existing profile. Ask returning users to use the established email first. To offer identity linking across differing addresses, first design a flow initiated from an authenticated original account and validate it in staging. Review relay and case-insensitive email collision behavior before public use.
- Before release, test signup and email delivery, email login and recovery, both OAuth round trips, refresh, logout, password changes with two browser sessions, suspended/deleted users, legacy claiming and unchanged application relationships. Verify the approved legal URLs and onboarding destinations. Supabase-backed email editing is outside this iteration and the address is read-only in Settings when the provider is active.
- Use application suspension while access is being revoked. There is no app account-deletion workflow. Before an authorized hard delete of a linked application user, revoke the provider sessions and remove or disable that Supabase identity. Deleting only the application row leaves the provider identity eligible to provision a new profile on a fresh sign-in. Review this sequence in staging before enabling the mode.
- Logout clears the browser and asks Supabase to revoke that refresh session. Supabase bearer access tokens can remain valid until expiry. Password changes also advance an application token cutoff and request global refresh revocation. Confirm provider revocation in staging, including partial failures. If global revocation fails, a refresh session could still mint a later token. Keep expiry short and agree on operational monitoring and recovery for these failures. [Supabase sign-out behavior](https://supabase.com/docs/reference/javascript/auth-signout)
- Rehearse rollback before enabling real sign-ups. Stop new identity writes before reverting auth mode. Keep the mapping and app IDs. Switching the flag back restores legacy login for valid legacy credentials, but Supabase-only accounts cannot use that login. Plan continuity for those accounts and for password changes made since cutover. Retain mappings and application data through a rollback.
