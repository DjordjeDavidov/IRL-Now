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

## Cutover preflight — 2026-12-25

The configured application and direct database connections both point to the hosted Supabase project used for Auth. Read-only inspection confirmed that `public.users` includes repository demo seeds and accounts outside those seeds. `auth.users` was empty. The project's deployment role and the provenance of the other application accounts were unverified, so the configured database was treated as potentially live. No migration, account writes or authentication-mode change occurred.

Both required database columns and the `users_supabase_auth_id_key` index are absent. The generated Prisma Client already includes both fields. Schema validation and an offline Prisma diff confirmed that the prepared SQL adds only the nullable UUID, the nullable timestamp and the unique index. It performs no updates to user rows or relationship keys.

1. Identify and explicitly authorize an isolated development or staging project and its application database. Use synthetic fixtures. Escalate for approval if a target contains real user data.
2. Check that environment's migration history before applying the single prepared migration. Neither the Prisma nor the Supabase migration ledger was present on the configured database. Review baselining or other existing history before bulk migration commands. `prisma migrate deploy` applies all pending migrations. [Prisma deployment behavior](https://www.prisma.io/docs/orm/v6/prisma-migrate/workflows/development-and-production)
3. After applying the reviewed change on the authorized target, verify both types and nullability and confirm that the unique index covers `supabase_auth_id`. Check existing synthetic fixture IDs and relationship counts before and after. Regenerate Prisma Client if it lacks either field.
4. Point the development server to that database and Auth project. Set `IRL_AUTH_MODE=supabase` and `IRL_AUTH_SITE_URL` for that environment. Use the same origin in the browser and Supabase allowlist. Preserve the legacy path during acceptance.

### Development acceptance

Google OAuth initiation and PKCE were verified earlier. Complete the following on the authorized, migrated environment:

| Check | Expected result |
| --- | --- |
| Google registration | In a private browser window, open `/register`, choose **Continue with Google** and manually select a disposable Google test account new to the target. The callback opens `/onboarding`. |
| Google login | Complete the synthetic profile, log out, open `/login` and select the same Google account. The callback opens `/home` and reuses the same application UUID. |
| Email/password registration and login | Register using a controlled test inbox. Follow the confirmation link and verify `/onboarding`. Complete the profile, log out and log in by email, then verify `/home`. |
| Persistence and logout | Reload a protected page and open it in a second tab in the same browser session. Both retain access. Log out and reload both tabs. Protected pages redirect to login. |
| Existing account linking | Use a dedicated synthetic legacy account with known credentials and a recorded app UUID and related records. Verify the same email in Supabase, confirm the redirect to `/auth/link`, then supply the existing application password. The original UUID and related records are retained. An incorrect password leaves the account unlinked. |

## Sprint 5.6 onboarding and development signup

- Personal and Business share the same Supabase Auth identity and account-linking rules. Auth resolves a completed personal profile to Home, a completed Business path to Business Management, and incomplete onboarding to its saved checkpoint. A new business user retains the same application UUID when adding a personal profile later.
- The app accepts an immediate signup session only when Supabase actually issued it, the provider identity verifies, and Next.js is running in development at a loopback `IRL_AUTH_SITE_URL`. The legacy claim still requires the original application password. The immediate development signup branch cannot attach a legacy account. Business invitations are bound to an existing personal account UUID and require the recipient's acceptance. The public business contact email grants no authentication, recovery or ownership rights.
- On the authorized hosted development project, open **Authentication → Sign In / Providers → Email → Confirm email**, set it **Off**, and save. For a local Supabase stack, set `auth.email.enable_confirmations = false` in `supabase/config.toml` and restart the stack. Keep password recovery and the production project settings intact. Run signup from the loopback Next.js development server. [Supabase Auth providers](https://supabase.com/docs/guides/auth/general-configuration) · [Testing Auth flows](https://supabase.com/docs/guides/auth/testing-auth-flows)
- The authorized hosted provider reported Confirm Email **On** during this iteration. Dashboard access and a Management API credential were unavailable. No hosted setting was changed. Complete a fresh hosted development signup after changing it. Before public release, enable **Confirm email** and verify delivery, confirmation, password recovery and legacy-link behavior using approved test inboxes. [Supabase production checklist](https://supabase.com/docs/guides/security/production-checklist)
- Both Sprint 5 migrations are applied to the authorized hosted development database. The rollout verified row-level security and checked that `anon` and `authenticated` lack direct access to the seven new tables. The application connection can read all seven models. [Rollout and backup evidence](PROGRESS.md)

## Vercel production authentication

- The local development override sets `IRL_AUTH_MODE=supabase` and uses a loopback `IRL_AUTH_SITE_URL`. Both are absent when the same checkout resolves environment variables in production mode. Vercel needs its own **Production** settings. Set `IRL_AUTH_MODE=supabase`, `IRL_AUTH_SITE_URL=https://irlnow-three-lime.vercel.app`, and the URL and publishable key for the Supabase project that owns the intended live accounts. The app also accepts the project's legacy anon key. Vercel applies environment updates to a new deployment. [Vercel environment variables](https://vercel.com/docs/environment-variables/managing-environment-variables)
- Verify that `DATABASE_URL` and `DIRECT_URL` point to that same project's application database and that the intended identity mapping and onboarding schema are present. The dedicated 64-hex `SESSION_SECRET` is used by legacy sessions. It does not configure Supabase Auth. The verified local development project already has the identity and Sprint 5 schema. A Vercel environment must be identified before assuming it uses that database.
- In the intended Supabase project, set the live Site URL and allow the live `/auth/confirm` and `/auth/callback` destinations, including the login and registration callback variants. Keep email confirmation enabled for a public deployment. A redirect probe against the local development project accepted the loopback callback and fell back to localhost for both Vercel destinations. That project currently reports Google enabled and Apple disabled. [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
- Inspect the serving deployment and build logs, then check runtime logs for the `/register` and `/login` server-action requests. Both requests returned application-level errors on the live URL even though their HTTP responses were 200. [Vercel runtime logs](https://vercel.com/docs/logs/runtime)

## Authorized development cutover — 2026-12-26

The owner confirmed that the configured hosted Supabase project is for development/testing and approved the prepared migration. The app, direct database connection and Auth project matched. Before applying the SQL, a custom-format PostgreSQL backup captured the schema and data for all 34 `public` tables. Its archive inventory and full export were verified with `pg_restore`, and its SHA-256 digest was checked again before the migration. The access-restricted local copy is outside the Git checkout at `C:/Users/User/Desktop/SyncUp/.irl103-backup-20261225-233505Z/public-before-supabase-auth.dump`. There were no provider users at backup time. [Supabase backup guidance](https://supabase.com/docs/guides/platform/backups)

The two statements in `20261225000100_add_supabase_identity/migration.sql` committed in one transaction on the authorized database. Both nullable fields and the valid unique index were checked after commit. All 34 existing application tables, including the 27 existing user records and their relations, matched their pre-migration contents. This target had no Prisma or Supabase migration ledger, so the SQL was applied directly. Reconcile the baseline before any future bulk migration command on this target.

Supabase Auth is active at `http://localhost:3000` through the ignored `.env.development.local` override. The generated Prisma Client already had both fields. An initial callback exposed a stale Prisma Client in the running Next.js process. Reloading that process resolved the callback without an application code change. Legacy authentication remains available in the code.

| Development check | Actual result |
| --- | --- |
| Additive migration and record preservation | Passed. The transaction verified both column types, the unique index and unchanged original table contents. |
| Email confirmation and new-user redirect | Passed in Chrome using a Supabase Admin-generated signup link for a synthetic account. The existing callback provisioned the app account and sent it to `/onboarding`. The onboarding form saved the synthetic profile. |
| Email/password login and returning-user redirect | Passed. The same synthetic account reached `/home` with its original application UUID. |
| Session persistence and logout | Passed. Home and Settings remained available through refresh and navigation. Logout cleared the app session cookie and a direct Home request redirected to login. |
| Existing account linking | Passed with a synthetic legacy user. An incorrect password left the record unlinked. The correct legacy password linked the provider identity and preserved the original application and profile UUIDs. |
| Signup email delivery | Pending an approved test inbox. Supabase returned `email_address_invalid` for the reserved synthetic address used in the registration form. The Admin-generated signup link exercised confirmation without mail delivery. [Supabase Auth error codes](https://supabase.com/docs/guides/auth/debugging/error-codes) · [Supabase Admin signup links](https://supabase.com/docs/reference/javascript/auth-admin-generatelink) |
| Google registration and login | Pending manual test-account selection through the sequence above. Prior OAuth initiation and PKCE checks remain recorded. |
