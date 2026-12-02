# TASKS.md: Ordered task list

## Rules
- Work on **one task at a time**, in order. Do not start the next until the human says "go to T#".
- Each task has **Scope**, **Acceptance criteria** and **Out of scope**. Do only what is in Scope.
- Every task ends with `lint`, `typecheck`, `test`, `build` passing, a summary report, and one commit `T#: <description>`.
- If a task is unclear, conflicts with another document, or needs something unlisted (such as a dependency), **stop and ask**.
- Mark `[x]` only when the human approves.

Legend: `[ ]` not started, `[~]` in progress, `[x]` approved
Priorities follow `PRD.md` section 3: **P0** = T1 to T9, **P1** = T10 to T14, hackathon hardening = T15, **Production** = T16 to T24 (accounts, tenancy, privacy, operations). Do not start Production tasks until Milestone B is approved.

---

## Phase 0: Foundation

### [~] T0: Project setup and guardrails
**Scope**
- Next.js (App Router) + TypeScript strict + Tailwind. Folder layout from `ARCHITECTURE.md` section 5 (placeholder `index.ts` files are fine).
- ESLint `no-restricted-imports` enforcing the dependency direction (engine imports `schemas` only; `cash-lab`, `reports`, `twin`, `inputs` cannot import the engine).
- Prettier, Vitest, scripts: `lint`, `typecheck`, `test`, `build`.
- `.gitignore` (including `.env*`), `.env.example` (`GEMINI_API_KEY` only), and the six docs at the repo root.
- `next-intl` with Arabic (default, RTL) and English (LTR): `messages/ar.json` and `messages/en.json`, `/[locale]` routing, a header language switcher, Latin digits in both languages, a trivial home page proving both directions with local fonts (no CDN).
- Security headers (`SECURITY.md` section 7).

**Acceptance criteria**
- All four scripts pass on a clean install.
- A deliberate forbidden import (engine importing React) fails lint; demonstrate, then remove.
- Home page renders RTL in Arabic and LTR in English with local fonts; the switcher changes language and direction without a full data loss.
- No dependency outside the allowed list; no Supabase or auth packages.

**Out of scope:** features, screens, storage, AI, 3D, PDF.

---

## Phase 1: Core engine (no UI) · P0

### [~] T1: Schemas and money helpers
**Scope**
- zod schemas and types in `modules/schemas` per `ARCHITECTURE.md` section 6.
- `money.ts`: `sarToHalalas`, `halalasToSar`, `formatSar` (display only).
- Tests for helpers and schema accept/reject cases.

**Acceptance criteria**
- Schemas reject non-integer or non-positive amounts, invalid dates and over-long strings.
- No floating-point drift (test inputs like 0.1 + 0.2 SAR).
- `NextStep`, `OptionResult.failure` and `assumptions` store **message keys and params, never rendered text**; a schema test rejects free-text sentence fields.
- All tests pass.

**Out of scope:** simulation, storage, UI.

### [~] T2: Simulation engine and golden tests
**Scope**
- `months.ts` and `simulate(snapshot, overrides) -> PlanResult` per `ARCHITECTURE.md` sections 7.1 and 7.2.
- `fixtures/`: fictional distributor. Opening SAR 200,000; reserve SAR 100,000; operating payments SAR 85,000 per month; receipts SAR 100,000 per month where Month 1's includes a SAR 90,000 invoice moved to Month 3 (Month 1 receives 10,000, Month 2 receives 100,000, Month 3 receives 190,000).
- Golden tests for the table in `ARCHITECTURE.md` section 14 (baseline; buy in month 1, 2, 3; invoice slips to month 4 gives month 3 close SAR 57,000).
- Edge tests: unchanged scenario equals baseline; invoice conservation (moved, not duplicated); recurring cost from start month every month; one-time cost once; closing equal to reserve passes and one halala below fails; negative balances; input not mutated.
- Window tests: item on or before as-of date excluded; item after as-of date in as-of month rolled into Month 1 and flagged; item after Month 6 excluded and flagged; recurring item starting before the window.
- `version.ts` with `ENGINE_VERSION`.

**Acceptance criteria**
- All golden numbers match exactly in halalas.
- Engine imports only `modules/schemas` (lint-verified).
- Output includes per-month opening, receipts, payments, closing, first breach, minimum and its month, ending cash, drivers, and window flags.

**Out of scope:** Decision Guard, next step, UI, storage.

### [~] T3: Decision Guard, next step and run assembly
**Scope**
- `guard.ts`: one movable item, `searchRange`, locked items fixed; run every permitted month; recommend the **earliest passing month**; explain why earlier months failed. **No ranking engine.**
- `nextStep.ts`: `proceed | defer | hold` with message keys and params for reason, trade-off, next action, assumption to verify and rerun condition (no hard-coded sentences in the engine), and one sensitivity (delayed receipt slips one more month: recommended month's close and whether it breaches). If nothing passes: `hold` with `remainingGap`, no fabricated fix.
- `runScenario.ts`: assemble the full `RunResult` (baseline, tested, options, recommended, nextStep, assumptions, explanationFacts, engineVersion).
- Tests: golden demo gives `defer` to month 3, tested minimum 58,000 to recommended 108,000, month 2 fails, sensitivity month 3 close 57,000 breaching; locked items never moved; hiring and total six-month spend identical across options; no-feasible case returns Hold and gap; equal-to-reserve passes.

**Acceptance criteria**
- Golden demo produces `defer`, month 3, with the SAR 90,000 collection date as the assumption to verify (as a message key with params).
- The engine contains no Arabic or English text.
- No-feasible case never fabricates a fix.
- Engine still imports only `schemas`.

**Out of scope:** UI, AI, storage, PDF.

---

## Phase 2: Persistence and the end-to-end manual path · P0

### [~] T4: Storage adapter (IndexedDB)
**Scope**
- `StorageAdapter` and IndexedDB implementation in `modules/storage` (`ARCHITECTURE.md` section 8). Insert-only snapshots and runs; `clearAll()`.
- Tests with `fake-indexeddb`.

**Acceptance criteria**
- Save then reload returns identical objects, zod-validated on read.
- No update or delete methods for snapshots or runs.
- Corrupt records are rejected safely without crashing.

**Out of scope:** Supabase, Auth, UI.

### [~] T5: Data screen (`البيانات`)
**Scope**
- `/data`: load the fictional company; edit opening cash, as-of date, reserve; add, edit, remove transactions manually (movable or fixed; confirmed or assumed).
- Save creates a **new snapshot** with `parentSnapshotId`. "Clear my data" action.
- Visible flags for rolled-forward and excluded items.
- All strings through `ar.json` and `en.json`; correct in both RTL and LTR.

**Acceptance criteria**
- Demo loads and saves a snapshot.
- Editing and saving again creates a second snapshot; the first is unchanged.
- Invalid data cannot be saved; errors shown inline.

**Out of scope:** Excel import, AI.

### [~] T6: Dashboard (`نظرة عامة`)
**Scope**
- `/dashboard`: last recorded balance and date (labelled separately from projections), reserve, projected month-end line (Recharts), first breach or "none" with contributing movements, upcoming receipts and payments, confirmed vs assumed, source and update info.
- Reads `RunResult.baseline` from a page-level container calling `runScenario()`. No money arithmetic in UI. Unaffected by lab scenarios. Projection label visible.

**Acceptance criteria**
- Demo baseline shows no breach and lowest month-end SAR 125,000.
- Works at mobile width.
- Wording uses "below the reserve".

**Out of scope:** Cash Lab, 3D, AI.

### [~] T7: Cash Lab with manual controls and 2D comparison (`مختبر السيولة`)
**Scope**
- `/lab`: manual controls to move a receipt, add recurring hiring cost, add a one-time purchase, choose locked items, mark the one movable purchase, set the permitted search range, then run.
- 2D chart and table: tested vs alternatives, same selected month in both series, common reserve line, exact SAR amounts, source transactions for each breach, minimum labelled as lowest month-end balance across six months.
- Next-step card (`وش الخطوة التالية؟`).

**Acceptance criteria**
- Manual controls reproduce the golden demo: month 3 gives 108,000; month 2 fails at 58,000 with its reason shown.
- No-feasible case shows Hold and the remaining gap.
- Stored snapshot unchanged after testing.

**Out of scope:** Twin, 3D, voice.

### [~] T8: Saved decisions (`القرارات المحفوظة`)
**Scope**
- Save a scenario and its runs. `/decisions` lists scenarios and runs.
- "Rerun against latest snapshot" stores a **new run**; the old run is kept. Opening an old run renders it **without recomputation**.

**Acceptance criteria**
- Change an invoice date on `/data`, rerun a saved scenario, see two runs; the old one shows its original numbers and assumptions.
- Reload preserves everything in the same browser.

**Out of scope:** PDF, Supabase, cross-device sync.

### [x] T9: PDF in the browser (Arabic and English)
**Scope**
- One-page PDF generated **in the browser** from a stored `RunResult` using `jspdf` (dynamic import, approved in D-004) and embedded Arabic and Latin fonts in `public/fonts`. The PDF follows the active language. No recalculation, no server route.
- Contents per `ARCHITECTURE.md` section 12. Download buttons on `/decisions` and `/lab`.
- If direct rendering cannot meet Arabic quality, build the print-optimized HTML view fed by the same stored run and **stop for approval**; log in `DECISIONS.md` (D-004).

**Acceptance criteria**
- Arabic is shaped and RTL-correct on the golden run (manual inspection); the English PDF is LTR with the same figures.
- Changing the UI language and re-downloading an old run gives the same numbers in the other language.
- Parity test: min balance, first breach, ending cash and recommended action equal the screen for the same run.
- Old run's PDF still shows its original figures after a rerun.

**Out of scope:** Twin, Excel.

> **Milestone A (P0 complete):** from a fresh browser, manual flow works end to end: dashboard, change purchase month, compare, save, reload, rerun, download the PDF in both languages, with no AI, mic or WebGL. **Stop and report.**

---

## Phase 3: Inputs and the Twin · P1

### [x] T10: Excel template and import preview
**Scope**
- Downloadable `.xlsx` template and client-side importer in `modules/inputs`, following `SECURITY.md` section 6.
- Preview shows amount, direction, category, due date, expected date, recurrence and movable status; flags invalid values, missing required fields, possible duplicates, rolled-forward and excluded items. User can **confirm or cancel**; nothing imports until confirmed; confirmation creates a new snapshot.

**Acceptance criteria**
- Valid file imports after confirmation; cancelling imports nothing.
- Invalid rows are flagged, not silently fixed.
- `.xlsm`, oversized and over-limit files are rejected; `=`, `+`, `-`, `@` cells are treated as text.

**Out of scope:** accounting integrations, invoice extraction.

### [x] T11: Twin parse (text first)
**Scope**
- `POST /api/twin/parse` with Gemini function calling (`propose_scenario`, `ask_clarification`) per `ARCHITECTURE.md` section 9 and `SECURITY.md` sections 5, 7, and 8: validation, length limits, rate limit, timeout.
- `/lab` UI: text box, clarification questions, assumptions confirmation card, then run. Accepts Arabic or English text and replies in the active language. Manual path remains when Gemini is unavailable.

**Acceptance criteria**
- `أجّل المعدات، بس لا تغيّر التوظيف` proposes: equipment as movable, hires locked, search range months 2 to 6; waits for confirmation; then the run recommends month 3.
- The English equivalent ("Delay the equipment purchase, but keep the hiring plan") produces the same proposal and result.
- "Find the earliest date" confirms the allowed range instead of demanding a target date.
- An ambiguous item, amount or range triggers one clarification, not a run.
- Invalid or injected model output is rejected (mocked bad outputs tested).
- API key is absent from the client bundle (verify).

**Verification (2026-12-02):** Arabic and English golden cases passed with mocked Gemini calls and live calls through the production build using `gemini-3.5-flash-lite` (D-020). The live route selected equipment, kept both hires locked, and requested the earliest month within the existing range. The route returned the manual-fallback response with no key, and the client bundle did not contain the Gemini key name or a synthetic build-time key. Interactive browser automation was not verified.

**Out of scope:** voice, 3D, explanation text.

### [x] T12: Twin explanation with fallback
**Scope**
- `POST /api/twin/explain`: first-person text in the active language (Arabic or English) from `explanationFacts` and approved assumptions only. Server verifies every number appears in `explanationFacts`, otherwise returns the deterministic template. Template also used when Gemini fails.

**Acceptance criteria**
- Golden explanation states the SAR 108,000 figure and the next step correctly.
- A mocked output with an unlisted number is replaced by the template.
- With Gemini disabled, an explanation still appears.

**Verification (2026-12-02):** The served production route returned grounded Gemini explanations in Arabic and English and the localized template in both languages when started without a key. Automated tests verified the stored golden result renders SAR 108,000 and month 3, unlisted numbers and unsupported claims are replaced, and older runs retain their original facts. The Chrome automation host was unavailable for an interactive click-through.

**Out of scope:** voice playback, 3D.

---

## Phase 4: Signature experience · P1

### [x] T13: 3D tanks and timeline
**Scope**
- R3F scene in `modules/cash-lab`: equal-scale before/after tanks (tested vs recommended), shared reserve line, exact SAR labels as HTML text, subtle flow cues, fixed camera, animated levels, no fluid physics.
- Month replay with both tanks on the same month; final label states the lowest **month-end** balance across six months. Drag the purchase card or choose a month; selecting a risky month shows the receipts and payments behind it.
- 2D chart and table fallback without WebGL and on mobile. Scene takes `RunResult` props only.

**Acceptance criteria**
- Golden demo shows SAR 58,000 vs SAR 108,000 against the reserve line.
- Negative values are shown in text even when the tank is empty.
- Fallback appears without WebGL.
- No engine import in `cash-lab` (lint-verified).

**Verification (2026-12-02):** The human saw the 2D chart in the narrow preview, then confirmed that the tanks worked in Chrome and approved T13. All 152 tests, lint, type check and production build passed. Tests cover the stored six-month minima, common reserve, signed negative balances, synchronized month selection and the no-WebGL fallback. A fresh browser session through save and PDF export was not independently repeated for T13.

**Out of scope:** voice.

### [x] T14: Voice input (Arabic required, English best effort)
**Scope**
- Web Speech API with language following the active locale (`ar-SA`, `en-US`) feeding the same parse flow as typed text; mic and waveform indicator; typed fallback when unsupported or denied. Optional explanation playback, off by default.

**Acceptance criteria**
- The spoken Arabic golden command follows the typed path, including confirmation, on the chosen demo browser. English voice works on a best-effort basis.
- Unsupported browser or denied permission falls back to typing without errors.

**Verification (2026-12-02):** The human confirmed the voice feature worked in Chrome and approved T14. All 162 tests, lint, type check and production build passed. A simulated Arabic transcript followed the text request through explicit confirmation to the golden amounts, and tests covered unsupported, denied and unavailable speech. The live parse route returned the expected equipment and hiring-lock proposal for Arabic and English text. English microphone capture was not independently verified.

**Out of scope:** server-side speech-to-text.

---

## Phase 5: Hardening

### [x] T15: Hackathon hardening and demo readiness (local handoff approved)
**Scope**
- Walk the demo-mode items of the `SECURITY.md` checklist and fix gaps.
- Run the `PRD.md` section 8 release checklist: golden fixture and boundary tests; manual 2D flow; Excel preview and cancellation; invalid AI response; one clarification; golden Arabic voice or text fallback; both languages checked on every screen and in the PDF; save, reload, rerun after a changed date with the old PDF unchanged; clean browser profile check of the deployed demo and downloaded PDF.
- Empty, loading and error states; mobile width; basic accessibility (contrast, keyboard, labels).
- Update `DECISIONS.md` with outcomes (for example the PDF approach).

**Acceptance criteria**
- Security checklist ticked or each gap documented.
- The demo test (`ARCHITECTURE.md` section 17) passes from a fresh browser session, including the no-AI and no-WebGL paths and both languages.
- `lint`, `typecheck`, `test`, `build` pass.

**Local verification (2026-12-02):** See D-022 in `DECISIONS.md`. All 166 tests and all four project checks passed. The rebuilt local app and no-Gemini endpoints were smoke-tested, and both one-page PDF samples were visually reviewed. The human confirmed saving, reloading and downloading the report with the expected figures in Chrome and approved closing the local handoff. The agent did not independently repeat every interactive browser variant. Hosted verification and the demo recording remain pending for Milestone B.

**Out of scope:** new features.

---

> **Milestone B (hackathon-ready):** P0 and P1 work, T15 passes, the demo is deployed in demo mode. **Stop and report.** Production tasks start only after the human says so.

---

## Phase 6: Production (accounts, tenancy, privacy, operations)

**Human prerequisites for production (the agent cannot do these).** Use separate Supabase projects for testing and production and **choose the region deliberately**. Verify current options and Saudi PDPL implications with qualified advice because the region is hard to change later. Before production launch, obtain a custom SMTP provider with a verified sender domain. Set the keys in Vercel and `.env.local` yourself and keep them out of chat.

### [x] T16: Supabase schema, RLS and RPCs
**Scope**
- Supabase CLI config and `supabase/migrations` implementing `ARCHITECTURE.md` sections 8.4 and 8.5: tables, indexes, size checks, helper `has_role`, RPCs (`create_company`, `create_invitation`, `accept_invitation`, `change_member_role`, `remove_member`, `delete_company`, `consume_ai_quota`), RLS on **every** table, revoked `UPDATE`/`DELETE` on `snapshots` and `runs`.
- `supabase/tests`: automated RLS and RPC tests per `ARCHITECTURE.md` section 14, runnable against a local Supabase in CI.
- `.env.example` updated with the Supabase variable names (no values).

**Acceptance criteria**
- `supabase db reset` applies cleanly from zero.
- All tenancy tests pass: cross-company read/write denied, viewer cannot insert, editor cannot update or delete `snapshots`/`runs`, only owners manage members and delete, last owner protected, anonymous access denied, invitation expiry and reuse rejected, `delete_company` removes all rows.
- Every table has RLS enabled (a test lists tables and fails if any lacks it).
- No service-role key in any client file.

**Out of scope:** UI, adapter, auth screens.

**Hosted verification (2026-12-02):** The human selected the existing, empty FinTwin project in Sydney for testing (D-023). Both migrations applied from zero, all 158 pgTAP assertions passed, and a separate read confirmed RLS on all eight app tables and zero remaining test rows. App lint, type check, 166 Vitest tests and build passed. Local `supabase db reset` and the Docker-based test runner were not run on the chosen hosted path. The application still uses the demo adapter until T17 and was not deployed.

### [x] T17: SupabaseAdapter and mode switching
**Scope**
- `SupabaseAdapter` implementing `StorageAdapter` in `modules/storage`; adapter chosen by session state (signed in: Supabase; demo mode: IndexedDB).
- One shared **contract test suite** run against both adapters.
- `exportCompany` implemented and validated against the schemas.

**Acceptance criteria**
- The contract suite passes for both adapters.
- All reads are zod-validated; corrupt rows are rejected safely.
- Demo-mode data and signed-in data never mix.
- No page or view imports a Supabase client directly.

**Out of scope:** login screens.

**Verification (2026-12-02):** The shared contract passed for IndexedDB and Sydney Supabase with a real session for a temporary fictional owner. The migration and RLS checks passed, and all fixture records were removed. Tests confirm one mode cannot read or clear the other mode's records, unsafe reads are rejected, and exports include hidden previews only as data, not saved decisions. Lint, type check, and 201 local tests passed with two test workers. The hosted test is opt-in and passed separately. Next.js produced and served the production build using `npm run build -- --webpack` after Turbopack hit Windows resource error 1450. Local Arabic and English routes returned 200 with the configured CSP. The browser access host was unavailable for a fresh interactive walkthrough. Existing pages still use demo mode until T18 provides sign-in. No application deployment.

### [x] T18: Authentication and demo mode
**Scope**
- Register and sign in from `/login` with an email address and password via Supabase Auth and `@supabase/ssr`. Enable direct signup without email confirmation only in local testing and the existing FinTwin test project in Sydney (D-027). Production still requires confirmed email addresses. Provide a clear **"Try the demo"** path that needs no account.
- Session middleware; company routes require a session unless in demo mode; sign out.
- `profiles` row on first login; terms acceptance recorded; locale preference saved.
- Redirect URLs allow-listed; no open redirects.

**Acceptance criteria**
- An unauthenticated visitor cannot reach company data; demo mode still works with fictional data only.
- In the approved test environments, a new fictional account can register and enter the signed-in flow immediately without an email. After sign-out, it can sign in again with email and password. This does not satisfy the production email confirmation check in T24.
- Session survives refresh; sign out clears it; a second device can sign in.
- Both languages and both directions work on the login screens.

**Out of scope:** onboarding, members, Google or Microsoft Entra sign-in, SSO, and password recovery.

**Verification (2026-12-02):** Lint, typecheck, 272 local tests, and the Next.js production build passed (separate Webpack compile and generate steps on Windows). The rebuilt local app created a fresh fictional account through the Sydney test project, opened an HttpOnly session immediately, and preserved it on reload. A separate client authenticated using the same password, local sign-out cleared only its own session, duplicate signup did not promise an email, and demo remained separate. Supabase recorded no confirmation email request. The test account, profile, and sessions were removed and verified absent. Arabic RTL and English LTR were exercised through the served app. The cross-session check used isolated HTTP clients on the same machine, not two physical devices. No deployment or production email verification was performed.

**Consent feedback follow-up (2026-12-02):** The account page refreshes after storing explicit test-use consent and displays separate confirmation and workspace status messages. A live browser-style server-action request verified that an unchecked form was rejected, explicit consent returned the saved feedback immediately, and it remained after reload. Only the test-use timestamp was saved. The fictional account was removed. Lint, typecheck, 276 tests, and the local production build passed.

**Sign-out feedback follow-up (2026-12-02):** The localized account view refreshes after local logout and returns to sign-in with a confirmation for a signed-out session. Live enhanced and plain form requests verified cookie cleanup and that another session stays signed in. The disposable account was removed. Lint, typecheck, 280 tests, and the local production build passed.

### [x] T19: Company onboarding and local-data import
**Scope**
- `/onboarding`: create a company via `create_company`; first-snapshot guidance; empty states.
- Optional, user-triggered import of demo-mode (IndexedDB) data into the new company as **new** snapshots, validated and previewed.

**Acceptance criteria**
- A new user can go from sign-in to a first saved snapshot and run.
- Importing local data creates new rows and never edits existing ones.
- Skipping the import leaves local data untouched.

**Out of scope:** members, deletion.

**Verification (2026-12-02):** Lint, typecheck, 326 local tests, and the production build passed. The locally served production app, using disposable fictional accounts in the approved Sydney test project, accepted signup and explicit test consent, created the company through `create_company`, and opened Data in English and Arabic RTL. Skipping the import wrote no company data. The manual workflow saved a first snapshot and stored its browser-side baseline. Previewing two IndexedDB fixture snapshots wrote nothing. Confirming appended both in one Supabase insert, preserved their lineage and halala values, and left the previous snapshot, its stored run, and the demo source unchanged. The imported golden baseline also reloaded from storage with the expected figures. The disposable company and accounts were removed and verified absent. This verification exercised the served pages and React actions over HTTP, plus in-process IndexedDB and browser-side workflow code. Interactive desktop and mobile inspection was unavailable because the browser automation host could not connect. No schema, hosted settings, dependencies, or deployment changed.

### [x] T20: Protected Twin routes and quotas
**Scope**
- `/api/twin/*` verify the session server-side in signed-in mode; enforce the per-user daily quota with `consume_ai_quota`; keep the strict per-IP limit for demo mode.
- AI notice (what is sent to Gemini and why) shown and recorded before first Twin use; the manual path works without it.
- Confirm only item IDs and labels from company records are sent to the model. Disclose that the fictional authored command or transcript and clarification are sent as entered (D-029).

**Acceptance criteria**
- A request without a valid session is rejected in signed-in mode.
- Exceeding the quota returns a friendly message and the manual path still works.
- No company data appears in logs.

**Out of scope:** new Twin features.

**Verification (2026-12-02):** Lint, typecheck, 382 local tests, and the production build passed. Both routes rejected anonymous requests and signed-in requests without the AI notice. HTTP tests on the local production build and the approved Sydney test project verified explicit notice persistence across logins, the shared cap after 20 calls to the quota RPC, and an unchanged stored count after denial by either route. The signed-in manual preview stored the expected golden result before consent and after the cap. Demo calls kept their existing six-call rate limit. The keyless preview returned manual and deterministic-explanation fallbacks, and a live fictional Gemini parse returned the equipment item and two hiring locks. Mock SDK tests checked the exact outbound fields and the absence of stored values. Local preview logs contained none of the fixture or build secret markers. The disposable account, company and quota row were removed and verified absent. Interactive browser, microphone and visual checks were unavailable because the browser automation host could not connect. No schema, dependencies, hosted settings or deployment changed.

### [x] T21: Privacy and data rights
**Scope**
- `/legal` pages (privacy policy, terms) as **clearly marked DRAFT placeholders that require legal review**. Do not present them as final or claim compliance.
- Settings: export company data (JSON), delete company (owner), delete account (`/api/account/delete`, the only user of the service-role key; blocks a sole owner of a company that still has other members).
- Visible retention statement placeholder and backup note for legal to complete.

**Acceptance criteria**
- Export downloads valid JSON that passes the schemas.
- After deleting a company or account, tests confirm no rows remain in any table.
- Service-role key is read only in `app/api/account/delete`.

**Out of scope:** writing final legal text.

**Verification (2026-12-03):** Lint, typecheck, 424 local tests and the production build passed. The T21 migration was applied only to the approved Sydney test project. All 205 hosted pgTAP assertions passed, including owner transfers, refusal without side effects, shared-record preservation, removal of creator references and invitation revocation. HTTP tests on the local build exported schema-valid JSON, refused a wrong company-name confirmation, then deleted the company and its test account. A separate HTTP test deleted a disposable account with a populated sole-member company and confirmed its old credentials no longer authenticated. Direct readback confirmed both fixtures were absent from the checked Auth and application tables. The service-role environment variable is read only in the account-delete route, and the client bundles and preview logs contained no secret markers. The four localized draft pages rendered over HTTP. Interactive browser inspection and clicking the download button were not verified because the browser host could not connect. The download bytes and filename were covered by a unit test. No dependencies were added and the app was not deployed.

### [x] T22: Members and roles
**Scope**
- Settings: list members; create invitation links (shared manually, no emails); accept-invitation page; change role; remove member; last-owner protection.
- UI disables write actions for viewers (RLS remains the real enforcement).

**Acceptance criteria**
- An invited user joins with the chosen role; an expired or reused link fails.
- A viewer cannot save; an editor cannot manage members; only owners can.
- The last owner cannot be removed or demoted.

**Out of scope:** emailing invitations, SSO.

**Verification (2026-12-03):** Lint, typecheck, 472 local tests and the production build passed. All 205 transactional pgTAP assertions passed on the approved Sydney test database, including hash storage, expiry, reuse, role authorization and last-owner protections. The local production app was exercised over HTTP with three disposable accounts. The owner issued editor and viewer links, both invitees joined with the intended roles, reuse failed, and an existing member switched between their two companies. Viewers could not append a snapshot or start a write-based preview. Editors could not manage members. The app refused last-owner demotion and removal, then let the owner promote a joined member who could remove a viewer. Both public invite locales loaded and all disposable records were verified removed. No invitation emails were sent and no dependencies, migration or app deployment were added. Interactive browser and clipboard testing were unavailable because the browser automation host could not connect.

### [x] T23: Operations and observability
**Scope**
- Error monitoring (`@sentry/nextjs`) with data scrubbing; structured logs with route, status and duration only.
- `/api/health` and an uptime check on the main page and the Twin routes.
- CI applies migrations and runs RLS tests; preview deployments use the preview Supabase project.
- `docs/OPERATIONS.md`: environments, key rotation, custom SMTP, backup and restore steps, incident response contacts and steps, rollback plan.
- Perform one backup restore test and record the result.

**Acceptance criteria**
- A test error reaches monitoring without any company data.
- CI fails if a migration or RLS test fails.
- The restore test is documented.

**Out of scope:** new features.

**Verification (2026-12-03):** Lint, typecheck, 490 Vitest tests, five Node probe tests, dependency audit, and the production build passed. One pre-existing opt-in Vitest test was skipped. The production app passed all four anonymous liveness checks, served Arabic RTL and English LTR markup, and logged only route, status, and duration. A synthetic Next.js request error reached a local Sentry HTTP receiver without private fields. The database CI steps propagated mock migration and RLS failure exit codes. The approved isolated PostgreSQL drill restored five migrations and matched data in nine relations, with RLS and append-only checks preserved. See [the runbook](docs/OPERATIONS.md) for results and limits. GitHub-hosted CI, interactive browser regression, hosted Sentry and managed backups/PITR were not verified. Nothing was deployed.

### [ ] T24: Production hardening and launch checklist
**Scope**
- Complete the full `SECURITY.md` checklist and the `PRD.md` release checklist for signed-in mode.
- Manual cross-tenant attack attempts (direct API calls with another company's ids); dependency audit; CSP updated for Supabase domains; rate limits verified.
- Run the product test (`ARCHITECTURE.md` section 17) on two devices and with two companies; both languages; mobile width; basic accessibility.
- Record legal review status, region choice, retention rule and backup plan in `DECISIONS.md`.

**Acceptance criteria**
- Checklist fully ticked or each gap documented and accepted by the human.
- Product test passes.
- **Human launch sign-off recorded.** Real company data is not accepted before this sign-off.

**Verification (2026-12-03, launch pending):** Signed-in Lab save/rerun and Saved Decisions now use the scoped adapter. Viewers may read and export the saved PDF without permission to create a run. Lint, typecheck, 501 Vitest tests, five Node probe tests, `npm audit` and the production build passed. One pre-existing opt-in Vitest test was skipped. Two independent HTTP sessions exercised the local signed-in Excel-to-decision flow with the approved Sydney fixtures, including the original Arabic and English reports, changed-receipt rerun, export and deletion. The one-page Arabic PDF was rendered and inspected; the initial comparison remained SAR 58,000 versus SAR 108,000 and recommended month 3. A separate two-company test denied 10 cross-company reads, six cross-company inserts and two cross-company updates. No schema, dependency or provider settings changed and nothing was deployed. The human chose to leave legal review and the physical second device pending. Interactive browser/mobile, production email and separate environments, backup/PITR, hosted CI/monitoring and launch sign-off remain open. See the [prelaunch record](docs/OPERATIONS.md#8-t24-prelaunch-verification).

> **Milestone C (production launch).**

---

## Later (not tasks)
Billing and subscriptions, SSO, daily engine with weekly action plan, invoice extraction, forecast-vs-actual, accounting or bank connections, Excel export, financing comparison. Do not start these.

## Ideas
Agent: put ideas in `DECISIONS.md` under "Ideas". Do not implement them.
