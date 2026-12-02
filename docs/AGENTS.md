# AGENTS.md: Rules for coding agents (Codex)

Read this file at the start of every task. These rules override your own judgment about what would be "nice to have".

## Source-of-truth documents
1. [PRD.md](PRD.md) defines what we build and what we do not build. **Wins on product behaviour.**
2. [ARCHITECTURE.md](ARCHITECTURE.md) defines structure and rules. **Wins on structure.**
3. [SECURITY.md](SECURITY.md) defines security and data rules.
4. [TASKS.md](TASKS.md) lists tasks in order. Work on one task at a time.
5. [DECISIONS.md](DECISIONS.md) logs approved deviations and ideas.

If documents conflict, or something is ambiguous, **stop and ask**. Do not guess.

## Scope control (most important)
- Build only what the current task in `TASKS.md` asks for.
- Do not add pages, features, endpoints, components, config options or abstractions that are not in `PRD.md` or the current task.
- Good idea outside scope? Write it under "Ideas" in `DECISIONS.md` and continue. Do not implement it.
- Do not refactor, rename, reformat or move files outside the current task.
- Do not change the repo layout in `ARCHITECTURE.md` section 5.
- Do not start the next task. Finish, report, and wait for "go to T#".
- Prefer the simplest solution that meets the acceptance criteria.
- Allowed server routes: `/api/twin/parse` and `/api/twin/explain`; `/api/account/delete` (from T21); `/api/health` (from T23). Do not add others.
- Build P0 before P1. Do not start P1 tasks until Milestone A is approved. Do not start Production tasks (T16 and later) until Milestone B is approved.

## Dependencies
- Allowed without asking: `next`, `react`, `react-dom`, `typescript`, `tailwindcss`, `zod`, `zustand`, `vitest`, `recharts`, `three`, `@react-three/fiber`, `@react-three/drei`, `xlsx` (SheetJS), `@react-pdf/renderer`, `next-intl`, `idb`, `fake-indexeddb` (dev only), `@google/genai`, `eslint` and plugins, `prettier`. **From T16 only:** `@supabase/supabase-js`, `@supabase/ssr`, `supabase` (CLI, dev). **From T23 only:** `@sentry/nextjs`.
- **Anything else requires approval.** Stop, explain why and what the alternative is, wait. Log approvals in `DECISIONS.md`.
- Do not install Supabase packages, auth libraries or Sentry before the task that allows them.
- Pin exact versions and commit the lockfile. Prefer versions published at least two weeks ago.

## Engine rules (`modules/cash-engine`)
- Pure TypeScript. No React, Next, fetch, storage, Gemini, `Date.now()`, `Math.random()` or env access.
- Imports allowed: `modules/schemas` only.
- Money is **integer halalas**. Never floats. Convert to SAR only in display code.
- `simulate()` must not mutate inputs. Work on a deep copy.
- Engine changes need tests in the same change. Never weaken or delete a golden test to make it pass.
- Bump `ENGINE_VERSION` when calculation behaviour changes.
- Decision Guard is intentionally simple: one movable item, earliest passing month, no ranking engine.

## AI / Twin rules
- The LLM never produces, estimates or edits a financial number.
- LLM output is untrusted: validate with zod, reject invalid output, never execute it directly.
- Explanations quote only `RunResult.explanationFacts`. A deterministic template fallback must always exist.
- Gemini is called from server routes only. The key never reaches client code.

## Architecture boundaries
- `cash-lab`, `reports`, `twin` and `inputs` never import `cash-engine` and do no money arithmetic. They receive plain data or a `RunResult` as props.
- Only page-level containers in `app/[locale]/**` call `runScenario()`.
- No view recomputes balances. Every displayed figure comes from a stored `RunResult`.
- Snapshots and runs are immutable and append-only. No update or delete paths for them (only demo-mode `clearAll()` and the owner-only `delete_company` RPC).
- All storage access goes through `StorageAdapter`.
- The PDF is generated **in the browser** from a stored run. The engine runs in the browser. Server routes never compute or render company figures.
- Supabase client creation lives only in `modules/storage` and `modules/auth`. Views never import it.
- In signed-in mode, tenant isolation is enforced by Postgres RLS. Never rely on UI checks for security, and never weaken, disable or bypass RLS. Every new table gets RLS in the same migration, with tests.
- Schema changes only through files in `supabase/migrations`. Never edit the production schema by hand.
- The service-role key is read only in `app/api/account/delete`. Never in client code, logs or `NEXT_PUBLIC_*`.
- Legal pages are DRAFT placeholders. Never present generated text as final legal wording or claim regulatory compliance.
- Import boundaries are enforced by ESLint. Do not disable these rules.

## Code and UI conventions
- TypeScript `strict`. No `any` without a justifying comment. No `@ts-ignore`.
- Tailwind logical properties only (`ms-*`, `me-*`, `ps-*`, `pe-*`, `text-start`). Never `ml-*`, `mr-*`, `left-*`, `right-*` for direction.
- Two locales: Arabic (default, `dir="rtl"`) and English (`dir="ltr"`), switchable by the user. Every UI string goes through `messages/ar.json` and `messages/en.json`; add keys to **both** files in the same change. No hard-coded text.
- Never store rendered sentences in a `RunResult`. Store message keys and params; render text at display time in the active language. Use Latin digits (0-9) in both languages.
- Say "below the reserve", not "out of cash". Label results as month-end projections.
- Keep files small and focused.

## Definition of done for every task
Run and pass: `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`.

Then report: what changed (files), how each acceptance criterion was met, anything uncertain or skipped, any dependency added (with approval). One commit per task: `T<number>: <short description>`. Never commit secrets, `.env` files or real company data.

## Hard prohibitions
- No payments, money movement, collection messages or loan/borrowing actions or recommendations.
- No real company data. Fictional demo data only.
- No auth, accounts or Supabase before T16. From T16, follow `ARCHITECTURE.md` section 8 exactly.
- No day-level cash warnings or daily engine. Monthly model only.
- No network calls from the engine. No secrets in logs, client bundles or commits.

## When blocked
Stop and ask. Give the blocker, the options you see, and your recommendation. Do not work around a rule in this file.
