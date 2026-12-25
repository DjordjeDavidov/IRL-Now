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

Current status is **Sprint 1, iterations 1.2 and 1.3**. IRL-103 and IRL-104 deliver the staged Supabase Auth integration and shared Login/Register design. IRL-102 delivers the public landing and fictional read-only `/demo`. Onboarding redesign is next. See Progress for the staging and release gates.

## Current implementation and approved target

| Area | Current implementation | Approved direction |
| --- | --- | --- |
| Web | Next.js 16.2.1 App Router, React 19.2.4, TypeScript 6.0.2 | Preserve the application and redesign incrementally |
| Data | PostgreSQL, Prisma 6.18.0, existing user IDs and relationships | Preserve identities and relationships through future changes |
| Authentication | Legacy email/password login remains the default. Supabase Auth SSR is available behind an environment flag. | Stage and review the [Supabase Auth cutover](docs/AUTH_SETUP.md) before enabling it for users. |
| Storage | Supabase Storage through server-side integration | No storage migration authorized by this documentation task |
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
