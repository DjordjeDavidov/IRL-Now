# IRL Now project plan

Last updated **2026-12-27** for Sprint 6 Communication & Notifications. Current delivery steering supersedes the affected Revision 7 gates.

## Sources and reconciliation

| Source | Evidence and authority |
| --- | --- |
| Current user instructions, IRL-012 (2026-12-25) | Approved incremental development, Supabase Auth target, web before React Native, persistent documentation workflow |
| IRL-008 request and implementation report in this development conversation | Local security scope, nine tests, typecheck/build evidence, outstanding browser validation |
| [IRL Now — Design Logbook](https://chatgpt.com/space/page_c49ea65b33b08191808cf968a0caf51a), v1.6, 2026-12-23, Page sequence 6 read on 2026-12-25 | Existing UI Decision Log equivalent; authoritative design decisions and history; explicitly not a complete development backlog |
| Working tree and source audit | Actual implemented architecture, branch `main`, HEAD `4135470657204c7b8991348f6b64d83bd0583ec4` (`Dev start fix`). See Progress for the checkout path. |
| [Product Backlog and Delivery Roadmap](../IRL_Now_Product_Backlog_and_Roadmap.md), Revision 7, 2026-12-25 | Sprint sequence, priorities, dependencies and acceptance criteria. Its historical rename deferral is superseded by the current user instruction. |
| Current Sprint 1 instructions | Landing V2 governs the existing hero. The four IRL-102 follow-up boards govern the sample AI search, Belgrade map, people/community/plan cards and footer. The Electric Iris registration board and combined IRL-103/104 brief govern both authentication screens. |

No repository README, AGENTS, project plan, design guide or iteration log was found before IRL-012, including the inspected local Git documentation history. Existing application history and the external design history remain intact. The requested files now provide repository continuity; the Design System is an implementation companion, not a second external decision log.

## Approved direction

- Incrementally improve and redesign the existing application; do not rebuild from scratch.
- **Supabase Auth is the target authentication system.** The provider integration is implemented behind an opt-in flag. Legacy sign-in and sessions remain the default until staging acceptance and cutover.
- Existing application user IDs and relationships remain the authorization boundary. Review identity linking, account recovery and rollback before applying the [Supabase Auth setup](AUTH_SETUP.md) to a live environment.
- Build and stabilize the web application first; Expo/React Native afterwards. Design desktop and mobile web together and share suitable tokens, types and business logic later.
- Use the Electric Iris / neutral design direction and the status-qualified rules in [Design System](DESIGN_SYSTEM.md). Do not mistake legacy CSS for approved IRL Now styling.
- The authorized GitHub repository name is `IRL-Now` and the requested local checkout name is `IRL Now`. The npm package is `syncup`. See Progress for rename evidence.

## Sprint 0 ? ticket ledger

Revision 7 lists this as the first executable backlog. Status reflects evidence from the checkout and prior reports. The source document retains full acceptance criteria and historical revisions.

| Ticket | Priority | Current status and gate |
| --- | --- | --- |
| IRL-001 - Participant count and capacity | P0 | Implemented locally / Review. Counts use confirmed rows. A transaction locks the activity row for joins and leaves. Synthetic contention passed. PostgreSQL contention and historical FULL values need isolated verification. |
| IRL-002 - Community Upcoming count vs list | P0/P1 | Implemented locally / Review. The authorized, future OPEN/FULL predicate is shared by the total and chronological preview. Runtime validation pending. |
| IRL-003 - AI search resilience | P1 | Deferred to a later QA phase by current delivery steering. |
| IRL-004 ? Repository/deploy inventory | P0 | Source audit and repository/remote identity verified. Safe runtime/staging, deployment assessment and rollback verification remain open. |
| IRL-005 ? Regression suite | P1 | Nine IRL-008 checks exist. Broader matching/activity baselines and functional, search and concurrency coverage still need verification or delivery. |
| IRL-006 ? Rebrand/config audit | P1 | GitHub renamed and origin updated under separate explicit authorization. Local checkout rename blocked by Windows. User-facing rebrand and remaining config audit are pending. |
| IRL-007 ? Technical baseline and risk register | P1 | Source baseline and known risks recorded. Native implications and remaining runtime risks need follow-up. |
| IRL-008 ? Sensitive user-data boundary | P0 | Implemented locally / Review, uncommitted. Nine tests and typecheck passed again. Authenticated browser/RSC/API validation blocked by lack of a verified isolated database. |
| IRL-009 - Session Security | P0 | Implemented locally / Review. Dedicated key, strict cookies, active-account checks and password-change revocation passed synthetic validation. Staging verification, shared credential throttling and copied-cookie revocation on logout remain open. |
| IRL-010 - Search/participation authorization and data minimization | P0 | Implemented locally / Review for application reads and actions. Isolated browser/database validation and private media storage enforcement remain open. |
| IRL-011 - Test/lint baseline | P1 | Implemented locally / Review. ESLint runs with zero errors and eight warnings. Synthetic regressions, typecheck and production build passed. |
| IRL-012 ? Repository documentation continuity | Not specified | Canonical docs established locally. Revision 7 reconciliation completed in this iteration. |

Record the IRL-008 environment blocker and finish browser acceptance when a verified isolated environment is available. Keep IRL-009, IRL-010 and IRL-011 separately reviewable. Any assessment of a deployed IRL-008 risk needs an authorized environment and evidence.

## Sprint 1 - iterations 1.1 to 1.3

| Ticket | Status | Remaining review |
| --- | --- | --- |
| IRL-102 - Landing Page Redesign and Brand Foundation | Implemented locally / Review | Review actual desktop, tablet and mobile captures and validate auth behavior later in an isolated end-to-end environment. |
| IRL-102 - Landing follow-up | Implemented locally / Review | Review full-page light and dark captures. Footer legal links require approved Terms and Privacy Policy destinations before release. |
| IRL-103 - Supabase Auth Migration | Additive migration applied on the authorized development database. Development Supabase Auth active / Review. | Finish manual Google acceptance and signup email delivery. Production cutover remains gated. See [Auth setup](AUTH_SETUP.md). |
| IRL-104 - Login and Register Redesign | Implemented locally / Review | Review the responsive and dark captures. Publish and configure approved Terms of Service and Privacy Policy URLs before launch. |

The **Onboarding redesign is temporarily deferred** and remains in the backlog. Preserve routing for new and returning users when it resumes. Production Discover and map work stays in Sprint 3.

## Sprint 2, iteration 2.1 - Home Feed V2

| Scope | Status and acceptance |
| --- | --- |
| Home and responsive application navigation | Implemented locally / Review against the approved Home Feed V2 board. Desktop uses an icon rail and contextual panels. Tablet and mobile use a compact header, next-plan card and bottom navigation. |
| Feed, activities and recommendations | Uses the existing authorization and recommendation rules, actual confirmed attendance, and two real feed views. Review browser evidence in [Progress](PROGRESS.md) and [Home review captures](review/irl-home-v2/). |
| Legacy account linking recovery | The claim screen explains how to get help with the legacy password and links to reset the new provider password. A verified recovery flow for unlinked legacy credentials remains a release dependency. |

Home Feed V2 remains in review. Its shared navigation is used in the Sprint 2 plan routes. No new ticket ID is assigned to this iteration.

## Sprint 2, iterations 2.2–2.4

| Iteration | Status and scope |
| --- | --- |
| 2.2 Create Plan | Implemented locally / In review. `/activity/new` provides Basics, When & where, People and an editable review. Publication atomically creates the plan, organizer registration and feed announcement. |
| 2.3 Details and participation | Implemented locally / In review. The existing detail and join/leave routes show real capacity, eligible people, visibility and plan states. |
| 2.4 My Plans and host management | Implemented locally / In review. `/my-plans` shows upcoming plans and registration history, with a desktop calendar. Hosts can manage, edit or cancel eligible plans through the existing activity route. |

Browser evidence and implementation limits are recorded in [Progress](PROGRESS.md) and the [Sprint 2 screenshots](review/sprint-2-plans/). Drafts, end times, plan-specific chat, automated change notifications and private media storage need separate work. Onboarding redesign remains deferred. The next major phase is **Sprint 3 — Discover & Map**, subject to review of this batch.

## Sprint 2, iteration 2.5 - Unified Creation and Navigation Refinement

**Implemented locally and ready for Sprint 2 review.**

`/create` is the shared entry for Plan, Post, Alert and Poll. The existing plan wizard, publication rules and activity records are retained. Community actions preselect the content type and verify the originating membership. Edit Plan, Manage Plan and My Plans use explicit return destinations.

The photo-first Post composer supports optional location, date and an eligible hosted plan through existing fields. Friend tags require a post-to-user data relationship. Restricted post photos require an existing private storage bucket configured by `IRL_PRIVATE_POST_MEDIA_BUCKET`. Older media assets and private plan cover storage remain separate release work.

See [Progress](PROGRESS.md) and the [Unified Create captures](review/sprint-2-create/) for review evidence. **Sprint 3 — Discover & Map** is the next development phase. Onboarding redesign remains deferred.

## Sprint 3, iterations 3.1–3.5

| Iteration | Implementation and remaining gate |
| --- | --- |
| 3.1 Discover redesign | Implemented locally / In review. Discover uses the Home navigation and real Plans, People and Communities cards with confirmed counts and existing match scores. |
| 3.2 Unified search and filters | Implemented locally / In review. One field runs keyword search on submit and the existing Gemini workflow on explicit sparkle activation. View, keyword, city, category and date filters use the URL. AI results stay in the current Discover visit. |
| 3.3 Interactive activity map | Implemented locally / In review. MapLibre GL JS renders OpenFreeMap. The first map cities are Belgrade, Novi Sad and Niš. List keeps an all-locations option. |
| 3.4 Venue markers and activity previews | Implemented locally / In review. The map clusters distinct venues, groups nearby pins for the same venue, and displays only eligible plans. Create and Edit support an explicitly shared public map point, manual venue text, and reuse of a location from an upcoming public plan. |
| 3.5 Time, category and privacy | Implemented locally / In review. The map defaults to Today and Tomorrow and caps dates at seven local calendar days. Cancelled and started plans leave the map. Full plans remain visible. Activities without a pin or with a later date appear through authorized List results. |

The additive `activity_public_locations` migration was validated on loopback and applied to the authorized hosted development database after a verified backup. Existing plans have no guessed location. Map pins require explicit public venue selection. The Moments heat layer requires the Sprint 8 sharing model. IRL-003 AI reliability, business profiles, friend tagging and onboarding redesign remain deferred. See [Progress](PROGRESS.md) for validation. **Sprint 4 — Communities 2.0** is next after this review.

### Sprint 3.6 — Shared Location Services, Navigation & Activity Heat

Implemented locally / In review. Shared city and venue autocomplete uses the existing form fields and server-side Geoapify configuration. Confirmed, publicly shared plan destinations reuse the map pin table and optional additive location metadata. Location details can link to navigation providers. Discover's Activity Heat represents filtered upcoming public plans with one contribution per plan. Moments heat remains in Sprint 8.

Both migrations are applied on hosted development, and nine synthetic plans and invites are available there for map review. International city selection is supported in List and relevant forms. Geographic Discover coverage remains Belgrade, Novi Sad and Niš for this iteration. The next phase is **Sprint 4 — Communities 2.0**.

### Discover Map performance hotfix before Sprint 5

Implemented locally / In review. Discover reuses a complete city response for the same query and filters and requests only missing geographic cells when the existing server cap is reached. MapLibre retains its canvas and application sources during camera movements and data refresh. The authenticated activity endpoint remains uncached by browsers and intermediaries. The tab's bounded cache expires after 45 seconds by default and invalidates on relevant local mutations. The measured browser sequence fell from seven activity requests to one over the same nine gestures. See [Progress](PROGRESS.md) for the validation and rollout limits.

### Sprint 5 — Profiles, Connections & Business Profiles

Iterations 5.1–5.5 are implemented locally and in review. Profile pages use the shared navigation, city-only editor and existing activity and community permissions. Match Details uses the existing compatibility algorithm, visible shared data and the same badges as Home and Discover. Mutual connections use explicit requests and keep the existing directional follows and messaging rules.

The business foundation adds owner-managed public venue profiles and business events. Each business is shown as unverified. Geoapify verifies the selected address and coordinates for publishing. A User Plan can reference a venue or business event while keeping its own organizer, participant records and capacity. Discover includes upcoming business events in keyword results and recommendations. The map applies its existing city, bounds and local-date filters. Activity Heat still counts only eligible upcoming public User Plans.

Migration `20261227000200_add_connections_and_business_events` was validated on loopback and then applied to the authorized hosted development database after a fresh, verified backup. The 75-test suite, typecheck, lint, build, and isolated browser and database validation passed. See [Progress](PROGRESS.md) for test evidence, unavailable references and release gates. Iteration 5.6 below completes the deferred onboarding work. **Sprint 6 — Communication & Notifications** follows Sprint 5 review.

### Iteration 5.6 — Personal & Business Onboarding

Implemented locally and in review. Registration enters a shared onboarding choice. The personal path saves eligibility, identity, interests, optional city and privacy before opening Home. The business path saves a venue and public contact details and opens Business Management without creating a personal profile. The account can add a personal profile later. Completed legacy profiles still land on Home. Authorized managers and ownership transfers use invitations bound to existing account IDs and accepted by their recipients.

The local review used additive migration `20261227000300_add_onboarding_and_business_access` after the Sprint 5 business schema. Both are now applied to the authorized hosted development database. All seven new Prisma models are readable through the application connection. Development confirmation remains on until a project administrator changes it. The live no-confirmation signup check and re-enabling confirmation before public release remain gates. See [Progress](PROGRESS.md) and [Auth setup](AUTH_SETUP.md).

### Sprint 6 — Business Account Review

Implemented locally and in review as part of Communication & Notifications. Business onboarding and profile edits store the logo and banner through the existing Supabase Storage integration. The dashboard opens real event, profile and team workflows and separates active access from pending invitations. Owner-only autocomplete respects profile visibility, reciprocal blocks and account status. The Notification Center shows pending manager and ownership invitations to their intended recipient and uses the existing permission transaction for Accept and Decline. No schema change is required. Review the validation and deployment status in [Progress](PROGRESS.md).

Business posts, announcements and the public business feed are scheduled for Sprint 8. Business analytics, engagement metrics and paid promotions are scheduled for Sprint 9.

### Sprint 6 — Communication & Notifications

| Iteration | Status |
| --- | --- |
| 6.1 Inbox | Implemented locally / In review. All, Direct and Groups filters, conversation search, real previews and unread badges. Tablet and desktop keep a two-pane layout. Mobile shows Inbox or the open conversation. |
| 6.2 Direct chat | Development validation passed / In review. Existing conversations, replies, reactions and deletion are retained. Retry reuses the same message ID. The app hides blocked, inactive and hidden conversations. Shared plan cards use the recipient's activity permissions. Private image delivery and blocked access passed on hosted development. |
| 6.3 Community chat | Implemented locally / In review. Active members can read and send. The chat links back to the community and surfaces its next visible plan. Blocked or inactive senders are excluded from the timeline and unread counts. |
| 6.4 Plan chat | Development validation passed / In review. Dedicated text chat uses confirmed participation or host access and existing plan visibility. Sprint 7 corrects the lifecycle so only explicit host end or cancellation makes the conversation read-only. The plan detail and organizer links appear when the additive schema is present. |
| 6.5 Notification Center | Development validation passed / In review. Real notifications support All and Unread, individual and bulk read, dismiss and authorized destinations. Existing business invitations remain actionable in a separate section. Connection request and acceptance notifications passed recipient checks on hosted development. |

Applied `20261227000400_add_plan_chat_and_connection_notifications` on the authorized hosted development database after verifying a pre-migration backup. Also reconciled the missing historical community and messaging schema and protected the historical meetup-feedback table with row-level security in the same transaction. Existing identities, messages and business invitations were preserved. See [Progress](PROGRESS.md) for acceptance checks. Sprint 7 follows Sprint 6 acceptance.

### Sprint 7 — IRL Now Mode

| Iteration | Status |
| --- | --- |
| 7.1 Interests 2.0 | Implemented locally / In review. Searchable canonical catalog, aliases, multiple categories, favorites, suggestions queued for review, and reuse in onboarding, Edit Profile, Discover and Plan creation. Specific shared interests count more in compatibility. |
| 7.2 Availability Mode | Implemented locally / In review. Explicit opt-in, bounded durations, city or approximate area, travel and setting preferences, and server-enforced expiry. Business-only accounts are excluded. |
| 7.3 Available Now Discovery | Implemented locally / In review. Smart Invites, suggested authorized plans, nearby events and chronological upcoming options. Discover List and Map reuse their existing routes and visibility rules. |
| 7.4 Smart Group Invites | Implemented locally / In review. Bounded atomic cohort allocation, invitations with expiry, one private conversation from the second acceptance, open-seat recruitment, left-group exclusion, and recipient-specific catch-up. |
| 7.5 Integration | The additive migration is applied to the authorized hosted development database. Home has the compact availability entry. The Vercel deployment target, unattended reconciliation setup and visual browser review remain open. Ordinary Plan Chat stays writable after its scheduled start. |

Migration `20261227000600_add_irl_now_mode` adds the catalog metadata, favorites, suggestions, plan tags, availability, groups, membership and messages. Existing users, profile-interest associations, plans and chat remain in their current tables. Review the operational settings and validation in [README](../README.md) and [Progress](PROGRESS.md). **Sprint 8 — Moments & Social Feed** follows Sprint 7 review.

### Sprint 8 — Moments & Social Feed

| Iteration | Status |
| --- | --- |
| 8.1 Moments | Implemented locally / In review. Unified Create supports photo-first Moments, private image processing, optional venue/date/eligible plan/tags/audience and separate public map opt-in. Eligible past plans link to the Moment composer. |
| 8.2 Social feed and interactions | Implemented locally / In review. Moments reuse Home Feed V2, Profile, Communities and post details. Posts and Moments support durable connection tags, recipient notifications and self-removal. Replies inherit the parent post's audience. |
| 8.3 Discover Map | Implemented locally / In review. Separate Moments layer and heat use qualifying recent public-venue records, photo markers and shared venue grouping and map cache. |
| 8.4 Business updates | Implemented locally / In review. Accepted managers and owners can publish organic text or photo updates from the dashboard, including links to existing official events. Updates appear on public business profiles and relevant Home results. |
| 8.5 Integration | 102 regressions and authenticated hosted-development HTTP validation passed. The additive migration and private Storage bucket are in place on the authorized development project. Browser screenshots, cross-viewport and theme acceptance are open. |

The map window defaults to 24 hours from publication and is configurable independently of content retention. The next planned feature phase is **Sprint 9 — Monetization and Business Analytics**, after Sprint 8 review. The Sprint 9 brief moves extensive cross-product acceptance to Sprint 11.

### Sprint 9 — Monetization & Business Promotion

| Iteration | Status |
| --- | --- |
| 9.1 AI, people search and personalization | Implemented locally / In review. Both Gemini paths use one budget and quota service. Keyword and handle search stay independent. Learned affinities use a bounded, recent public-activity history and separate advertising preferences. Regional event discovery requires viewer travel opt-in and explicit destination approval. |
| 9.2 Free, Premium and gifts | Implemented locally / In review. Server-authoritative membership, one-time gift with expiration, dismissals, sandbox receipt and event records, saved searches and in-app plan alerts. Commercial flags are disabled by default. |
| 9.3 Business insights and promotions | Implemented locally / In review. Authorized views and click aggregates, campaign draft and approval workflows, relevant clearly labeled For You slots, viewer feedback and ad-free Premium. Existing business publishing remains available to Free accounts. |
| 9.4 Billing and acceptance | Implemented locally / In review. Signed viewport tickets, per-campaign locking, spend and impression ceilings, versioned sandbox pricing, ledger credits and maintenance services. Production activation requires separate authorization and measurement acceptance. |

**Sprint 10 — Administration & Platform Operations** follows review. The Admin Portal can use the existing services for approval, AI budgets, announcements, maintenance and platform metrics. **Sprint 11 — Web QA, polishing and release** follows administration. **Sprint 12** begins native development after the web release gate.

### Sprint 10.1 — Admin Portal Foundation

Implemented locally / In review. Separate staff sign-in, Supabase TOTP verification, short server-controlled staff sessions, Owner-managed permissions and invitations, backup authenticators and append-only audit records. The existing consumer and business journeys remain separate. See [staff authentication and Owner setup](AUTH_SETUP.md#sprint-101-staff-portal) and [validation](PROGRESS.md). Later Sprint 10 dashboards and moderation, promotion, finance and content workflows remain scheduled separately.

## Revision 7 delivery sequence

| Sprint | Goal and gate |
| --- | --- |
| 0 | Source audit, security and core stabilization, including IRL-008/009/010 and the IRL-011 baseline. |
| 1 | Public Landing V2 (IRL-102), staged Supabase Auth integration (IRL-103) and shared authentication redesign (IRL-104), with onboarding redesign temporarily deferred. |
| 1B | Review the IRL-001/002 implementation and outstanding database/browser acceptance. IRL-003 reliability is deferred to later QA. |
| 2 | Home Feed V2, activity lifecycle and Unified Create. Iterations 2.1–2.5 are implemented locally. Review the browser evidence for plan participation, protected photos, the four content types and navigation. |
| 3 | Discover and map, implemented locally / In review. Hosted development migration and map fixture verification passed. Review the browser evidence before acceptance. |
| 4 | Communities 2.0. My Communities, Upcoming, recommendations, membership and visibility. |
| 5 | Profiles, mutual connections, Match Details, business venues and events. Iterations 5.1–5.6 are implemented locally and in review. Hosted development migrations passed. Hosted signup acceptance is open. |
| 6 | Communication and notifications. Iterations 6.1–6.5 and Business Account Review are implemented and in review. Hosted development has the plan chat and notification migration and private chat Storage. |
| 7 | IRL Now Mode, iterations 7.1–7.5. Applied the additive migration to authorized hosted development. Finish browser acceptance and verify the Vercel rollout target. |
| 8 | Moments and Social Feed, iterations 8.1–8.5. Implemented locally / In review. Hosted development migration, Storage and authenticated HTTP checks passed. Visual browser acceptance remains open. |
| 9 | Sandbox monetization, business insights and promotion foundations, implemented locally / In review. Live spending, charges and sponsored delivery remain approval-gated. |
| 10 | Administration & Platform Operations, including the Admin Portal and operational workflows. |
| 11 | Extensive web QA, polishing and release. Cross-product security, accessibility, responsiveness, themes and rollback. |
| 12+ | Native development begins after the web release gate, followed by parity, platform acceptance and release. |

Sprint numbers are planning units. Exact dates, estimates, later ticket IDs and detailed product decisions remain open where Revision 7 leaves them unresolved. Its first visible web implementation slice is Landing V2 (IRL-102). The Design Logbook's Home/Feed concept is a design workstream. Preserve approved design decisions and consult the relevant boards when each slice begins.

## Iteration and acceptance structure

- Keep established `IRL-###` task IDs. Use task-local iteration labels, for example `IRL-008 / iteration 1` and `IRL-012 / iteration 1`.
- Record each meaningful implementation/review pass in [Progress](PROGRESS.md), with evidence and unresolved gates. A retrospective entry must identify its source.
- Separate planned, in-progress, implemented locally/in-review and accepted work. Track committed/deployed independently; neither follows automatically from acceptance.
- Every task has scope, acceptance checks, changed paths, results, risks and a next action. Missing roadmap criteria remain visibly unresolved.
- For UI, approval requires source-aligned desktop/mobile designs, theme/state behavior and accessibility checks. Inter is prescribed for the current public web and authentication surfaces.

## Decision record

| Date | Decision / reconciliation | Source |
| --- | --- | --- |
| 2026-12-23 | Electric Iris, neutral foundation, light/dark/system and navigation rules; retain tentative statuses for font, measurements and assets | Design Logbook v1.6 and its preserved v0.1–v1.6 history |
| 2026-12-25 | Incremental application development; Supabase Auth target; web before React Native | User's IRL-012 instructions |
| 2026-12-25 | Persist repository instructions, plan, progress and design companion; preserve existing IRL-008 work and naming | User's IRL-012 instructions |
| 2026-12-25 | Separate backlog source still required; no invented next ticket or approved sprint ordering | Repository/connected-source discovery in IRL-012 |
| 2026-12-25 | Reconciled Revision 7 and recorded User-confirmed next task IRL-009. GitHub rename authorized separately in the current request. | Revision 7 and current user instructions |
| 2026-12-25 | Combined IRL-010/001/002/011 in the final Sprint 0 iteration. Deferred IRL-003 to later QA and set Sprint 1 Landing Page Redesign as the next phase after review. | Current user instructions |
