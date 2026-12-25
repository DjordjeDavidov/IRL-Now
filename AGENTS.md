# Repository instructions for Codex

These instructions apply throughout this repository. Follow applicable higher-priority instructions and the user's current authorized scope. This file is the persistent workflow entry point, not a replacement for the backlog or progress history.

## Before every task

1. Verify the repository root, current branch, HEAD commit and working tree. The workspace may open one directory above this Git repository. Preserve all pre-existing uncommitted and untracked work, including generated files; never silently reset or clean it.
2. Read this file, `README.md`, `docs/PROJECT_PLAN.md`, and the current status plus latest relevant iterations in `docs/PROGRESS.md`. Read task-relevant implementation files before editing. Read any more-specific `AGENTS.md` in the affected subtree.
3. For UI, branding or navigation work, read `docs/DESIGN_SYSTEM.md` and the linked Design Logbook. For roadmap changes, consult the linked Product Backlog/Roadmap when it becomes available. Do not invent missing approval, ticket IDs, priority or acceptance criteria.
4. Identify the current task ID, intended outcome, acceptance checks, constraints and unresolved dependencies. Distinguish approved decisions, implemented behavior, proposals and unknowns. Resolve routine choices within existing authorization; ask only for information required to settle an unresolved decision, while progressing independent work.

## Implementation rules

- Continue the existing application incrementally. Preserve user IDs, database relationships, authentication/onboarding behavior and useful existing functionality unless a task explicitly changes them.
- Supabase Auth is the approved target and is implemented behind an opt-in flag. Legacy authentication is the default pending the cutover. Read `docs/AUTH_SETUP.md` for identity mapping, session, linkage, migration and rollback requirements before auth work.
- Web comes first; React Native/Expo follows. Share design concepts, tokens and suitable types/business logic without prematurely rebuilding the web application.
- The authorized repository name is `IRL-Now` on GitHub and `IRL Now` for the local checkout folder. Use the checkout path recorded in Progress. Keep package and application branding changes within their assigned scope.
- Keep credentials and password verification server-side. Use explicit user selections and minimal boundary projections. Never pass a raw user record to a client component or API response. Do not log real hashes, credentials, tokens or secret environment values.
- For user-data boundary changes, run `npm run test:security`, relevant type checking and direct ESLint checks; run a production build when appropriate. Synthetic tests are not a substitute for outstanding browser/integration validation.
- Check existing runtime schema-support helpers before database-backed tests. Never run migrations, seeds, resets, commit, push or deployment merely as a consequence of another task; require authorization within the task's scope.
- Keep changes focused. Report baseline tooling problems separately rather than quietly expanding scope. Do not fix unrelated lint or design issues during security/documentation work.

## After every iteration

1. Update `docs/PROGRESS.md` before handing off, including partial or blocked work. An iteration is one meaningful task/review pass, not every tool call. Use the next task-local iteration number.
2. Record date, task ID, branch/base commit, objective, changed paths, decisions and their sources, exact checks/results, checks not run, known risks, pending review and the next action. Never claim a check passed unless it ran; attribute evidence carried forward from an earlier iteration.
3. Preserve old iteration entries. Correct errors with a dated correction or superseding entry instead of erasing history. Keep the top current-status summary accurate.
4. Update `docs/PROJECT_PLAN.md` when scope, order, dependencies or ticket status changes. Update `docs/DESIGN_SYSTEM.md` only for confirmed design decisions or clearly labeled implementation discrepancies. Keep command/setup changes in README.
5. Reuse these canonical files. Do not create parallel plans, daily progress files or copied design decision logs. Link the existing external Design Logbook and preserve its versioned history; editing that external Page requires task authorization.
6. Inspect the final diff and verify pre-existing changes were preserved. Report implemented/in-review separately from accepted/done, committed and deployed. Supply a concrete next action and all material blockers.

## Review and completion

Use these states: planned; in progress; implemented locally / in review; accepted; blocked/deferred (with a reason). A passing build does not establish browser behavior or user acceptance. For UI acceptance, account for desktop/mobile, light/dark/system, interaction states, accessibility and the design source's unresolved decisions.

Current Sprint 0 guardrails and exact task status live in the plan and progress log. Do not restart IRL-008 or overwrite its uncommitted changes when beginning a new task.
