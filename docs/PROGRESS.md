# Development progress and iteration history

Dates use Europe/Belgrade. Preserve previous entries; append corrections or superseding decisions rather than erasing history.

## Current handoff - 2026-12-29

- **Temporary development Owner provisioned.** `admin@example.test` is for development testing only and must be replaced before production. TOTP enrollment is still required.

- **Sprint 10.1 is implemented locally and in development review.** The single migration was applied after a verified backup. The 111-test suite and production build pass. A real Owner has yet to complete first sign-in.

- **Sprint 9 iterations 9.1–9.4 are implemented locally and in development review.** Verified development has the additive migration. All 106 regressions, the production build and authenticated loopback HTTP checks passed. Commercial activation remains off. The next phase is Sprint 10 — Administration & Platform Operations.

- **Sprint 8 iterations 8.1–8.5 are in development review.** The additive migration and private post media bucket are active on the authorized hosted development project. All 102 regressions and authenticated HTTP smoke checks passed. Browser screenshots and cross-viewport/theme acceptance remain open.

- **Sprint 7 is in development review.** The migration is applied to the verified hosted development database. The Home toolbar opens availability and Discover has no duplicate entry. The public Vercel alias still returns 404 for `/now`. Browser visuals and unattended reconciliation remain open. Sprint 8 now has a separate development review above.
- **Sprint 6 iterations 6.1–6.5 are in development review.** The authorized hosted development project has the plan-chat and notification migrations and private chat Storage. Authenticated plan chat, both connection notifications and private attachments passed rollout validation. Visual browser acceptance remains open.
- **Sprint 6 Business Account Review is implemented locally and in review.** Development testing covered onboarding and editing media, the team picker, the recipient Notification Center and the business dashboard. Browser and deployed review are open. The broader Communication & Notifications work retains its existing scope.
- **IRL-103 development migration is applied.** The owner authorized the configured development/testing project. A verified pre-migration backup is retained locally. Supabase Auth is active at `http://localhost:3000`. Synthetic email confirmation, login, redirects, persistence, logout and legacy linking passed. Google account selection and signup email delivery remain pending.
- **IRL-102/103/104 corrections** are implemented locally / Review. Google OAuth initiation passed from both auth screens with the configured Supabase project. The unified theme preference and revised landing examples are ready for review.
- **IRL-102 landing follow-up** is implemented locally / Review. The public page now includes sample search, an interactive Belgrade preview, example people/community/plan cards, a registration CTA and a footer. Approved Terms and Privacy Policy destinations are still required for release.
- Sprint **1**, combined iterations **1.2 and 1.3**, IRL-103 and IRL-104 implemented locally / Review. Supabase Auth cutover remains gated. Landing V2 and the public fictional demo remain available.
- Branch `main`, HEAD `e052b9a`. GitHub `DjordjeDavidov/IRL-Now`. Checkout remains at `C:/Users/User/Desktop/SyncUp/SyncUp`.
- Sprint 0 implementation is retained. Authenticated browser and database verification and private media storage enforcement remain open. IRL-003 reliability is deferred to later QA.
- Production readiness still requires provider and email delivery acceptance, recovery operations and approved legal URLs. See [Auth setup](AUTH_SETUP.md).
- **Sprint 3.6 is implemented locally and in review.** The shared location picker, directions and upcoming public plan heat extend the approved Discover map. Both map migrations are applied on the authorized hosted development database, which now contains nine labelled review fixtures. Sprint 4 — Communities 2.0 is next. Onboarding redesign remains deferred.
- **Discover Map performance hotfix** is implemented locally and in review before Sprint 5. The nine-gesture browser benchmark uses one initial activity request and zero movement requests.
- **Sprint 5.1–5.6 is implemented locally and in review.** Profiles, Connections, Match Details, business venues/events and Personal and Business Onboarding passed isolated review checks. Both hosted development migrations passed. Hosted registration without confirmation remains pending. Sprint 6 — Communication & Notifications follows Sprint 5 review.

## Sprint 0 handoff ? 2026-12-25

- Sprint **0**, branch `main`, HEAD `4135470657204c7b8991348f6b64d83bd0583ec4` (Dev start fix).
- GitHub repository is now [DjordjeDavidov/IRL-Now](https://github.com/DjordjeDavidov/IRL-Now), and local origin points there. Local checkout remains at `C:/Users/User/Desktop/SyncUp/SyncUp` because Windows reports the directory is in use. The intended local folder name is `IRL Now`.
- **IRL-012** documentation and Revision 7 reconciliation are complete locally. Original documentation and Design Logbook history are retained.
- **IRL-008 P0** is implemented locally and in review. Nine synthetic tests and a typecheck passed again. Authenticated browser validation is blocked pending a verified isolated test database.
- **IRL-009 P0** is implemented locally and in review. All 15 security tests, typecheck, targeted lint and a build with synthetic configuration passed. Staging validation and copied-cookie logout revocation remain open.
- **Final Sprint 0 stabilization is implemented locally and in review** for IRL-010, IRL-001, IRL-002 and IRL-011. Twenty-two synthetic tests, typecheck, lint and a build with synthetic configuration passed. Browser/database acceptance and private-media storage enforcement remain open.
- **Next major phase: Sprint 1 - Landing Page Redesign**, after review. IRL-003 AI search reliability is deferred to later QA.

## Historical baseline — repository audit

Source: preceding read-only audit in this development conversation. No repository documentation existed to retain; the following is a retrospective summary, not a claim that these checks were rerun today.

The application already had Next.js App Router pages, custom authentication, onboarding, profiles, posts, communities, activities, chat, notifications, search and AI-assisted ranking. The audit identified broad user records crossing client boundaries, inconsistent participant counting, an unfiltered count labeled upcoming, differing search visibility rules and an obsolete lint command. Design metadata and assets used SyncUp. These findings are not all fixed by IRL-008; unassigned follow-ups are listed in [Project Plan](PROJECT_PLAN.md).

## IRL-008 / iteration 1 — implemented locally, in review

Recorded retrospectively on **2026-12-25** from the prior implementation report and confirmed by the current source/test files. Base: `main` at `4135470657204c7b8991348f6b64d83bd0583ec4`. No commit or deployment was made.

### Scope and implementation

- Added `lib/user-projections.ts`: explicit Prisma allowlists and purpose-specific client projections for Navbar, settings, onboarding, profile editing, activity viewer and post composer.
- Replaced broad current-user lookup in `server/auth.ts` and added server-only boundaries in that module, `lib/prisma.ts` and `lib/session.ts`.
- Restricted user reads across `server/queries.ts`, `server/direct-messages.ts`, `lib/ai/services/ai-search.ts`, `app/api/search/route.ts`, activity/post detail pages and `actions/messages.ts`.
- Removed the broad public-profile user spread. Updated client callers across home, activity, explore, profiles, communities, chats, onboarding and settings. Removed the unnecessary onboarding email contract in `components/profile-setup-form.tsx`.
- Narrowed credential reads/writes in `actions/auth.ts`; password verification remains server-side. Password-update errors no longer return raw exception messages.
- Added `tests/user-data-security.test.cjs` and `npm run test:security` in `package.json`.
- Preserved IDs, schema, relationships, existing provider/authentication behavior and onboarding destinations. No redesign, migrations or repository rename.

### Validation evidence from the implementation iteration

| Check | Reported result |
| --- | --- |
| `npm run test:security` | **9 passed, 0 failed** |
| `npm run typecheck -- --incremental false` | Passed |
| `npm run build` | Passed: compilation, TypeScript and static generation |
| Direct ESLint on security/query implementation and tests | Passed |
| Broader ESLint | Existing baseline findings below |
| `git diff --check` | Passed |
| Authenticated browser / real database integration | **Not performed; outstanding** |

The nine synthetic checks cover:

1. Recursive exclusion of security fields by public/current-user query selections.
2. Client projections rejecting unexpected fields from overfetched synthetic users, including serialized payload checks.
3. Null/incomplete profile preservation.
4. Auth helper identity and safe profile alias preservation.
5. Login redirects for missing sessions and deleted users.
6. Login success/failure and home/onboarding destinations without returning credentials.
7. Registration normalization, session identity and onboarding redirect.
8. Server-side password-change verification and safe form-status responses.
9. Source guards for explicit user reads, nested relations, server boundaries and projected account props.

Tests mock Prisma, session and password operations. They do not exercise a real database or real bcrypt integration. No actual credentials or tokens are fixtures.

### Existing tooling blockers and remaining risks

- `npm run lint` invokes removed `next lint`. The direct ESLint CLI is the temporary fallback; the script was not changed in IRL-008.
- `app/home/page.tsx`: unescaped apostrophe (`react/no-unescaped-entities`).
- `app/activity/[id]/page.tsx`: `Date.now()` render-purity finding (`react-hooks/purity`). Both errors were independently reproduced against HEAD's pre-change source in IRL-008.
- Existing image-optimization and unused-disable warnings remain.
- Browser payload validation, review acceptance and any assessment of previously deployed exposure remain open.
- Session revocation, suspended-account enforcement, API error consistency, authorization/search visibility and activity-count correctness remain separate work; do not mark them fixed by this task.

### Browser acceptance checklist — pending

- Use disposable synthetic/staging users with complete and incomplete profiles, with authorization for any required database writes. Inspect runtime schema helpers first.
- Exercise login, registration/onboarding, settings/profile editing, Navbar, post composer, profile/feed, notifications, search and chat.
- Inspect RSC/client props and JSON responses: no password hashes, account security metadata, credentials or session tokens in user payloads; account email only where intentionally required for the account owner.
- Confirm behavior and redirects are preserved. Record sanitized results, environments and limitations; never paste real payload secrets.
- Append review results and acceptance separately from commit/deployment state.

## IRL-012 / iteration 1 — repository documentation workflow

Date: **2026-12-25**. Base: `main` at `4135470657204c7b8991348f6b64d83bd0583ec4`. Scope: documentation only; preserve all prior work.

### Inventory and reconciliation

- Searched the workspace including hidden/ignored project files while excluding dependencies, build output and Git internals; inspected applicable ancestor instruction paths and local Git history for Markdown/text/docs paths. No existing project documentation equivalents were found in the repository. Existing source comments, scripts, migrations and Git history were left intact.
- Found and read the full [IRL Now — Design Logbook](https://chatgpt.com/space/page_c49ea65b33b08191808cf968a0caf51a), v1.6 (2026-12-23), Page sequence 6. Preserved that Page and its original filename/title, asset references and version history; did not create another UI decision log.
- Reconciled its approved colors/navigation with legacy repository styling. Preserved tentative statuses: Inter candidate, working brand assets, proposed dimensions/motion and unapproved screen designs.
- Recorded Supabase Auth as the approved target from the current user request while retaining custom auth as current implementation.
- Separate Product Backlog/Roadmap was not located through local discovery or bounded accessible Page searches. Asked for its path/link. Exact later ticket IDs, priorities, sprint schedule and acceptance criteria remain pending rather than invented.

### Documents established

- `README.md`: entry point, identity, implementation/target distinction, repository map, commands and documentation links.
- `AGENTS.md`: mandatory pre-task reading, scope/security rules and progress update after every iteration.
- `docs/PROJECT_PLAN.md`: sources, decisions, Sprint 0 ledger, reconciliation gaps, sequencing and iteration/acceptance structure.
- `docs/PROGRESS.md`: this history, IRL-008 evidence and current handoff.
- `docs/DESIGN_SYSTEM.md`: repository implementation companion to the existing design authority, approved palette and explicit current gaps.

### Validation and outcome

- Documentation review: relative links, required files, decision/status consistency and preservation of existing work checked in this iteration.
- Preservation check: pre-existing tracked and untracked non-ignored files fingerprinted before writing docs and compared afterwards; no existing file content changed.
- No application tests/build/lint rerun for this documentation-only change. IRL-008 check results above are carried-forward evidence, not newly executed results.
- No application functionality, dependency, CSS, schema, migrations or environment changes; no rename, commit, push or deployment. No external Page edited.
- Status: documentation implemented locally / in review. Full backlog reconciliation remains pending the missing source. Next: incorporate that source and complete IRL-008 browser validation/review before choosing the next numbered security task.

## IRL-012 / iteration 2 ? Revision 7 reconciliation and IRL-008 validation follow-up

Date **2026-12-25**, Europe/Belgrade. Branch `main`, base `4135470657204c7b8991348f6b64d83bd0583ec4`. The checkout started with uncommitted IRL-008 and documentation work.

- Read the five repository docs, the full Design Logbook v1.6 and the [supplied Revision 7](../IRL_Now_Product_Backlog_and_Roadmap.md). Updated the existing plan and progress log with the Sprint 0 IDs, priorities, delivery sequence and implementation status. The approved design rules remain in the existing design files.
- Updated README and AGENTS for the authorized GitHub rename. The GitHub API returned the same repository ID after renaming, and the local origin now points to the new URL. The intended local destination is `C:/Users/User/Desktop/SyncUp/IRL Now`, separate from the existing Desktop brand-assets folder. Both in-workspace rename attempts failed with a Windows file-in-use error. The checkout remains at its original path.
- IRL-008 verification this iteration: `npm run test:security` passed 9/9 and `npm run typecheck -- --incremental false` passed. Implementation build and targeted lint results are retained as prior evidence.
- Authenticated browser validation is **blocked**. The configured databases are remote and their test isolation is unverified. No separate test configuration or ready synthetic environment was found, and the Docker engine was unavailable. Chat paths can attempt schema changes if supporting columns or tables are absent. No configured database connection, browser exercise, schema change or production test was performed. Actual browser/RSC/API payload exclusion and end-to-end flows remain unverified.
- The local patch stays in review. No application implementation, commit, push or deployment occurred. Next task is **IRL-009 ? Session Security**, which has not started. Keep the IRL-008 browser acceptance gate open.

## IRL-009 / iteration 1 - Session Security

Date **2026-12-25**, Europe/Belgrade. Branch `main`, base `4135470657204c7b8991348f6b64d83bd0583ec4`. Implemented locally and in review. Existing IRL-008 projections, user IDs and database relationships are retained.

- `lib/session.ts` requires a dedicated 32-byte key encoded as hex. It verifies the signature, version, UUID and expiry before looking up the active account and checking the credential binding. The stored password hash stays server-side. Old-format cookies require a fresh login.
- `server/auth.ts` filters the page/action user read by active status. Protected APIs share the active-account session check. Chat read and notifications now return JSON 401 for rejected sessions. Internal query and storage modules are server-only and no longer export Server Actions.
- `actions/auth.ts` uses generic login and registration errors. Missing and suspended accounts follow a synthetic bcrypt comparison at the current work factor. A conditional password write prevents overwriting a concurrent change. A successful change invalidates old cookies and refreshes the current browser session when possible.
- Logout clears the browser cookie. Revoking a copied cookie at logout needs shared session or revocation state. A PostgreSQL implementation would need a schema change. Revisit this with Supabase Auth. Shared credential throttling remains open. Suspension blocks sessions while the account is suspended. Reinstatement alone does not revoke a still-valid cookie.
- `npm.cmd run test:security` passed 15/15, including the original nine IRL-008 checks. New checks exercise real cookie signing and verification, mocked account lookup, credential transitions and all six API handlers. `npm.cmd run typecheck -- --incremental false`, targeted ESLint and `git diff --check` passed. Next production build passed with synthetic settings and loopback service endpoints.
- Authenticated browser and database validation remain pending a verified isolated environment. No production testing, migration, provider change, commit, push or deployment. For rollout review, provision the dedicated key consistently and account for existing users needing to sign in again.
- Next task is **IRL-010 - Search/participation authorization and data minimization**. It has not started.

## Sprint 0 final core stabilization / iteration 1 - IRL-010, IRL-001, IRL-002 and IRL-011

Date **2026-12-25**, Europe/Belgrade. Branch `main`, base `4135470657204c7b8991348f6b64d83bd0583ec4`. Changes are local and in review. Existing IRL-008/009 session and projection protections are retained.

- IRL-010: `server/content-access.ts` centralizes account status, bilateral blocks, private-profile audience, community membership and activity invite predicates. Existing followers/friends means a follow in either direction. A private activity inside a community must pass both audience gates. Private communities cannot be self-joined. Feed, Discover, activity and post detail, profile, community, notifications and search reads use scoped filters. Post interactions, community entry points, feedback and activity participation use server-side checks.
- AI search sends public eligible candidates and the submitted query. Viewer profile/preferences, inferred compatibility and raw post previews were removed from its provider payload. App-side match calculations remain available. Search failures use generic responses. IRL-003 model reliability is deferred to later QA.
- IRL-001: organizer and guests are counted from confirmed participant rows. `server/activity-participation.ts` serializes joins and leaves with a PostgreSQL activity row lock in a Read Committed transaction and retains composite uniqueness. Capacity, duplicate detection and status updates run inside the transaction. No schema change.
- IRL-002: `server/queries.ts` gives the community total and six-entry chronological preview the same visible, future OPEN/FULL predicate. Changes to a plan revalidate community and discovery surfaces. Full activities stay visible with joining disabled.
- IRL-011: `npm run lint` now invokes ESLint using the existing flat config. Fixed small JSX, event timing and state update findings. Extended the existing Node test script with synthetic policy, count/preview, participation, AI payload and error regressions.

Validation: `npm.cmd run test:security` passed **22/22** (15 prior, 7 new). `npm.cmd run typecheck -- --incremental false`, `npm.cmd run lint` (0 errors, 8 warnings), Next production build with synthetic keys and loopback service endpoints, and `git diff --check` passed.

Blocked validation: a verified isolated PostgreSQL/browser environment was unavailable. The concurrency fixture simulates the locking contract. Verify actual PostgreSQL contention, browser behavior, migrated production data assumptions and any stale legacy FULL statuses separately. App access checks withhold restricted media URLs, but already issued URLs for public Supabase buckets require an approved private-bucket/signed-delivery change for object-level access control. No production data was used.

No migrations, provider changes, commit, push or deployment. Next major phase is **Sprint 1 - Landing Page Redesign** after this iteration is reviewed.

## Sprint 1 / iteration 1.1 - IRL-102 Landing Page Redesign and Brand Foundation

Date **2026-12-25**, Europe/Belgrade. Branch `main`, base `4135470657204c7b8991348f6b64d83bd0583ec4`. Implemented locally and in review. This iteration follows the user-provided Landing V2 board and Design Logbook v1.6. Existing Sprint 0 work remains in the checkout.

- `app/page.tsx` delivers the two-column desktop landing, stacked tablet layout and distinct iris mobile welcome. It retains the authenticated redirect to `/home` and links to existing `/register` and `/login` routes.
- `app/demo/page.tsx` is public and read-only, with six fictional plans and category filters using query parameters. It opens independently of account data. The homepage preview shows illustrative cards and has no participation actions.
- `components/landing/` contains the reusable public header, showcase, category data and CSS tokens. Public pages honor the system color scheme, include focus and pressed states, and respect reduced motion. Authenticated styling remains on the legacy foundation.
- `public/brand/` contains the user-provided Wordmark 01, Favicon 01 (SVG/ICO) and App Icon 05 (Apple touch icon). `public/brand/fonts/` contains [Inter 4.1](https://github.com/rsms/inter/tree/v4.1) and its license. `public/landing/` contains six WebP photos, two fictional WebP portraits and the illustrative vector map.

### Validation

- `npm.cmd run test:security` passed **22/22**. Typecheck passed. `npm.cmd run lint` passed with **0 errors and 8 existing warnings**. The production build passed with synthetic service configuration. `git diff --check` passed.
- Local headless Chrome checked 375, 390, 768, 1024 and 1440 CSS px, including expected hero ordering, route links, visible image loading and no horizontal overflow. Dark palette and visible keyboard focus were verified at 390 and 1440. The demo's default list and category filter work. Existing login/register routes and the supplied brand icons returned HTTP 200.
- Review captures are in [docs/review/irl-102](review/irl-102). [Desktop](review/irl-102/desktop-1440.png), [tablet](review/irl-102/tablet-768.png), [mobile](review/irl-102/mobile-390.png), [desktop dark](review/irl-102/desktop-dark-1440.png).
- Authenticated browser validation remains pending an isolated database. Mobile results are Chrome viewport emulation. The preview map and photos show illustrative content. No real account data, migrations, pushes or deployments were involved.

Next iteration is **Supabase Auth migration**, separately scoped.

### Photo asset provenance

The built-in ImageGen tool produced the following source images. They were resized and encoded to WebP for the public landing/demo. The two portrait panels were cropped to separate avatar files. The reference and supplied brand assets were preserved.

- **gaming** Use case: photorealistic-natural. Asset type: IRL Now landing photo for a responsive activity tile and illustrative demo. Over-the-shoulder candid shot of a young adult in headphones seated at a competitive gaming cafe PC, rich violet monitor light, dark modern room, three-quarter view. Screen graphics abstract no UI text. Wide composition, figure on the left and screens to the right. High-quality authentic editorial photograph, realistic skin and textures, landscape 3:2. Edge-to-edge photo only, no captions, typography, logos, borders, frames, watermarks, UI or graphic overlays.
- **movies** Use case: photorealistic-natural. Asset type: IRL Now landing photo for a responsive activity tile and illustrative demo. View from the back of a small independent cinema filled with seating and a few out-of-focus silhouettes, deep red velvet seats and red curtains illuminated at front, an intimate film night. Framed as editorial lifestyle photo, no readable screen. High-quality authentic editorial photograph, realistic skin and textures, landscape 3:2. Edge-to-edge photo only, no captions, typography, logos, borders, frames, watermarks, UI or graphic overlays.
- **basketball** Use case: photorealistic-natural. Asset type: IRL Now landing photo for a responsive activity tile and illustrative demo. Three young adult friends playing pickup basketball beneath an outdoor hoop on a tree-lined city court at golden hour, dynamic candid mid-game, warm light, hoop in upper center. Urban recreational courts. High-quality authentic editorial photograph, realistic skin and textures, landscape 3:2. Edge-to-edge photo only, no captions, typography, logos, borders, frames, watermarks, UI or graphic overlays.
- **karting** Use case: photorealistic-natural. Asset type: IRL Now landing photo for a responsive activity tile and illustrative demo. A helmeted go-kart driver in black track gear leaning into the turn of an indoor karting track, low camera, warm amber overhead lights, helmet and kart clear in the center. High-quality authentic editorial photograph, realistic skin and textures, landscape 3:2. Edge-to-edge photo only, no captions, typography, logos, borders, frames, watermarks, UI or graphic overlays.
- **music** Use case: photorealistic-natural. Asset type: IRL Now landing photo for a responsive activity tile and illustrative demo. Crowd at a small indoor live music show with vivid violet spotlights cutting through theatrical haze, dark silhouettes at the bottom, no recognizable performers or signs. High-quality authentic editorial photograph, realistic skin and textures, landscape 3:2. Edge-to-edge photo only, no captions, typography, logos, borders, frames, watermarks, UI or graphic overlays.
- **food** Use case: photorealistic-natural. Asset type: IRL Now landing photo for a responsive activity tile and illustrative demo. Close view across a table of friends sharing steaming noodles, chopsticks over ceramic bowls, amber restaurant light, candid hands and warm texture, no signage. High-quality authentic editorial photograph, realistic skin and textures, landscape 3:2. Edge-to-edge photo only, no captions, typography, logos, borders, frames, watermarks, UI or graphic overlays.
- **portraits** Use case: photorealistic-natural. Asset type: IRL Now landing photo for small circular profile previews. A compact two-panel contact sheet of two distinct fictional adult friends photographed separately in warm outdoor light, first panel young man with curly brown hair viewed in three-quarter profile, second panel young woman with dark hair smiling softly. Exactly two equal-width panels side by side, centered heads at same height and clear vertical seam, no dividers, no whitespace. High-quality authentic editorial photograph, realistic skin and textures, landscape 3:2. Edge-to-edge photo only, no captions, typography, logos, borders, frames, watermarks, UI or graphic overlays.

## Sprint 1 / iterations 1.2 and 1.3 - IRL-103 Supabase Auth and IRL-104 Login/Register

Date **2026-12-25**, Europe/Belgrade. Branch `main`, base `4135470657204c7b8991348f6b64d83bd0583ec4`. Existing Sprint 0 and IRL-102 work was preserved. Status is implemented locally / Review. Cutover has not occurred.

- `app/login/`, `app/register/` and `components/auth/` share the approved responsive Electric Iris layout, wordmark, fictional map artwork, Inter and semantic light/dark tokens. `/forgot-password`, `/check-email`, `/reset-password` and `/auth/link` use the same shell. Registration collects email and password. Existing onboarding collects profile data. Supabase provider buttons use official assets, a pending state and environment gates.
- `actions/supabase-auth.ts`, `lib/auth/`, `lib/session.ts`, `proxy.ts` and the auth route handlers implement provider email/password, verification, recovery, SSR cookie refresh, server-side verification, OAuth callback and logout paths. Legacy sign-in remains the default. Supabase mode requires explicit configuration and does not accept legacy session cookies. The existing authorization layer receives the original app user UUID and checks active status. Supabase mode also makes the provider-managed email read-only in Settings.
- `prisma/schema.prisma` and `prisma/migrations/20261225000100_add_supabase_identity/migration.sql` prepare a unique nullable provider UUID and optional password-change token cutoff. Existing profiles and relationships keep their application user IDs. Legacy account claims require a confirmed provider identity and the legacy password with an atomic credential check. No hash import or email-only claim was implemented. The cutover runbook documents support-assisted recovery for lost legacy passwords, email aliases, revocation failure modes and rollback.
- `tests/user-data-security.test.cjs` passed **33/33** via `npm.cmd run test:security` (22 existing and 11 new synthetic checks). `npm.cmd run typecheck -- --incremental false`, `npm.cmd run lint` (0 errors, 8 existing warnings), production build with synthetic loopback service configuration and `git diff --check` passed. `prisma validate` and isolated `prisma generate` passed. Regeneration in the checkout's usual output hit a file lock on the Windows query engine. Refresh the standard generated client when the engine is released, before database-backed review.
- Headless Chrome verified both pages at **375, 390, 768, 1024 and 1440 px**, with dark checks at 390 and 1440 px. Checked layout, navigation, focus, password reveal, autocomplete, password validation, recovery page states, sanitized auth error redirects and public landing/demo availability. An isolated HTTP check confirmed the unconfigured provider controls are disabled and a malformed session cookie is redirected from Home and Settings. Review images are in [docs/review/irl-103-104](review/irl-103-104/). The screenshots show provider controls with synthetic flags for visual review only.
- **Blocked for staging**: Apply and verify the proposed migration on a separate database. Exercise real email delivery/verification/recovery, Google and Apple round trips, session refresh and revocation, legacy claims and protected data behavior against that environment. Google and Apple setup were not verified. An approved support recovery process and real Terms of Service and Privacy Policy URLs are needed before release. See [Auth setup](AUTH_SETUP.md) for the provider checklist and cutover/rollback gates.

No migrations, production access, commit, push or deployment. Next iteration is **Onboarding redesign**.

## IRL-102 / iteration 2 - Landing follow-up

Date **2026-12-25**, Europe/Belgrade. Branch `main`, base `4135470657204c7b8991348f6b64d83bd0583ec4`. Implemented locally / Review. This work uses the three responsive boards and combined light/dark board supplied in the follow-up request.

- `app/page.tsx` appends the sections after the original hero and category strip. `components/landing/landing-extension.tsx` and its CSS module provide the three section layouts, Iris registration banner and footer, using the existing wordmark and public Inter/type and color foundations.
- `landing-search-preview.tsx` presents the sushi and karaoke example, three selectable queries, editable local keyword search, an empty state and expandable fictional records. Explore Discover links to the existing protected `/explore` route.
- `landing-map-preview.tsx`, `preview-data.ts` and `public/landing/belgrade-preview.svg` provide a schematic map with a fixed example calendar, interactive category and date filters, photo pins, filtered moment clusters, zoom/reset and an illustrative heat overlay. All data and map rendering are local. The production Discover map and live AI integration are outside this iteration.
- The banner links to `/register` and the footer links to `/demo`. Terms and Privacy are displayed as pending when their existing configuration keys, `IRL_TERMS_URL` and `IRL_PRIVACY_URL`, have no valid destinations. Approved legal documents remain a release blocker.

Validation used synthetic service configuration and CSS viewport emulation. Browser captures are in [review/irl-102-follow-up](review/irl-102-follow-up/). The browser check covered light and dark at 375, 390, 768, 1024 and 1440 CSS px. It verified section order, responsive card placement, visible images, navigation and the absence of horizontal overflow. Interaction checks exercised keyboard query submission, suggestions, result disclosures, map markers and clusters, categories and dates, zoom/reset, and heat toggle. The request log for the landing preview showed no external or application API calls.

Commands: `npm.cmd run test:security` passed **33/33**. `npm.cmd run typecheck -- --incremental false`, `npm.cmd run lint` (0 errors and 8 existing warnings), `npm.cmd run build`, and `git diff --check` passed. Existing uncommitted authentication work was retained. No migration or deployment.

### Photo asset provenance

Both photos were created using built-in ImageGen and encoded locally as 900 × 600 WebP files. Other photos and Mina's portrait are reused from IRL-102.

- [Sushi cover and map thumbnail](../public/landing/sushi.webp). Prompt: “Use case: photorealistic-natural. Asset type: responsive IRL Now fictional Sushi and karaoke sample activity cover and small map thumbnail. Generate one original editorial food photograph, landscape 3:2. Close-up of chopsticks lifting a salmon and avocado maki roll from a dark ceramic plate with several vibrant salmon and avocado rolls beside it, small warm urban sushi bar in soft focus, warm amber indoor lighting, rich natural texture in the rice and salmon. Keep the sushi and lifted roll clustered near the middle so they read in round and wide crops. Visually rich, photographic, plausible food styling. No writing, logos, text, people, watermarks, borders or graphic overlays.”
- [Luka cover](../public/landing/luka.webp). Prompt: “Use case: photorealistic-natural. Asset type: wide IRL Now search result cover photo for Luka, a wholly fictional adult person. One candid editorial lifestyle portrait of a smiling young adult man with loose dark brown curls and dark hoodie, laughing lightly and looking toward someone off-camera. Upper body in frame from mid-chest upward, photographed from straight at eye level from a few feet away, realistic natural skin and warm expression. Outdoor contemporary Belgrade café terrace softly blurred in neutral late afternoon light, photographic detail. Landscape 3:2, with the face at center-right and enough room all around it for crops at 2:1 and 1.4:1 without losing face or hair. Balanced authentic lighting. No writing, logos, watermarks, decorative graphics, borders, or additional visible people.”

Next iteration is **Onboarding redesign**.

## IRL-102 / iteration 3 and IRL-103/104 follow-up - Landing examples, Google and theme

Date **2026-12-25**, Europe/Belgrade. Branch `main`, base `fb72d640ed6ac18f23dd9d285051d18aeba72e0a`. Implemented locally / Review.

- The original Google buttons used a local flag even when Google was enabled at Supabase. The running localhost instance also had legacy auth mode and no configured app callback origin. `lib/auth/providers.ts` now reads provider availability from the configured project's public Auth settings in Supabase mode. Both Login and Register use the existing OAuth action and PKCE callback. App flags may disable either provider explicitly. The configured project reported Email and Google enabled, Apple disabled, and email confirmation enabled.
- A read-only schema check of the configured database found neither `supabase_auth_id` nor `auth_tokens_valid_after`. In a separate local run with Supabase mode and a loopback callback origin, both Google controls reached Google's authorization endpoint through the configured project. The browser held an HTTP-only PKCE verifier, sent the expected app callback URL, and received a successful Google HTTP response. Local cancellation returned to the originating screen. Full sign-in, registration, callback completion and redirect-allowlist acceptance remain pending a migrated development database and a test account. The existing developer session mode was kept in place. No migration or user record change was made. See [the auth setup and migration gates](AUTH_SETUP.md).
- Landing and shared auth illustrations use a group activity photo and explicitly label the percentage as an activity or interest match. Alex's example profile includes a new portrait, hiking, photography, horror films and a short bio. The demo and previews include tennis, photo walks, language exchange and live music. Gaming and karting remain available in the fictional demo.
- `app/layout.tsx` applies the validated theme cookie in server-rendered HTML. `components/theme-preference.tsx` provides the shared System, Light and Dark controls. Landing, account pages and legacy app styles use the same preference. The app retains the legacy layouts and their shared surfaces use the themed palette.
- Headless Chrome verified all three public pages in light and dark at 375, 390, 768, 1024 and 1440 CSS px. Verified client navigation, reload persistence, the server-rendered preference, automatic updates after changing the device scheme, provider artwork, sample content and the legacy palette on a synthetic fixture. No authenticated browser session was used for the legacy palette check.
- `npm.cmd run test:security` passed **36/36**. Typecheck, production build and `git diff --check` passed. ESLint reported 0 errors and 8 existing warnings. No commit, push, deployment or Onboarding Redesign work.

### ImageGen assets

The following built-in ImageGen outputs were optimized as local WebP files.

+- [hiking.webp](../public/landing/hiking.webp). “Use case: photorealistic-natural. Small horizontal website photo of four fictional adult friends with a mix of genders hiking together near Belgrade. Candid moment on a woodland overlook, all four clearly part of the same relaxed group, wearing daypacks, talking about a trail map and one holding a camera. Friends in an activity, not a romantic or couple pose. Frame from waist up with everyone visible, leave some room around faces, green and golden natural daylight, human editorial photography. Landscape 3:2, no lettering, branding or graphic overlays.”
- [alex.webp](../public/landing/alex.webp). “Use case: photorealistic-natural. Fictional profile avatar for Alex, an adult Belgrade hobby photographer and weekend hiker. A friendly thoughtful person with short dark hair and round glasses, light windbreaker, smiling slightly at the camera outdoors beside trees. Casual editorial photo, natural skin texture and overcast daylight, centered loose head-and-shoulders crop suitable for a circular avatar, single person. Square, no text, branding or graphic overlays.”
- [language.webp](../public/landing/language.webp). “Use case: photorealistic-natural. Landscape 3:2 editorial photo for a fictional Belgrade language-exchange meetup. Five adult friends at a long communal table in an independent coffee shop, exchanging conversation and notes, ceramic cups, one open blank notebook. Natural candid group scene, warmth, broad participation, no romantic posing. Soft window light, realistic textures, no legible text, logos or graphics.”
- [tennis.webp](../public/landing/tennis.webp). “Use case: photorealistic-natural. Landscape 3:2 editorial photo for a fictional social tennis meetup. View across a clay tennis court at a low angle near golden hour, two adult recreational players on opposite sides of a net warming up, visible rackets and a tennis ball, friendly everyday community sports scene. Strong simple composition with visible court markings for a map thumbnail, natural light, no logos, text or graphic overlays.”

## IRL-103 / iteration 3 - Cutover preflight

Date **2026-12-25**, Europe/Belgrade. Branch `main`, base `7aa6f872bb7ad3ab1ec2f29f5b5d13b1f170e654`. Clean working tree at start. The application-side integration remains in review. Database cutover is blocked.

- Confirmed that the configured application and direct database connections target the same hosted Supabase project as Auth. A PostgreSQL read-only transaction returned schema metadata and population booleans only. It found `public.users` rows both inside and outside the repository seed convention, an empty `auth.users` table, neither identity column, no identity index and no Prisma or Supabase migration ledger. An isolated environment could not be verified. The local Docker engine and Supabase CLI were unavailable.
- Reviewed `prisma/migrations/20261225000100_add_supabase_identity/migration.sql`. It adds a nullable UUID and timestamp plus a unique UUID index, with no DML or key changes. `prisma validate` and an offline datamodel diff passed using synthetic connection strings. The currently generated Prisma Client already exposes both fields, so regeneration was unnecessary for this preflight.
- `npm.cmd run test:security` passed **36/36** and `npm.cmd run typecheck -- --incremental false` passed. The previous Google redirect and PKCE checks were carried forward and were not repeated.
- No migration, test accounts, Auth mode change, deployment or production data write. End-to-end Google and email registration/login, onboarding and Home redirects, session persistence/logout and legacy linking remain pending. The [cutover setup](AUTH_SETUP.md) records preconditions and manual Google account selection.
- Next action is explicit authorization for an isolated development or staging target, followed by the single-migration and acceptance checks.

## IRL-103 / iteration 4 - Authorized development migration and browser validation

Date **2026-12-26**, Europe/Belgrade. Branch `main`, base `7aa6f872bb7ad3ab1ec2f29f5b5d13b1f170e654`. The earlier cutover preflight documentation was already uncommitted and was preserved.

- The owner confirmed that the configured hosted database is for development/testing and authorized the prepared additive SQL. Verified that the app and direct connection matched the Auth project. Backed up the 34 `public` tables with PostgreSQL 17.12, checked the `pg_restore` inventory and full export, and verified the archive digest before migration. The local backup path is recorded in [Auth setup](AUTH_SETUP.md).
- Applied only `20261225000100_add_supabase_identity/migration.sql` in one transaction. Verified the nullable UUID and timestamp and the valid unique index. Compared original row contents in all 34 tables and confirmed that all 27 existing application users and related records were unchanged. Neither a migration ledger nor the legacy auth implementation was changed.
- Enabled development-only Supabase Auth at `http://localhost:3000` via the ignored environment override. The complete Prisma Client was already generated. Reloaded Next.js after the first browser callback exposed an older client still held in the running process. The application source was unchanged.
- The live development browser passed the synthetic Supabase signup-link confirmation, new-user onboarding redirect and submission, returning-user email/password sign-in and Home redirect, persistence through refresh and navigation, and logout. A synthetic legacy account rejected an incorrect legacy password and linked using the correct password while preserving its user and profile UUIDs.
- Public email signup was exercised with a reserved synthetic address and Supabase returned `email_address_invalid`. Signup email delivery awaits an approved inbox. The test used the official Admin-generated signup link to validate the session and confirmation path. Google registration/login awaits manual selection of a disposable Google account. A read-only checkpoint found no completed Google identity.
- Three synthetic provider accounts and two linked synthetic app users were retained for review. One provider account came from diagnosing the pre-reload callback failure.
- `npm.cmd run test:security` passed **36/36**. `npm.cmd run typecheck -- --incremental false` passed. No reset, deletion of existing users, production data changes or deployment.

## Sprint 2 / iteration 2.1 - Home Feed V2 and responsive application navigation

Date **2026-12-26**, Europe/Belgrade. Branch `main`, base `7aa6f872bb7ad3ab1ec2f29f5b5d13b1f170e654`. The existing uncommitted Auth Setup, Project Plan and Progress changes were preserved. Status **Implemented locally / In review**.

- Applied the supplied Home Feed V2 design to `app/home/`. Desktop has a compact application rail and the plans, people and communities panels. The tablet and phone layout uses the compact header, next plan and fixed bottom navigation. `components/application-navigation/` provides the reusable navigation, account drawer, existing composer and shared unread counts. `components/home/` and the compact post card use the shared Electric Iris tokens and Inter.
- `server/queries.ts` and `server/home-filters.ts` compose existing authorization rules for the two feed tabs, upcoming local activities and confirmed plans. For you retains the existing visible feed order. Following limits it to accounts the viewer follows. Nearby prioritizes Belgrade calendar days, then existing activity preferences, interest overlap and community relevance. Your plans links to the existing profile Activities tab. Recommendations reuse existing matching and community ranking, with actual profile routes and member counts. Post sharing opens the protected post route through native sharing, clipboard or a copyable field.
- `app/auth/link/page.tsx` now provides visible legacy password recovery guidance and a separate link to reset the new sign-in password. Verified recovery for an unlinked legacy password still needs a supported account-verification process.
- `npm.cmd run test:security` passed **42/42**, including all 36 prior tests and six Home-specific regressions for privacy, follow direction, confirmed attendance, local date bucketing, match tiers and the activity preview projection. `npm.cmd run typecheck -- --incremental false`, `npm.cmd run lint`, `npm.cmd run build` and `git diff --check` passed. ESLint reported the eight baseline warnings and no errors.
- Authenticated Chrome review against loopback PostgreSQL used synthetic fixture accounts and the existing legacy sign-in path. System Light and Dark passed at 375, 390, 768, 1024 and 1440 px. Manual theme changes and persistence, the responsive navigation and account drawer, unread notifications, the activity strip, real feed tabs and destination links, publishing, like/unlike, comments, saves, the copyable share link and logout passed. A separately delayed and cancelled feed query verified loading, a safe error while nearby stayed available, and recovery. Empty plans, nearby results, Following and people suggestions were verified. Hidden fixture data and private authentication fields were absent from the rendered Home payload checked in the browser.
- The six [Home review captures](review/irl-home-v2/) show desktop, tablet and phone in both themes. Native system-level sharing and live Supabase sign-in were outside the isolated browser pass. The prior Google acceptance and email delivery gates remain in [Auth Setup](AUTH_SETUP.md). Existing authentication configuration and hosted data were preserved.
- Next gate is Home Feed V2 review. The onboarding redesign remains temporarily deferred and stays in the Sprint 1 backlog. Adopt the shared navigation as later application screens enter their own redesign iterations.

## Sprint 2.1 follow-up - Site-wide IRL Now favicon

Date **2026-12-26**, Europe/Belgrade. Branch `main`, base `7aa6f872bb7ad3ab1ec2f29f5b5d13b1f170e654`. Existing Home and authentication work was preserved. Status **Implemented locally / In review**.

- Moved the existing IRL Now icon metadata to `app/layout.tsx` and removed redundant overrides from landing, demo and the shared authentication metadata. All pages inherit the adaptive SVG, ICO fallback and Apple touch icon.
- Targeted ESLint, `npm.cmd run build` and `git diff --check` passed. The local production server returned the three icon tags on landing, demo, login, registration, password recovery, reset, email confirmation guidance and 404 pages. All three assets returned image responses.
- Next gate is review alongside Home Feed V2. Onboarding remains deferred.

## Sprint 2 / iterations 2.2–2.4 - Plan lifecycle

Date **2026-12-26**, Europe/Belgrade. Branch `main`, base `c1b0d1868301fe2cf4d3d0af43a086ddfa041188`. Clean working tree at start. Status **Implemented locally / In review**.

- Create Plan adds a three-step wizard and editable review at `/activity/new`. It reads existing categories and private community memberships, uses manual venue entry with a preview, validates Belgrade start times and uses the existing image uploader for public covers. Restricted plans use category artwork because the current uploader returns public URLs. Publication saves the plan, organizer registration and feed announcement in a single nested write.
- The existing `/activity/[id]` view now shows the cover, plan details, authorized host and people previews, confirmed capacity, Save for eligible linked posts, Share and role-specific actions. Join, leave, host edit and cancellation take the same PostgreSQL row lock. Edit keeps the announcement in sync. Cancellation and expired plans preserve registration history. Removing an announcement leaves its plan history intact.
- Home's Your plans links to `/my-plans`. Upcoming groups by date and shows a desktop calendar. Past includes ended and cancelled plans and labels registration as signed up. The host-only `/manage` and `/edit` views show capacity and the authorized roster, enforce the confirmed capacity floor and require confirmation for cancellation and material edits. The supported community chat link is available to eligible members.
- Inspected seven filename matches and the available **Create a karting night plan** Basics board. **Responsive create plan form refinement** and **Karting night event creation flow** were unavailable under those names. This batch uses the available Basics and When & where boards for the wizard and extends their layout to People and Review.
- `npm.cmd run test:security` passed **49/49** (42 baseline plus seven new checks). Typecheck, ESLint, the production build and Git diff validation passed. ESLint reported eight existing warnings and no errors.
- Synthetic Chrome and loopback PostgreSQL verified public publication, reviewing and stepping back with retained data, Home and My Plans links, Save, full and leave states, two concurrent join requests competing for one spot, follower and private-community access rules, and host-only routes. Edit confirmation, count and time updates on Home and details, cancellation and historical registration passed. Regression tests also cover direct unauthorized mutations, duplicate joins, restricted cover uploads, and protecting ended/cancelled registration rows. The wizard, details, My Plans, workspace and edit passed the 375/390/768/1024/1440 px Light and Dark checks. [Screenshots](review/sprint-2-plans/).
- A separate server-action integration pass against loopback PostgreSQL verified private-community publication, nonmember denial, guest cancellation denial, and removal from Community Upcoming after the host cancelled. The organizer registration remained in history.
- Availability rules are unchanged. Community-only publication requires membership of a private community. The edit view retains the existing audience. Drafts, end time, persisted venue coordinates, plan-specific chat, verified attendance and host change or cancellation notifications have no supported backend in this batch. Hosts receive clear instructions to contact participants themselves. Cloud upload delivery and private-community wizard publication were outside the completed browser pass. The existing private media storage release dependency remains open.
- Next gate is review of the Plan lifecycle and Home. **Sprint 3 — Discover & Map** is the next major phase. Onboarding redesign remains deferred.

## Sprint 2 / iteration 2.5 - Unified Creation and Navigation Refinement

Date **2026-12-26**, Europe/Belgrade. Branch `main`, base `c1b0d1868301fe2cf4d3d0af43a086ddfa041188`. Existing uncommitted Sprint 2.2–2.4 work was preserved. Status **Implemented locally / Ready for Sprint 2 review**.

- The global plus links directly to `/create` with Plan selected. Its shared selector offers Plan, Post, Alert and Poll. `/activity/new` redirects to Plan. Community shortcuts preselect the composer and keep the verified community context. Community creation remains in Communities. Existing invite and activity records and permissions were preserved.
- The Plan form keeps its wizard and review. Post, Alert and Poll reuse the existing publication validation and actions. Post supports photo selection, replacement, removal, and centered aspect-ratio crop with bounded resizing. Description, entered location, optional dates and compatible hosted plans use existing fields. Polls open their existing voting controls on the published post. Friend tags require a post-to-user relationship and are unavailable.
- Restricted post photos use an authenticated, no-store image route and require an existing private Supabase Storage bucket set through `IRL_PRIVATE_POST_MEDIA_BUCKET`. Uploads fail closed when that configuration is unavailable. Local HTTP storage validation exercised the delivery contract. Hosted bucket setup and delivery remain to be verified in staging.
- The composer and plan editor guard changes on explicit exit and switching actions. Form validation preserves entered data and clears stale feedback once the draft changes. Browser Back protection for same-document navigation depends on browser support for cancellable navigation events. Edit Plan Back, Close and Cancel lead directly to the corresponding Plan Details. Manage Back also leads to Plan Details. My Plans is linked from Home, Profile and the account menu and returns to Profile or Home.
- Read the supplied **IRL Now Unified Post Composer** board. Local files named **Unified Plan Creation Across Devices** and **IRL Now create forms design board** were unavailable. The established Plan wizard and final Post board guided the shared shell and supported Alert and Poll forms.
- `npm.cmd run test:security` passed **54/54** (49 existing and five new). Typecheck, ESLint, the production build and Git diff validation passed. ESLint reported the eight existing warnings.
- Chrome with synthetic accounts, loopback PostgreSQL and the local storage stand-in verified all four publishing flows, Plan step retention, photo crop/replacement/removal, validation and discard confirmation, community context, allowed and denied restricted media reads, Poll voting, and persisted Plan participation. Manage, Edit, My Plans, legacy Create entry, and manual and System theme behavior passed. All four forms passed Light and Dark at 375, 390, 768, 1024 and 1440 px. [Ten review captures](review/sprint-2-create/).
- Next development phase is **Sprint 3 — Discover & Map**. Onboarding remains deferred.

## Sprint 3 / iterations 3.1–3.5 — Discover & Interactive Map

Date **2026-12-26**, Europe/Belgrade. Branch `main`, base `10082b4904760e2657786cf06cb3f2dde8909926`, clean working tree at start. Status **Implemented locally / In review**.

- Inspected **IRL Now Discover Plans and Communities**, **IRL Now Belgrade activity map**, and **Belgrade dark map, Karting night selected** in the local `IRL Now design ref` directory. **Responsive map with AI search** was unavailable. The supplied brief governs the unified search controls. The redesign uses the existing shared navigation, match calculation, plan availability rules, activity category records, and activity detail routes.
- Discover shows authorized plans, public discoverable people, and public communities. Keyword filters are applied before a bounded database shortlist. The same field invokes the existing Gemini flow on explicit sparkle activation. The initial Discover list defaults to any upcoming date. Filter state is in the URL, map camera state is local to the tab, and AI results stay in the current Discover visit.
- The map uses MapLibre GL JS 6 with its same-origin worker and OpenFreeMap vector styles. `/api/discover/map` requires an active session and returns a bounded, no-store projection by city, viewport, category, search, and calendar dates. The map defaults to today and tomorrow and never returns a start beyond its seven-local-day window. Full plans remain visible with real confirmed capacity. Public venues render as individually selectable photo pins and numbered clusters. Plans can be reached through the venue panel or keyboard-accessible list.
- Reviewed the additive `activity_public_locations` SQL, backed up the isolated loopback PostgreSQL fixture database, verified its backup catalog, and applied only the new SQL there. The table has RLS, coordinate checks and a cascading plan foreign key. Prisma schema validation and actual synthetic Prisma reads and writes passed. The default Prisma generation command updated the client but reported a Windows engine DLL rename lock. The app continued to use the existing engine with the new model. The hosted development and production databases were untouched.
- Create and Edit retain manual venue information and allow explicit public pinning in Belgrade, Novi Sad and Niš. The picker can reuse locations from upcoming eligible public plans. Restrictions are checked before pin writes and again on map reads. Existing records require no backfill. No precise coordinates or exact activity venue text are sent to Gemini. The map provider receives basemap requests separately from plan data.
- `npm.cmd run test:security` passed **60/60**, including six new checks covering Belgrade DST, the seven-day boundary, bounded coordinates, restricted and unavailable plans, venue grouping, API errors, and host-only pin changes. Typecheck, ESLint, Prisma schema validation, the production build and Git diff validation passed. ESLint had eight existing warnings and no errors.
- Authenticated Chrome checked List and Map at 375, 390, 768, 1024 and 1440 px in both theme appearances using the System preference. The browser verified keyword search, query and category persistence, real OpenFreeMap rendering, pointer pan, zoom, cluster expansion, venue selection, plan details, and map return. Loopback fixtures verified full plans, missing coordinates, restricted plans and accounts, cancelled and expired plans, and the seven-day horizon. The explicit AI action made one successful Gemini request with synthetic data. Typing and category changes made no additional requests. [Desktop, tablet and mobile screenshots](review/sprint-3-discover/).
- Blocking OpenFreeMap requests displayed the fallback and the Open list link loaded results. A separate browser pass published a plan with a selected pin, verified the saved coordinates and organizer count in PostgreSQL, then removed the pin from Edit Plan and verified its deletion.
- Release review still covers the hosted development migration and optional geocoding. Moments density requires Sprint 8 public venue sharing and stays unavailable. IRL-003 reliability, business profiles, friend tagging and onboarding redesign remain deferred. **Sprint 4 — Communities 2.0** is next after review.

## Sprint 3 / iteration 3.6 — Shared Location Services, Navigation & Activity Heat

Date **2026-12-27**, Europe/Belgrade. Branch `main`, base `10082b4904760e2657786cf06cb3f2dde8909926`. Iterations 3.1–3.5 were already present as uncommitted and untracked work and were preserved. Status **Implemented locally / In review**.

- Added the authenticated `/api/locations` endpoint, Geoapify geocoding adapter and shared city/place picker. Server-issued selection receipts bind results to the submitting account and selection type. The endpoint bounds requests and quota use, and provides local city fallback and manual venue entry when lookup is unavailable. The supplied development key and a separate receipt signing secret were configured in ignored server-only environment settings. No subscription was added.
- Connected the picker to onboarding, profile editing and Settings, Discover, Create and Edit Plan, community creation and editing, Post and Alert, and the legacy activity-post editor. Profiles and communities store city and country only. Post and Alert retain existing location text. Manually entered venue text stays discoverable without a precise map marker. The legacy editor clears stale plan pins when its location changes.
- Plan publishing and editing use explicit public-point confirmation. Existing `activity_public_locations` stores coordinates, with optional Geoapify metadata for display name, address, country code, provider ID, source and verification. Authorized public details offer navigation links and Copy address. Restricted details keep the address in the app and offer copying.
- Discover heat uses one contribution per eligible public upcoming plan within existing city, viewport, category, query, time and seven-day constraints. Venue markers and clusters remain interactive. The separate Moments heat feature stays in Sprint 8. The geographic map still covers Belgrade, Novi Sad and Niš. International locations are available in lookup, applicable forms, Discover List and external navigation. Plan time entry still follows the existing Belgrade schedule.
- Reviewed the existing pin migration and verified its protected table in the loopback development fixture. Backed up a dedicated synthetic clone, verified the backup catalog, and applied only the new nullable metadata column there. Prisma generation updated the client but Windows reported a lock replacing the engine DLL. The updated client passed end-to-end reads and writes. Hosted development and production were untouched.
- `npm.cmd run test:security` passed **66/66**. Six new cases cover provider projection, authenticated receipts, invalid selection and changed venue handling, missing configuration and quota, endpoint validation, navigation links and the per-plan heat contract. Typecheck, ESLint, Prisma schema validation, production build and Git diff validation passed. ESLint reported the same eight existing warnings.
- Live Geoapify requests returned Serbian Latin and Cyrillic city results and Serbian and international addresses. In authenticated Chrome, a synthetic plan used a real public Belgrade venue to publish and store a point, render its marker, open the directions menu and remove the point via Edit Plan while preserving one organizer registration. Keyboard selection worked. A delayed mocked response was discarded. Live basemap and heat checks at 390, 768 and 1440 px in Light and Dark verified pixel changes, marker visibility, limited audience handling and the empty state. [Review screenshots](review/sprint-3-6-location/).
- Create Post found and selected an international address through live Geoapify forward geocoding after a simulated empty autocomplete reply. The application invokes full-address search only on explicit selection of that fallback.
- Hosted development migration review remains open. Multi-instance deployments need coordinated quotas. **Sprint 4 — Communities 2.0** follows review. Onboarding redesign, IRL-003 AI reliability, business profiles, friend tagging and public Moments heat remain deferred.

## Sprint 3.6 / map fixture follow-up

Date **2026-12-27**, Europe/Belgrade. Branch `main`, base `10082b4904760e2657786cf06cb3f2dde8909926`. Preserved the working tree. Scope was synthetic events and invitations inserted directly into a test database.

- Read-only verification matched the configured application, direct database and Auth targets and found the prior development authentication cutover markers. The hosted development database still lacks the map pin table and its location metadata column. Requested separate approval for the two prepared migrations before inserting hosted map fixtures. No hosted writes were made.
- Created `irl_map_review` on the isolated loopback PostgreSQL cluster from the existing validated schema. Inserted nine labelled synthetic activities with five event posts and four invite posts in one transaction. Each has full venue text and one organizer registration. Geoapify supplied the public Belgrade addresses and coordinates. The fixture set includes two activities at Republic Square, a full plan, a cancelled plan, a connections-only invite and a plan beyond the seven-day horizon.
- Started an isolated preview on `http://127.0.0.1:3198`, separate from the usual development server. A disposable reviewer can see and join eligible plans. Authenticated Chrome verified five plans under Next 2 days and six under Next 7 days, venue grouping, full capacity, exclusions, interactive markers and the heat toggle. Hosted development map fixtures await migration approval.

## Sprint 3.6 / approved hosted development map fixtures

Date **2026-12-27**, Europe/Belgrade. Branch `main`, base `10082b4904760e2657786cf06cb3f2dde8909926`. The user approved both additive map-location migrations on the configured hosted development target after a fresh backup. Application source and existing work were preserved.

- Matched the application and direct database settings with the previously authorized Auth project. Verified the identity-cutover markers and the missing map table before migration. Backed up 34 application tables to an access-restricted archive at `C:/Users/User/Desktop/SyncUp/.irl-map-dev-backup-20261227-002711Z/public-before-map-locations.dump`. Validated the archive inventory, exported its full contents to the null device and rechecked its SHA-256 digest before applying the SQL.
- Applied `20261226000100_add_activity_public_locations` and `20261227000100_add_public_location_metadata` in one transaction. Verified row-level security, the restricted role grants, four constraints, the coordinate index, the nullable JSON metadata column and unchanged existing user, activity, post and participant counts.
- Inserted nine `[Map Test]` activities with five event posts, four invite posts, eight public-location records and one new synthetic organizer. Each activity has exactly one organizer registration. The connections-only invite has venue text without a public pin. Existing rows and categories were preserved.
- Verified authenticated Chrome against the hosted development data through a temporary loopback app session using the synthetic organizer. Next 2 days returned five test plans and Next 7 days returned six. Republic Square grouped two plans. Full status, excluded cancelled, connections-only and later plans, markers and heat passed. The usual app's authentication configuration and production were untouched.

## Discover Map performance hotfix before Sprint 5

Date **2026-12-27**, Europe/Belgrade. Branch `main`, base `10082b4904760e2657786cf06cb3f2dde8909926`. Preserved the existing work in the checkout. Status **Implemented locally / In review**.

- The previous map keyed activity reads by the exact padded viewport. Crossing a rounded viewport boundary could trigger a request and clear the current activity layer while the new request loaded. The hotfix fetches the bounded city response once per viewer and filter set. Capped responses use stable geographic cells and request missing coverage after movement ends. Cached overlap is deduplicated. Existing map markers and heat remain available during verified background reads.
- The map keeps its canvas and GeoJSON sources mounted for camera changes, map filters and background refresh. It updates source data in place and reuses visible markers where possible. List results are filtered locally for the current map area. OpenFreeMap tile loading still belongs to MapLibre.
- Default cache freshness is 45 seconds, configurable from 30 to 60 via `IRL_DISCOVER_MAP_CACHE_SECONDS`. The bounded cache lives in tab memory. It partitions authorized results by viewer, mutation revision, city, filters, query and local date. Plan publication, edits, cancellation, removal, participation, community changes, blocking and logout advance the browser revision. Started or expired plans disappear locally. Fresh endpoint requests still enforce active-account, block, audience and horizon controls, and replies cannot populate another viewer's cache. Changes from another device or direct database edits are observed at the next background authorization check, within the configured freshness window in an active tab.
- Chrome against isolated synthetic data measured **7 → 1 activity API requests** for the same initial map load and nine pan, zoom and recenter gestures (**86% fewer overall**). The movement sequence itself dropped from **6 → 0**. Capped-city simulation fetched smaller cells, retained known coverage and avoided duplicate calls on zoom. Filter changes kept the same canvas and heat. Returning to the earlier filter reused its cached response, and returning after a join refreshed the confirmed count. Cancelled, later and restricted fixtures stayed out. Chrome also discarded a response carrying a different viewer ID before displaying any markers. With a 30-second TTL, Chrome recorded one background request around 25 seconds and retained the canvas and an existing marker.
- `npm.cmd run test:security` passed **70/70** including complete and capped coverage, expiration, overlap deduplication, viewer scoping and invalidation. Typecheck, ESLint, production build and Git diff validation passed. ESLint reported eight existing warnings. No hosted database mutation or deployment was needed.

## Sprint 5.1–5.5 — Profiles, Connections & Business Profiles

Date **2026-12-27**, Europe/Belgrade. Branch `main`, base `77f9a0ab7eb0d9886760b3a387b90e07be8d0e01`. The working tree was clean at the start. Status **Implemented locally / In review**.

- My Profile and Other User Profile use the shared application shell. The editor reuses the city-only picker, existing uploads, and the Create draft guard. Interest selections save with the profile. Public profile summaries use city and country, authorized posts and communities, and public activity history. Match Details shows the score and real shared interests, visible communities and shared public plans.
- Connections use a canonical user pair and an explicit request lifecycle. Requests carry no new messaging permissions. The existing follow relationships, audience checks and direct messaging eligibility are retained. Block and Report are distinct actions. A block hides the peer through the existing reciprocal privacy checks.
- The logged-in business owner can create and edit a separate unverified venue with a provider-confirmed address. Owners can publish, edit and delete business events with a timezone, category, price and external booking link. Public pages only select business fields intended for publication. User Plans can link a venue or event. Business event deletion removes the reference and preserves the plan and its participants.
- Discover keyword search and event recommendations use public business data. The map includes eligible events within the existing location and seven-day window. Both reuse existing filters. Business profile and event changes invalidate the viewer-scoped map cache through the existing revision. Business events have a distinct venue-preview label and no participation count. Only public User Plans feed Activity Heat.
- Prepared `prisma/migrations/20261227000200_add_connections_and_business_events/migration.sql`. Verified the empty loopback target `irl_sprint5_review`, created and validated a pre-migration archive, then applied only this migration before synthetic seeding. It adds four protected tables and foreign keys, with no existing relationship conversion. The hosted databases were outside this migration scope.
- Carried forward the Sprint 0 authorized community Upcoming count/list test and Sprint 3.6 hosted map fixture evidence. The repository has no separate Sprint 4 acceptance record at this base. The earlier cache benchmark measured **7 → 1** total requests and **6 → 0** movement requests. Those are historical measurements.
- Available references included the responsive profile and editor, Luka’s profile, Connections hub, `irlnow connection requests.png`, Luka Petrović connection states, profile connection flow and shared match details. The exact boards **Streamlined My Profile Header**, **Streamlined profile editor without search**, and **Soft green 92% match badges** were unavailable. The Connections request board was available under a shorter name. Business views use the existing design system.
- The match reference shows overlays at some widths. This iteration uses a shared, directly navigable detail page at every width. Public plan rows omit precise meeting locations on Match Details. Review evidence is recorded with [Sprint 5 screenshots](review/sprint-5-profiles-business/). The browser used isolated synthetic accounts, existing session handling, and a deterministic Geoapify response fixture. External booking, hosted Storage uploads and hosted rollout remain to be validated. No provider settings or production data changed.
- `npm.cmd run test:security` passed **75/75**. `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run build`, `npx.cmd prisma validate`, and `git diff --check` passed. ESLint reported eight existing warnings. Prisma's default generator reported a Windows `EPERM` while replacing the engine DLL. The refreshed client metadata and existing engine passed the loopback integration checks.
- Authenticated Chromium at mobile, tablet and desktop widths checked both system color schemes, horizontal fit on the captured screens, profile editing, discard confirmation, match consistency against Discover, private content, request and removal states, report and block, business profile and event edits, owner-only management, event and venue links, and preservation of plan participants after event deletion. The map correctly filtered later and blocked events, used category filters, and made zero additional activity requests for the tested zoom with fresh coverage. A separate PostgreSQL run verified that concurrent opposite requests leave exactly one pair, only the recipient can accept, and counts exclude suspended peers.
- **Next** is Sprint 6 — Communication & Notifications after this review. Onboarding redesign remains deferred.

## Development test account lookup

Date **2026-12-27**, Europe/Belgrade. Branch `main`, base `77f9a0a`. Verified that the configured application database and Auth provider share the authorized development project. A read-only exact-username lookup found one active application account with no linked Supabase identity and no Auth account for its registered address. The shared seed credential applies to a different fixture domain. No credential for the requested account was documented in the inspected seed and test configuration. No account records changed. Recovering the existing account through Supabase requires an approved identity-linking step.

## Sprint 5.6 — Personal & Business Onboarding

Date **2026-12-27**, Europe/Belgrade. Branch `main`, base `77f9a0a`. Preserved the existing uncommitted Sprint 5 changes. Status **Implemented locally / In review**.

- Replaced the legacy onboarding form with a branded choice and durable private checkpoints. Personal setup checks age, saves a profile and interests on completion, and defaults to private visibility. City is optional and city-level only. The repository had no prior age rule. This implementation uses 18 and saves an eligibility timestamp without retaining the birth date. The threshold needs product acceptance.
- Business signup creates a Business Profile with an uploaded logo, Geoapify-confirmed venue, public contact email and separate update preference. It retains the authenticated app identity without making a personal profile or entering the person directory. The same account can later add a personal profile. The update preference is stored, with no business email sending added.
- Business access invites use exact personal usernames to identify recipients, and store each recipient's account ID. Only the active owner can invite or revoke. Pending invitations grant no management rights. Accepting a manager invitation enables management. Accepting an ownership transfer updates the existing business owner and closes earlier pending offers. Business IDs and event/plan relationships are preserved. Business verification remains separate.
- Reviewed the local onboarding flow and responsive interest selection boards. The requested **IRL Now six-step onboarding board**, **IRL Now six-step tablet onboarding**, **Irlnow six-screen onboarding refresh**, and **IRL Now first-time onboarding flow** were unavailable.
- Applied the Sprint 5 baseline and `20261227000300_add_onboarding_and_business_access` to the verified, backed-up loopback database. Verified the backup stream and row-level security on all three added tables. Hosted database permissions, schemas and account records were left as configured.
- Regression suite **81/81 passed**, including all 75 existing tests. Typecheck, production build, Prisma schema validation and Git diff validation passed. ESLint reported zero errors and seven existing warnings. Windows kept Prisma's original engine DLL open during client generation. The refreshed client metadata and existing engine ran the isolated validation.
- Authenticated Chromium reviewed Personal and Business registration, draft resume across sign-in, existing-user routing, personal-user business creation, business-only exclusion from personal profiles, invitation acceptance and revocation, manager edits and event publication, ownership transfer and later personal setup on the same application UUID. The review used real loopback PostgreSQL and deterministic local Auth, Storage and Geoapify fixtures. The regression suite also checked personal discovery eligibility. [Responsive screenshots](review/sprint-5-onboarding/)
- The authorized hosted project reported **Confirm Email On**. The dashboard and Management API credentials were unavailable here. Live immediate signup and hosted migrations remain pending. [Hosted dashboard steps and release requirement](AUTH_SETUP.md)
- **Next** is Sprint 6 — Communication & Notifications after Sprint 5 review.

## Sprint 5.6 signup failure follow-up

Date **2026-12-27**, Europe/Belgrade. Branch `main`, base `77f9a0a`. The running loopback development server served registration. The app's verified Supabase development project reported Email signups enabled and **Confirm Email On**. The onboarding and business tables are still absent on that hosted target.

- A reserved synthetic address was rejected by the configured provider with HTTP 400 and `email_address_invalid`. A later signup attempt through the running app reached the provider and displayed the rate-limit message. The specific provider code from the user's original submission was unavailable.
- Updated `actions/supabase-auth.ts` to distinguish invalid domains, confirmation delivery restrictions, disabled email signups and throttling. Raw provider messages and existing-account details remain private.
- The regression suite passed **82/82**, typecheck and targeted ESLint passed, and Git diff validation passed. The runtime test used synthetic input. No project settings or existing accounts changed.
- The hosted signup confirmation toggle must be saved on the project used by the app. The hosted onboarding migrations still require separate approval and a verified backup.

## Sprint 5 hosted development migration rollout

Date **2026-12-27**, Europe/Belgrade. Branch `main`, base `77f9a0a`. The owner approved the two prepared Sprint 5 migrations on the configured hosted development database.

- Matched the direct and application PostgreSQL connections to the authorized Supabase Auth project. Confirmed the prior identity and map schema, labelled development fixtures and the absence of all seven slated tables. Existing working-tree changes were preserved.
- Backed up all 35 existing `public` tables to `C:/Users/User/Desktop/SyncUp/.irl-sprint5-dev-backup-20261227-114004Z/public-before-sprint5.dump`. The backup directory has a restricted Windows ACL. Verified the archive inventory and full export, and matched the archive's SHA-256 digest before migration.
- Applied only `20261227000200_add_connections_and_business_events` and `20261227000300_add_onboarding_and_business_access` in one PostgreSQL transaction. Verified seven new tables with row-level security, 15 foreign keys, 18 valid indexes and restricted direct client roles. The generated Prisma client read all seven tables through the application connection.
- Before and after row fingerprints matched for all 35 existing application tables and the Auth user table. This includes all 31 application users and six Auth users. The seven new tables were empty at verification. Git diff validation passed.
- The hosted Auth project still reports **Confirm Email On**. No Auth provider setting changed during this rollout. Hosted signup without confirmation remains to be tested. [Auth setup](AUTH_SETUP.md)

## Vercel authentication investigation

Date **2026-12-27**, Europe/Belgrade. Branch `main`, base `77f9a0a`. Verified the public deployment using a disposable browser session and synthetic inputs.

- Live `/register` reproduced “Authentication is temporarily unavailable.” and live `/login` reproduced “Sign-in is temporarily unavailable.” Google and Apple were disabled. The page reports that Google requires Supabase Auth, and the login page omits its Supabase-only account-link entry. The registration error corresponds to missing or unusable Supabase configuration. The login error matches the legacy path, where either session configuration or database access can fail.
- The local development environment enables Supabase with the legacy anon-key fallback and matched app/direct PostgreSQL connections. The local production-mode resolution lacks the auth mode and site origin. Those observations do not establish the deployed variable values. The verified development database has both the identity and Sprint 5 schema. The project's public provider settings enabled Google and disabled Apple. A synthetic invalid-verification probe confirmed that the development project returned to localhost for the requested Vercel confirmation and callback URLs.
- GitHub reported that the Vercel production deployment of `77f9a0a` failed. The most recent successful deployment in the checked GitHub history was `10082b4`. The unique deployment URLs redirected before showing a public bundle, and Vercel's deployment API returned 403 without authentication. The live URL also returned 404 for the newer location and map APIs and the Sprint 5 Business Management and onboarding completion routes. The exact serving commit and the build failure reason remain unverified.
- Vercel dashboard and API access were unavailable. Runtime logs, Production variables, the configured database target, the Supabase project used by Vercel and the repair remain pending access. No deployed configuration or account records changed. Git diff validation passed. See [Auth setup](AUTH_SETUP.md) for the verified requirements.

## Vercel Prisma Client build fix

Date **2026-12-27**, Europe/Belgrade. Branch `main`, base `52dd7be`, fix `a7a1014` pushed to `origin/main`. Updated `package.json` to generate Prisma Client from the checked-in schema before every Next.js build. The schema and database were unchanged by this fix.

- Prisma validation, typecheck, the production build and all 82 regression tests passed in a separate Windows checkout without a pre-generated client. The main checkout hit the existing Windows engine DLL lock. The fresh Prisma Client matched the canonical schema and exposed all seven Sprint 5 and 5.6 model delegates.
- Read-only verification matched all 50 scalar columns for those seven models in the authorized hosted development database. The database configured for Vercel was outside this check.
- Vercel reported a successful Production deployment for `a7a1014` through the Git integration. The live alias served the Business Management and onboarding routes and returned the expected anonymous rejection for the Discover Map API. A separate deployment with the cache disabled could not be requested or confirmed without authenticated Vercel access.

## Sprint 5.6 development email confirmation follow-up

Date **2026-12-27**, Europe/Belgrade. Branch `main`, base `e052b9a`, clean at the start. Scope is email confirmation for test-account signup on the authorized development project.

- Matched the configured Supabase Auth host to both PostgreSQL connections and verified Supabase mode and a loopback origin in Next.js development. The hosted Auth settings returned HTTP 200 with email signup enabled and **Confirm email On**. The loopback `/register` page returned HTTP 200.
- The Vercel `/register` and `/login` pages returned HTTP 200 and still displayed the notice that Google requires Supabase Auth in that environment. The Vercel project linkage and environment values remain unverified. The app accepts an immediate email signup session only in loopback Next.js development.
- Dashboard access and a Supabase Management API credential were unavailable. No provider settings, application code, account records or deployments changed. A fresh signup was not attempted because confirmation is still enabled. The next action is to switch **Confirm email** off in the verified development project's Email provider, then validate a new synthetic signup through the loopback development app. [Auth setup](AUTH_SETUP.md)

## Sprint 5.6 individual development account confirmation

Date **2026-12-27**, Europe/Belgrade. Branch `main`, base `e052b9a`. Preserved the existing local progress entry. The owner requested email confirmation for one specified account in the authorized hosted development project.

- Verified that Supabase Auth and both PostgreSQL connections point to the authorized development project. An exact email lookup found one active, unconfirmed provider account with an existing password and no application user record. The account was created by signup, with no Auth invite recorded.
- Confirmed the email through the Supabase Auth Admin API and verified the confirmation in `auth.users` on the same identity. The first application sign-in will use the normal onboarding path. No password reset, application code change, project-wide setting change or deployment was performed. Sign-in was not exercised because it requires the account holder's password.

## Sprint 6 — Business Account Review, iteration 1

Date **2026-12-27**, Europe/Belgrade. Branch `main`, base `e052b9a`. Preserved the local development email confirmation entries. Status **Implemented locally / In review**.

- Business onboarding and Edit Business Profile share image validation and preparation. The browser can resize larger selections and the server accepts up to 2 MiB per prepared image. Storage selects an explicitly suitable public bucket and uses a new object key on replacement. Existing references are retained on a text-only edit. The editor shows saved image previews. The two pre-existing development references checked already returned HTTP 200. An unsafe bucket fallback and the combined upload request budget were verified in code. The original deployed failure was not reproduced. [Supabase Storage buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals) · [Vercel request limits](https://vercel.com/docs/functions/limitations#request-body-size)
- The owner-only team picker debounces searches by display name or @username and returns only eligible profile metadata. Recipients can respond to manager and ownership invitations directly in Notifications or Business Management. Pending counts come from the same access rows as the response action and stay separate from unread activity. The business dashboard provides shortcuts to real events, profile and team controls with accurate empty states.
- `npm.cmd run test:security` passed **86/86**, including four new business review cases. Typecheck and `git diff --check` passed. ESLint passed with seven existing warnings. A cold build generated Prisma Client from the checked-in schema. Build page-data collection required the repository's `DATABASE_URL` setting and passed after setting a synthetic loopback URL in the isolated checkout.
- Authenticated HTTP checks on localhost used two disposable Supabase accounts in the authorized development project. Verified the saved onboarding draft, both public Storage downloads, the database references and the rendered profile and dashboard after publishing, editing, refreshing and reopening. A text-only edit retained both assets. Real team search matched display names and usernames and excluded private profiles and non-owners.
- The manager notification and direct link were visible to the recipient. A write before acceptance was denied, and acceptance enabled manager access. Declining an ownership invitation retained the owner. Accepting a new offer transferred the same business and cleared its notification count. Cleaned up both synthetic accounts and four test Storage objects.
- Browser interaction and viewport/theme review were unavailable because the browser access host was offline. Client-side resizing and keyboard navigation remain for browser acceptance. No migrations or deployment were performed. Business posts, announcements and public business feed remain in Sprint 8. Business analytics, engagement metrics and paid promotions remain in Sprint 9.

## Sprint 6 — Communication & Notifications, iterations 6.1–6.5

Date **2026-12-27**, Europe/Belgrade. Branch `main`, base `e052b9a`. Preserved the uncommitted Business Account Review and integrated its existing invitation card, response actions and separate pending count into Notifications. Status **Implemented locally / In review**. The five local communication boards and Revision 7 guided the implementation.

- **6.1 Inbox.** `/chats` uses the shared navigation with searchable real conversation rows and All, Direct and Groups filters. Tablet and desktop use adjacent panes. Mobile opens a separate chat view from the list. Read cursors advance through the latest displayed message when the viewer reaches the bottom. Queries compare timestamps in PostgreSQL to preserve unread counts at sub-millisecond precision. The old `/messages` redirect remains.
- **6.2 Direct chat.** Text, replies, reactions, deletion and profile navigation reuse the existing conversation data. Send retries retain the draft and reuse the message ID. New image uploads use an authorized private Storage route and are offered only when a bucket is configured. The development project had no configured chat or private-post bucket. Existing image links were preserved. Blocking hides both participants' access and suspended accounts cannot receive or send new messages.
- **6.3 Community chat.** Access follows current membership and visibility. Leaving removes read and send access. Blocked and inactive authors are filtered from messages and unread counts. The group header links to the community and its next visible plan, and existing role-authorized member controls remain available. Shared plan previews check each viewer's eligibility.
- **6.4 Plan chat.** `/chats/plan/[planId]` uses host or confirmed participant authorization plus existing activity visibility. It shows the plan link and confirmed Going count. Started or closed plans retain read-only history for eligible users. The prepared additive migration `20261227000400_add_plan_chat_and_connection_notifications` adds RLS-enabled message and read-cursor tables. Development was verified to have neither the new tables nor the notification types. No migration ran, so authenticated runtime coverage for this slice is still gated.
- **6.5 Notifications.** `/activity` uses the shared navigation and real persisted records. All and Unread, per-item read, bulk read and dismissal preserve recipient and content authorization. Connection request and acceptance writers are ready for the prepared enum additions. The legacy notification types and Business Account Review work on the current schema.
- **Validation.** All **90** security and regression checks passed, including the existing 86. Typecheck, Prisma schema validation, ESLint with seven existing warnings and Git diff validation passed. The workspace Prisma engine DLL was locked by Windows. Regeneration and the production build passed in an isolated checkout with a synthetic loopback database URL.
- **Authenticated development checks.** Two disposable Supabase accounts verified the empty Inbox, direct delivery, duplicate concurrent sends producing one row, unread counts and read cursors, private community membership and cross-thread reply rejection, access after leaving, recipient-only notification updates, reciprocal blocking, and the disabled plan-chat route before migration. Removed the synthetic fixtures. Browser visual and keyboard review was unavailable because the browser access host was offline. The next step is migration review and authorized development acceptance for plan chat and the two new notification types. No deployment was performed.

## Sprint 6 — Authorized development migration and private media rollout

Date **2026-12-27**, Europe/Belgrade. Branch `main`, base `e052b9a`. The owner approved the pending migrations. Compared the project used by Supabase Auth, the application database and the direct database route to the previously authorized hosted development project. Both configuration and catalog checks passed. Preserved the local Sprint 6 changes.

- Created a restricted-access PostgreSQL archive of all 42 existing `public` tables in `C:/Users/User/Desktop/SyncUp/.irl-sprint6-dev-backup-20261227-195003Z/public-before-sprint6.dump`. Verified the archive inventory, a full export and the archive digest before applying SQL. [Supabase database connections](https://supabase.com/docs/guides/database/connecting-to-postgres)
- Neither migration ledger was present. Checked existing schema objects and applied only the missing prepared migrations in one transaction. Applied `20260411_add_meetup_feedback_trust`, `20260413_expand_community_management`, `20260413_wire_message_interaction_relations`, `20261227000400_add_plan_chat_and_connection_notifications` and `20261227000500_protect_meetup_feedback`. Checked all six historical foreign keys for orphan rows before adding the constraints. The companion migration restricts the newly created feedback table in the same transaction. The feedback application workflow still uses its existing availability guard.
- Verified four plan-chat foreign keys, five valid plan-chat indexes, six restored messaging foreign keys, five previously missing enum labels and three new RLS-protected tables with no client-role read/write grants. The before-and-after fingerprints matched for 42 public tables and `auth.users`, excluding only the two newly added nullable/defaulted columns when comparing prior row contents. The new tables were empty immediately after rollout.
- Created `irl-private-chat-media` on the same development project and configured `IRL_PRIVATE_CHAT_MEDIA_BUCKET` in the ignored development override. Confirmed that Storage is private and accepts JPEG, PNG and WebP up to 4 MiB. [Supabase Storage bucket configuration](https://supabase.com/docs/guides/storage/buckets/creating-buckets)
- Prisma validation, isolated client generation, typecheck and production build passed. The 90-test regression suite, ESLint with the same seven warnings, and Git diff validation passed. Three synthetic users in an isolated loopback build verified host and confirmed-participant access, duplicate-send protection, unread state, revocation on leaving, and read-only history after cancellation.
- Verified that connection requests and acceptances reach the correct recipient, open Connections, and can only be marked read by their recipient. A direct-message image persisted in private Storage. Its authorized app endpoint returned the original image bytes and a private, no-store response. Anonymous access, outsider access, direct Storage reads and access after a block were denied.
- Verified removal of the three synthetic app and Auth accounts, the test plan and its messages, the direct conversation, and the test image. Browser visual acceptance remains open. The rollout was limited to the authorized development project.

## Sprint 7 / iterations 7.1–7.5 — IRL Now Mode

Date **2026-12-27**, Europe/Belgrade. Branch `main`, base `e052b9a`. Preserved the existing uncommitted Sprint 5 and Sprint 6 implementation. The supplied Sprint 7 brief, project docs and Design Logbook v1.6 were the design and scope sources.

- **7.1** Added canonical catalog metadata and aliases over existing interest IDs, with favorites, normalized suggestions for review and plan-interest tags. Personal Onboarding, Edit Profile, Discover and Unified Create use the same catalog. Home, profile Match Details and Discover weigh specific matches five times as heavily as broad categories within the interest score.
- **7.2** Added explicit availability and server-side expiry, profile interests or session-specific selections, duration, online/in-person modes, selected area, travel radius, setting and a free-only preference. Business-only accounts stay outside the personal pool.
- **7.3** Added `/now` with compact entry points from Home and Discover, distinct Smart Invites, ranked real suggestions and a chronological upcoming list. It uses the authorized Plan, Community and Business queries and the existing Discover List and Map. City and approximate area are the only location data used for personal matching.
- **7.4** Added atomic batch allocation in `server/now-match.ts`, membership and private messages in `server/now-access.ts` and guarded mutations in `actions/now-mode.ts`. Existing recruiting groups fill first, with up to three distinct offers per person. A second acceptance opens the existing group conversation. Later members receive their own structured catch-up based on stored decisions and counts. Leaving frees a seat and allows the member to match again with a different group. Optional Gemini and weather inputs are bounded and off by default.
- **7.5** Integrated the Inbox, read state and actionable pending invitations in Notifications. Ordinary Plan Chat remains open after scheduled start. The host may end or cancel the plan explicitly, leaving the conversation history available to eligible users. Regular spot counting, activity access and existing participant records keep their existing paths.

### Validation

| Check | Result |
| --- | --- |
| `npm run test:security` with `IRL_NOW_TEST_DATABASE_URL` | **98 passed, 0 failed, 0 skipped.** Synthetic cases cover alias equivalence, distinct alternatives, short travel, late weather, provider fallback and formation of 20 five-seat groups from 100 compatible people. The PostgreSQL case covers real group formation, duplicate/concurrent acceptance, inbox opens on the second acceptance, catch-up, close/start, leave and requeue, direct outsider denial, blocked/suspended/expired accounts, business-only exclusion, ordinary-plan conflicts and authorized upcoming results. |
| Prisma schema validation and additive SQL | Passed in disposable PostgreSQL 17. Reused an existing legacy interest ID without changing its user association. All eight new tables have RLS and deny direct reads to anonymous and authenticated client roles. |
| `npm run typecheck` and `npm run build` | Passed in the isolated checkout using the regenerated Prisma Client. Next compiled and generated the production routes. |
| `npm run lint` and `git diff --check` | Passed. ESLint retained seven existing warnings and Prisma retained the existing package configuration deprecation notice. |
| Production HTTP smoke | Passed with three synthetic sign-ins using the existing legacy login path against disposable PostgreSQL. Verified Now, Edit Profile, the Plan wizard, Discover List and Map, Notifications, Inbox, Smart Chat, the recipient-only read endpoint and authenticated reconciliation. The outsider response contained no conversation content. |
| Browser visual acceptance | Blocked. The computer-use service had no browser host or native app connection. Hydrated interaction, desktop/tablet/mobile visual review, Light/Dark/System and screenshots remain open. |

Matching uses selected areas in Belgrade, Novi Sad and Niš and estimates travel conservatively. It approximates ordinary activities with a one-hour commitment window. Regular joins check accepted Smart commitments. Edits to an ordinary plan do not automatically move or cancel Smart commitments. Free-only applies to Smart Invite matching. Existing-plan suggestions link to the source for pricing. Provider failures have tested fallbacks, while live Gemini and weather checks remain unrun. Availability checks continue on open signed-in pages. Unattended reconciliation needs the deployment scheduler described in [README](../README.md).

Only disposable loopback databases received migration `20261227000600_add_irl_now_mode`. No hosted data or environment configuration changed. Keep Sprint 7 in review until responsive/browser acceptance and a backed-up, authorized hosted rollout are complete. The next major phase is **Sprint 8 — Moments & Social Feed**.

## Sprint 7 follow-up — Restore availability and simplify Home access

Date **2026-12-27**, Europe/Belgrade. Branch `main`, base `e052b9a`. Preserved the existing uncommitted work.

- The unavailable notice comes from a schema check returning false. The running `localhost:3000` checkout's application and direct connections matched the same previously authorized Supabase Auth development project. Read-only checks found zero of the eight Sprint 7 tables and the existing plan chat and business tables. The public Vercel alias served its not-found page for `/now`. Authenticated Vercel configuration and runtime logs remain unavailable.
- Created a protected pre-migration archive at `C:/Users/User/Desktop/SyncUp/.irl-sprint7-dev-backup-20261227-224845Z/public-before-sprint7.dump`. Verified its checksum, all 45 public table data sections and a complete archive read. Applied only `20261227000600_add_irl_now_mode` in one transaction. Verified RLS and direct-client read restrictions on all eight tables, 41 canonical keys, and preservation of app user and Auth IDs, profiles, activities, participant and interest relationships.
- After migration the running dev server reported an unknown `now_catalog` field and an undefined availability query delegate. Its Prisma Client was generated before Sprint 7. Restarted the verified local Next.js server on port 3000 to release its engine lock, regenerated Prisma Client and confirmed the server was ready. The readiness guard now verifies all eight tables and emits a scoped server diagnostic if a deployment is missing schema.
- The Home toolbar opens the same availability form as `/now` in a mobile bottom sheet or desktop dialog. It loads interest options on demand and shows remaining time when active. Removed the redundant Discover entry. The dedicated Now page and Smart Invite notifications remain accessible.
- Authenticated HTTP validation against hosted development passed with two synthetic Supabase users. Verified sign-in, the Home catalog, activation and its active indicator, one shared Smart Invite, both acceptances, private chat, extension and stopping availability. Confirmed the Home indicator cleared. Removed both test users, their Auth accounts and the temporary interest and group.
- All 99 regressions passed, including the disposable PostgreSQL integration and a new partial-schema regression. Production build, Prisma validation, typecheck, ESLint and Git diff checks passed. ESLint retained seven existing warnings. The computer-use service had no browser host or native pipe, so screenshots and interactive layout checks remain open.

The rollout changed only the authorized hosted development database and the local checkout. The public Vercel deployment's database target is unverified. The next approval gate is Vercel target verification and visual review of the Home panel.

## Sprint 8 / iterations 8.1–8.5 — Moments & Social Feed

Baseline `main` at `00f90e9` with a clean working tree. Read the canonical repository documents and the two requested local boards.

- Added photo-first Moments to Unified Create, with optional caption, date, venue, eligible plan and connection tags, editable audience and separate map-sharing opt-in. Reused the existing crop controls, post cards and interactions. Added Nearby and Connections views, persisted friend tags, self-untagging, threaded replies and in-app notifications. Moments are also available through Home, eligible Profiles and Communities.
- Added a separate Discover Moments layer with recent public-venue photo markers, venue grouping, heat, map details and directions. It reuses the existing MapLibre instance and per-account cache. Publishing, editing, deleting and changing relevant privacy settings invalidate the current viewer's cache. Other already-open sessions pick up changes on refresh or expiry of the existing short map cache. Direct content and media requests check current eligibility.
- Added organic text and photo updates from the business dashboard, public business profile and relevant Home results. Existing official events can be linked without creating or changing events. The server checks current ownership or accepted manager access.

### Database and Storage

- Verified the authorized hosted development target and backed up the public schema before applying only `20261228000100_add_moments_and_social_feed`. The protected local archive retained 53 table-data sections and passed a full read and checksum verification. Verified the four new tables have row-level security and that anonymous and authenticated database roles cannot read them directly. App and Auth identity, content and participation relationship checks matched before and after.
- Created the private `irl-private-post-media` bucket on the verified development target, limited to 8 MiB JPEG, PNG and WebP. The app uses the ignored development environment setting `IRL_PRIVATE_POST_MEDIA_BUCKET`. New uploads are decoded, limited, normalized and stripped of metadata. Media reads check the parent post or public business's access rules.

### Validation and remaining acceptance

| Check | Result |
| --- | --- |
| Security and integration regressions with disposable PostgreSQL databases | **102 passed, 0 failed, 0 skipped.** Coverage includes image decoding and metadata removal, map expiry and scoping, preserved plan participation, tag removal and notifications, threaded replies and authorized business publishing. |
| Hosted-development HTTP and Storage smoke | Passed through real Supabase sign-in, Home and IRL Now, ordinary Post and Moment publication, private Storage and direct-access denial, failed upload and retry, map eligibility, opt-in and revocation, tag notification, reaction and a business-only owner's photo update linked to an existing event. Synthetic Auth, database and Storage fixtures were removed. |
| Built-app HTTP on loopback | Authenticated rendering passed for Home, the Moment composer and feed, Discover and the Moments map API, Profile, Communities, My Plans, Chat and IRL Now. Visual and browser interactions were outside this HTTP check. |
| Prisma generation and validation, TypeScript, ESLint, production build, Git diff | Passed. ESLint reported seven existing warnings and zero errors. |
| Browser screenshots, interactive layouts and themes | Pending. The isolated browser host was unavailable. The Windows browser window was already in use and automatic approval review blocked opening its unrelated state. Desktop, tablet and mobile visual and keyboard acceptance remain open. |

Changes are local with the schema and Storage prepared on authorized hosted development. No Vercel deployment or production changes. Sprint 9 follows review. Sprint 10 retains general polishing and cross-product acceptance.

## Sprint 9 / iterations 9.1–9.4 — Monetization & Business Promotion

Baseline `main` at `00f90e9` with Sprint 8 changes still in the working tree. Preserved the Sprint 8 changes and existing Free, authentication, business and safety flows. Read the canonical documents, the Sprint 9 brief and the relevant linked Design Logbook decisions.

| Iteration | Implemented |
| --- | --- |
| 9.1 | Both Gemini callers use the managed gateway. It records request attempts, effective model metadata, latency, provider tokens and cache activity. Successful account searches and potentially billable attempts use separate accounting. Atomic reservations enforce UTC budgets, rate limits and quotas. Keyword search remains available. People lookup prioritizes exact and prefix handles with existing privacy rules. Organic affinities use weighted, recent signals from eligible public plans. Added feedback, reset and opt-in regional event discovery using separately approved events. |
| 9.2 | Free, Premium and Gifted Premium, one-time launches, stored dismissals, sandbox renewals/cancellations/refunds, receipts, membership settings, saved searches and notification alerts. Free retains existing core features. |
| 9.3 | Business Management has Insights and Promotions. Metrics distinguish authenticated views, impression reach and clicks. Campaigns use owned public content, an independent approval service, fixed price snapshots and sandbox activation. Relevant sponsored content is eligible only in For You after ten organic items. Active Premium and gifts are ad-free. |
| 9.4 | Server-issued viewport tickets, minimum elapsed time, per-campaign serialization, replay prevention, viewer/campaign per-day frequency limits, integer EUR budget ceilings and separate credits. The sandbox ledger records measured delivery without making charges. |

### Development rollout and cost evidence

- Backed up the verified authorized Supabase development database to the protected local `.irl-sprint9-dev-backup-20261228-202156Z/public-before-sprint9.dump`. Verified all 57 public table-data sections, checksum and a complete archive read.
- Applied only `20261228000200_add_sandbox_monetization`. Verified row-level security and denial of direct client reads on all 18 new tables. Existing app and Auth IDs, post and reply links, plan participation, business event ownership and Smart Invite membership fingerprints matched during the migration. Verified zero case-insensitive username collision groups. Regenerated the workspace Prisma Client and confirmed the restarted local sign-in route returned HTTP 200.
- Both previous Gemini code paths asked for `gemini-2.5-flash`. Google documents automatic routing to `gemini-3.5-flash-lite`. Sprint 9 pins the latter and estimates text costs using standard list rates of USD 0.30 per million input tokens and USD 2.50 per million output and reasoning tokens. The synthetic retry case recorded a failed attempt with unknown usage and a successful attempt with 100 input and 20 output tokens, estimated at USD 0.00008. There were no live provider requests during validation. These are estimates and conservative reserves, independent of external invoices. [Google model lifecycle](https://aistudio.google.com/docs/models/gemini-2.5-flash), [Standard Gemini API pricing](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite)

### Validation

| Check | Result |
| --- | --- |
| `npm run test:security` with three separate loopback databases | **106 passed, 0 failed or skipped.** Includes concurrent AI reservations and provider retries, handle search visibility, interest evidence and reset, gift duplication, renewal/refund, saved alerts and destination approval, independent campaign review, non-owner rejection, ad-free memberships, impression pacing, replay, frequency, concurrency, ledger credits and analytics authorization. |
| Prisma validation, workspace and isolated generation, TypeScript, ESLint, production build and Git diff | Passed. ESLint has seven baseline warnings and zero errors. The first simultaneous build hit a Windows Prisma engine file lock. Regenerating after the database test process closed fixed it. |
| Authenticated built-app HTTP on a disposable database | Passed normal sign-in, gifted membership and settings, Discover save control, Business Management, Insights and Promotions, Home and IRL Now. Verified the disabled AI route returns 503 and keyword search still returns results or an empty result set. Test fixtures were cleaned up. |
| Interactive browser and live integrations | The isolated browser host was unavailable. Desktop, tablet, mobile, theme and keyboard acceptance remain open. Live provider requests, payment verification and real sponsored delivery were outside the authorized scope. |

### Review and release gates

- Start manual review at Settings → Membership, Discover filters, and Business Management → Insights and Promotions. The README records setup and flag defaults for a disposable sandbox. Campaign/region reviews require an independent active administrator via the authorized services. The Sprint 10 Admin Portal will expose those review controls.
- Measurement uses client visibility plus server-issued timing and eligibility checks. A viewport measurement does not prove attention or eliminate browser automation fraud. Commercial delivery requires approved fraud monitoring, external billing and reconciliation acceptance. The maintenance endpoint is ready for an approved scheduler. No scheduler was installed.
- No deployment, production-data change, live checkout or public promotion activation. Next is Sprint 10 — Administration & Platform Operations. Sprint 11 covers web QA and release. Sprint 12 begins native development.

## Sprint 9 follow-up — Local development startup

On branch `main` at `00f90e9`, the background Next.js process started during Sprint 9 review was still listening on port 3000. Reproduced the terminal failure with `npm run dev`. Next.js tried port 3001 and exited because the same checkout already had an active development server.

Stopped the verified background process. A fresh `npm run dev` started on port 3000 and `/login` returned HTTP 200. Stopped the verification instance and confirmed port 3000 was free for the IDE terminal. No application, environment or database changes.

## Sprint 10.1 — Staff portal foundation

Started 2026-12-28 on `main` at `00f90e9` with the existing Sprint 8 and Sprint 9 work uncommitted. Scope is the staff portal, Supabase TOTP, staff roles and invitation management, session safety and audit. Retained the existing authentication provider settings, consumer routes and business permissions.

- Added the desktop-first `/admin` shell, `/admin/login`, `/admin/mfa/setup`, `/admin/mfa/verify` and protected Staff and Security pages. Staff sign-in uses separate HttpOnly cookies and short revocable sessions bound to an active Supabase Auth session and an explicitly provisioned staff identity. The protected server paths require verified AAL2 and a trusted TOTP factor.
- Added seven role profiles, least-privilege checks, UUID-bound expiring invitations, staff suspension and revocation, fresh TOTP checks for mutations, backup factors and protection for the last active Owner. Staff audit entries are append-only. Owner bootstrap and verified operator recovery steps are in [Auth setup](AUTH_SETUP.md#sprint-101-staff-portal).
- Added `20261228000300_add_admin_portal_foundation`. After intermittent connections on the earlier attempts, backed up all 75 public tables in the verified hosted development project to `.irl-sprint10-dev-backup-20261228-235122Z/public-before-sprint10.dump`. Verified the archive checksum and a full archive read. Applied only this migration, confirmed row-level security and denied direct client reads on all five new tables. Existing identity and relationship fingerprints matched. The same migration passed on a disposable database.
- Confirmed the installed Supabase JS client and Auth SDK are both `2.101.1`. TOTP enrollment and challenge/verification are present. The documented first-factor passkey methods are absent from this version, so there is no passkey entry point. [Supabase passkey guide](https://supabase.com/docs/guides/auth/passkeys)

| Check | Result |
| --- | --- |
| Full regression suite with four loopback databases | **111 passed, 0 failed or skipped.** Includes the large XML-prefixed provider QR regression, consumer regressions plus staff AAL1/AAL2, separate identities, invalid or expired credentials, TOTP, direct enrollment denial, role escalation denial, invitation expiry/one-time acceptance, staff suspension, last-Owner protection and immutable audit. |
| Prisma validation and generation, TypeScript, ESLint and production build | Passed in an isolated checkout. ESLint retained seven existing warnings. The running workspace development server held Prisma's engine DLL. Stop that server before running the workspace generator. |
| Built-app HTTP | Protected routes redirect to staff sign-in without an admin session. A consumer cookie grants no access. Direct enrollment rejects unauthenticated and cross-origin requests. Consumer login still renders. |
| Hosted Supabase Auth and built-app HTTP | Passed with disposable Auth identities. Unprovisioned account denial, AAL1 blocking, real TOTP challenge and AAL2, one-time invitation acceptance, Owner-only directory, first-login and backup PNG enrollment, suspension and consumer login passed. The first provider run identified the large XML-prefixed QR format. Fixed its conversion and reran the complete live smoke check successfully. Test Auth and staff records were removed. The append-only test audit entries were retained. |
| Owner acceptance and visual review | A real Owner has not been provisioned. First login with the owner's authenticator, browser interaction and theme review remain open. |

No production or Vercel changes. Later Sprint 10 iterations remain outside scope.

## Sprint 10.1 follow-up — Temporary development Owner

2026-12-29. On `main` at `00f90e9`, provisioned `admin@example.test` as the temporary dummy Owner in the verified hosted development project. Verified the target and absence of any existing Owner before using the repository bootstrap command. The synthetic Supabase Auth identity has no consumer account or profile. Existing personal account records were untouched.

- Regenerated the workspace Prisma Client, enabled the admin flag only in the ignored development override, and started the server on loopback port 3000.
- Local staff sign-in and password submission lead to TOTP setup. The dashboard, Staff and Security routes deny password-only access. The account is ready for its first manual authenticator enrollment.
- Stored the temporary credential in a Windows-encrypted, access-restricted file outside the Git checkout. The password is absent from tracked files and this log.
- **Replace this test Owner before any production use.** Provision the approved Owner, complete MFA and verify their access, then revoke the dummy staff access and remove its synthetic Auth identity. The temporary role has no automatic expiration.

## Future iteration entry template

Append new entries above this template; keep earlier records intact.

```markdown
## IRL-XXX / iteration N — short outcome

Date and timezone:
Branch / base commit / initial working-tree state:
Objective and authorized scope:
Sources read and decisions (approved / proposed / unknown):
Changed paths and behavior:
Checks run (exact commands, results, limitations):
Checks not run and why:
Existing blockers versus new issues:
Preservation / final diff check:
Status (local, review, acceptance, commit and deployment separately):
Next action and unresolved dependencies:
```
