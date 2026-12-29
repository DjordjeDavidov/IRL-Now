# IRL Now — existing web application

IRL Now is being developed incrementally from the existing SyncUp application. This is an established social application with profiles, posts, communities, activities, messaging and discovery, not a new scaffold.

The GitHub repository is [DjordjeDavidov/IRL-Now](https://github.com/DjordjeDavidov/IRL-Now), renamed from SyncUp. See [Progress](docs/PROGRESS.md) for the local checkout path and rename status. The npm package is `syncup`.

## Start here

Read [AGENTS.md](AGENTS.md) before making changes, then use these canonical repository documents:

| Document | Purpose |
| --- | --- |
| [Project plan](docs/PROJECT_PLAN.md) | Approved direction, current sprint, backlog status and sequencing |
| [Progress](docs/PROGRESS.md) | Append-only iteration history, validation evidence and handoff |
| [Design system](docs/DESIGN_SYSTEM.md) | Implementation companion to the existing design decision log; target versus current UI |

Current scope is **Sprint 10.1, staff portal development review**. See [Owner setup and staff authentication](docs/AUTH_SETUP.md#sprint-101-staff-portal) and [Progress](docs/PROGRESS.md). Commercial functionality remains sandbox infrastructure.

## Current implementation and approved target

| Area | Current implementation | Approved direction |
| --- | --- | --- |
| Web | Next.js 16.2.1 App Router, React 19.2.4, TypeScript 6.0.2 | Preserve the application and redesign incrementally |
| Data | PostgreSQL, Prisma 6.18.0, existing user IDs and relationships | Preserve identities and relationships through future changes |
| Authentication | Legacy email/password login remains the default. Supabase Auth SSR is available behind an environment flag. | Stage and review the [Supabase Auth cutover](docs/AUTH_SETUP.md) before enabling it for users. |
| Storage | Supabase Storage through server-side integration | Private Storage for new social and chat photos |
| Styling | Tailwind CSS 4.2.2 and global CSS; legacy dark SyncUp UI | Electric Iris / neutral design system; light, dark and system themes |
| Discovery | Database queries and Google GenAI-assisted ranking | Preserve current functionality during redesign |
| Mobile | Responsive web implementation | Web first; Expo/React Native afterwards |

Versions above describe the audited lockfile, not a recommendation to upgrade packages.

## Repository map

- `app/`: routes, layouts and API handlers.
- `components/`: client UI, navigation, forms, feed and chat components.
- `actions/`: server actions for authentication and application mutations.
- `server/`: authenticated user lookup, queries, messaging and storage.
- `lib/`: validation, projections, database/session helpers and AI services.
- `prisma/`: existing schema, migrations and seed scripts.
- `tests/user-data-security.test.cjs`: Synthetic regression suite for user-data boundaries, sessions, authorization, core activity behavior and Supabase Auth.

## Local development

Run commands from the Git repository root. The existing checkout has dependencies installed. For a fresh checkout, use the committed npm lockfile and provision configuration through the project's secure channel. Keep credentials out of documentation.

Configuration names referenced by the application include `DATABASE_URL`, `DIRECT_URL`, `SESSION_SECRET`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY`. Their values, validity and deployment configuration are not documented here. `.env*` files are ignored. Never expose service-role credentials or session secrets to client code.

For legacy sessions, provision `SESSION_SECRET` as 32 cryptographically random bytes encoded as 64 hexadecimal characters. Use a dedicated value per environment and the same value across its instances. Keep it in secret configuration. Existing cookies from the previous format require a fresh login. Rotating the key also requires users to sign in again. For registration, recovery and social sign-in, configure [Supabase Auth in an isolated environment](docs/AUTH_SETUP.md).

### Location services

Set `GEOAPIFY_API_KEY` and `LOCATION_SELECTION_SECRET` in server-only environment configuration, such as the ignored `.env.local` for development. Generate the selection secret as 32 random bytes encoded as 64 hexadecimal characters, separately from the session secret. Use the same selection secret across instances in one environment. Restart Next.js after applying the configuration. The server's built-in fetch calls Geoapify autocomplete and the explicit full-address search. A configured free project is sufficient. [Geoapify documentation](https://apidocs.geoapify.com/docs/geocoding/address-autocomplete/) · [Free plan and attribution](https://www.geoapify.com/pricing/)

The endpoint requires an active account and debounces in the browser. Per-process controls allow up to 24 requests per account per rolling minute, four requests per second across the process, and 1,500 requests per UTC day. A provider quota response pauses provider traffic for one minute. Coordinate limits across multiple replicas using shared counters or an appropriate provider-side quota before scaling. If configuration or quota is unavailable, supported local cities and manual venue text remain available.

The public map uses the existing `activity_public_locations` migration. The optional normalized venue metadata uses `20261227000100_add_public_location_metadata`, applied after the base migration. Both retain legacy text and users' data. Review and back up the explicitly authorized target before applying the migrations. Geocoding results retain Geoapify and data-source attribution.

Set server-side `IRL_DISCOVER_MAP_CACHE_SECONDS` to a value from 30 to 60 to tune Discover's in-memory map freshness. The default is 45 seconds. The activity endpoint still authorizes each request and sends `Cache-Control: private, no-store`.

### Messaging

Set `IRL_PRIVATE_CHAT_MEDIA_BUCKET` to a Supabase Storage bucket configured as private to enable new direct-message images. The app also accepts the existing `IRL_PRIVATE_POST_MEDIA_BUCKET` when no chat bucket is set and writes chat images under a separate prefix. The server authorizes reads per conversation. Historical public attachment links require a separate migration to private Storage.

Dedicated plan chat and connection notifications require `20261227000400_add_plan_chat_and_connection_notifications`. The migration and the `irl-private-chat-media` bucket are in place on the authorized hosted development project. Review each separate target before applying the migration or setting its private bucket. The Inbox, direct chat, community chat and existing notifications are available independently of that migration.

### IRL Now Mode

Apply the additive `20261227000600_add_irl_now_mode` migration after the existing schema on an authorized, backed-up target. Check and regenerate Prisma Client before enabling rollout. The application can serve its existing flows before the Now tables are present. Existing interest IDs stay valid. For catalog suggestions, review records in `now_interest_suggestions` and add approved interests and aliases in a reviewed catalog change.

The migration is applied to the verified hosted development project used by the local app. The public Vercel alias still returns 404 for `/now`. Verify that deployment’s database configuration separately before applying anything there. If a local Windows server holds Prisma's engine open, release the engine by stopping that dev server, regenerate the client, then restart the server.

Availability changes trigger reconciliation. The active Now workspace checks every 20 seconds while visible. Other signed-in pages reuse the 30-second navigation update while the account is available. For periodic reconciliation without open tabs, configure the deployment scheduler to send `POST /api/now/reconcile` with a Bearer credential matching the server-only `IRL_NOW_RECONCILE_SECRET` (at least 32 characters). Use a dedicated secret. No scheduler is provisioned by the migration.

Matching uses batches of up to 160 accounts and at most three distinct pending offers per person. The starting capacities are five for esports, four for other online formats and most meetups, and six for sports formats. One acceptance reserves a spot. The second opens the single private chat for that group. Remaining seats stay open until capacity, the start cutoff or a group decision closes recruitment. Availability ending revokes pending offers, while accepted commitments persist until a member leaves or the group ends. Ordinary scheduled plans occupy a one-hour compatibility window when no end is available. In-person matching uses coarse areas and conservative travel estimates in Belgrade, Novi Sad and Niš. Online matching ignores distance.

Deterministic rankings are the default. `IRL_NOW_GEMINI=true` opts into a cached format ranking only when the managed AI gateway is separately enabled. It sends only the local civil hour and accepts bounded scores for the three supported formats. `IRL_NOW_WEATHER=open-meteo` opts into city-centroid current weather for approved non-commercial development use. Both settings are off by default and fall back to deterministic matching. Review provider terms and cost before enabling them. [Gemini SDK request configuration](https://googleapis.github.io/js-genai/release_docs/interfaces/types.GenerateContentConfig.html) · [Open-Meteo weather API](https://open-meteo.com/en/docs) · [Open-Meteo terms](https://open-meteo.com/en/terms)

The optional database regression runs with the standard security suite when `IRL_NOW_TEST_DATABASE_URL` points at an empty local database named `irl_sprint7` or `irl_sprint7_…` on `127.0.0.1` with the app schema and Sprint 7 migration applied. The test creates and cleans up its synthetic rows.

### Moments and organic business updates

Use a private Supabase Storage bucket configured via the server-only `IRL_PRIVATE_POST_MEDIA_BUCKET` for new Moment and business photos. The authorized hosted development project uses `irl-private-post-media` with an 8 MiB limit and JPEG, PNG and WebP MIME types. The app checks the decoded image and re-encodes new photos as WebP without EXIF or embedded location data. Reads go through the app's authorization checks. Existing photo URLs retain their original storage behavior.

Apply the additive `20261228000100_add_moments_and_social_feed` migration only on a verified, backed-up target. Without it, existing ordinary Post functionality remains available while the new database-dependent features are gated.

Set server-side `IRL_MOMENTS_MAP_HOURS` to a whole number from 1 to 168. The default is 24 hours from publication. The map entry expires independently of the Moment, which remains available in eligible feeds and profiles until its author deletes it.

The social database regression runs with the standard security suite when `IRL_SOCIAL_TEST_DATABASE_URL` targets a disposable PostgreSQL database on `127.0.0.1`, named `irl_sprint8` or starting with `irl_sprint8_`, with the app schema and Sprint 8 migration applied. Use a separate loopback database for the Sprint 7 integration.

### Sprint 9 sandbox and measurement

The additive migration `20261228000200_add_sandbox_monetization` adds server-side accounting, membership, search alerts, campaign review and measurement. Apply it only to a verified target after a backup. Existing Free features and keyword search work independently of the commercial flags.

| Setting | Behavior |
| --- | --- |
| `IRL_AI_PROVIDER_ENABLED=true`, `IRL_AI_KILL_SWITCH=true` | Provider traffic is off by default. The kill switch takes precedence. Enable provider spend only after approval. `IRL_NOW_GEMINI=true` is an additional opt-in for optional Smart Invite context. |
| `IRL_AI_FREE_MONTHLY`, `IRL_AI_PREMIUM_MONTHLY` | Successful AI searches per account per UTC month. Defaults are 10 and 100. |
| `IRL_AI_DAILY_USD_MICROS`, `IRL_AI_MONTHLY_USD_MICROS`, `IRL_AI_SEARCH_MONTHLY_USD_MICROS`, `IRL_AI_NOW_MONTHLY_USD_MICROS` | Limits in USD millionths. Defaults are $2/day, $20/month total, $18/month Search and $1/month optional Now context. Unknown usage retains a conservative reservation. |
| `IRL_AI_PLATFORM_REQUESTS_PER_MINUTE`, `IRL_AI_ACCOUNT_REQUESTS_PER_MINUTE`, `IRL_AI_WARNING_PERCENT` | Provider attempts per rolling minute and an operational budget warning. Defaults are 25, 3 and 80%. |
| `IRL_AI_MODEL`, `IRL_AI_PRICE_VERSION` | The reviewed route uses `gemini-3.5-flash-lite`. The default catalog uses its published standard text pricing. Higher configured input/output rates use `IRL_AI_INPUT_USD_MICROS_PER_MTOK` and `IRL_AI_OUTPUT_USD_MICROS_PER_MTOK` with a dated `ops-YYYY-MM-DD` pricing version. Unknown models and invalid prices fail closed. [Gemini pricing](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite) |
| `IRL_COMMERCIAL_SANDBOX=true` | Requires a loopback app URL. Vercel is excluded. A production-mode build additionally requires a loopback database. Review only with synthetic accounts. |
| `IRL_SANDBOX_CHECKOUT=true` | Enables server-generated sandbox renewal, cancellation and refund events in Membership. No payment provider or card capture. Configure example EUR and RSD amounts through `IRL_SANDBOX_PREMIUM_EUR_MINOR` and `IRL_SANDBOX_PREMIUM_RSD_MINOR`. |
| `IRL_SANDBOX_PREMIUM_GIFT=true` | Also requires `IRL_PREMIUM_GIFT_ELIGIBLE_SINCE` as a date and an active, verified account with a personal profile. `IRL_PREMIUM_GIFT_DAYS` defaults to 90. The gift is one-time and does not renew. |
| `IRL_SANDBOX_PROMOTIONS=true` | Allows reviewed sandbox campaigns into eligible For You slots. Set `IRL_SANDBOX_CPM_EUR_MINOR`, `IRL_SANDBOX_MIN_BUDGET_EUR_MINOR` and `IRL_SANDBOX_MAX_BUDGET_EUR_MINOR` to change the illustrative price and budget range. Defaults are EUR 4 CPM and EUR 5–15. |
| `IRL_BUSINESS_ANALYTICS=true`, `IRL_ANALYTICS_SECRET` | Use a dedicated secret of at least 32 characters for account-bound measurement tickets and pseudonymous viewer keys. Analytics is off by default and supports account opt-out. The same secret is required for sandbox promotion measurement. `IRL_ANALYTICS_RETENTION_DAYS` defaults to 90. |
| `IRL_MONETIZATION_JOB_SECRET` | Provision a dedicated 32-character-or-longer Bearer secret to invoke `POST /api/monetization/reconcile` from an approved scheduler. Use the returned cursor for another page when present. Reconciles saved-search alerts, retention and expired sandbox campaigns. No scheduler is provisioned by the migration. |

For a development review, open Settings → Membership, save filters from Discover on a sandbox Premium account, and open Business Management → Insights and Promotions. Review and region-approval services require an active administrator independent of the business. Sprint 10 will add the admin screens. Insights describe eligible authenticated interactions and distinct reach. Map activity, participation and checkout data do not represent business visits or purchases.

Run the database regression with `IRL_MONETIZATION_TEST_DATABASE_URL` pointed at a disposable `127.0.0.1` database named `irl_sprint9_*` with the app schema and Sprint 9 migration applied. Keep the Sprint 7 and Sprint 8 regression URLs pointed at separate disposable databases.

The optional staff regression runs with `IRL_ADMIN_TEST_DATABASE_URL` set to a fresh disposable PostgreSQL database on `127.0.0.1` whose name starts with `irl_sprint10_`. Apply the app schema and `20261228000300_add_admin_portal_foundation` first. Test fixtures and their immutable audit entries stay in that disposable database.

| Command | Purpose / caveat |
| --- | --- |
| `npm run dev` | Start the existing Next.js development server |
| `npm run build` | Production build; writes generated artifacts; does not deploy |
| `npm start` | Serve a completed production build |
| `npm run typecheck -- --incremental false` | Typecheck without updating incremental build-info |
| `npm run test:security` | Synthetic checks for user projections, credentials, sessions and API authorization |
| `npm run lint` | Run ESLint with the repository flat configuration |
| `npx eslint <relevant-paths>` | Lint selected files during a scoped change |

`prisma:pull`, `prisma:generate` and `prisma:seed` also exist. They are not routine documentation checks: introspection/generation write files, and seeding writes database data. Some existing chat helpers also contain runtime schema-support routines; inspect these before attempting integration tests against a database. Do not assume a browser exercise is database-read-only.

## Security and continuity

Keep credentials on the server. Use the allowlisted selections and purpose-specific projections in `lib/user-projections.ts`; TypeScript prop types alone do not strip sensitive runtime properties. Email belongs only in the authenticated account settings payload among the current client user projections.

Before each task, verify branch, commit and local changes. Preserve uncommitted work, read the relevant documents and record the iteration outcome in Progress. Do not treat a target design or target authentication architecture as already implemented.
