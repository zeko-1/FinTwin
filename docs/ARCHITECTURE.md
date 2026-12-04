# FinTwin: Architecture Specification

**Audience:** Codex (AI coding agent) and the FinTwin team.
**Relationship to other files:** `PRD.md` defines product behaviour and wins on any product question. This file defines structure and wins on any structural question. `SECURITY.md` defines security rules. `TASKS.md` defines the work order. If something is unspecified, choose the simplest option that keeps section 2 intact, or stop and ask.

---

## 1. What we are building

FinTwin is an Arabic-first (Arabic and English) cash decision simulator for Saudi startups and SMEs. The user enters current cash, a reserve and dated receipts and payments, tests a decision (for example "delay the equipment purchase, keep hiring"), and sees whether month-end cash stays at or above the reserve. The result ends with a next step and a one-page Arabic PDF.

It is a **planning tool only**. It never moves or holds money, sends collection messages or makes borrowing decisions.

**Product target:** a deployed product that real companies sign in to from any device. Each company sees only its own data. The calculation, Twin and PDF behaviour are the same in demo mode and in the signed-in product.

**Hackathon milestone (inside that product):** four screens, one fictional company, six calendar months, month-end balances, manual input first, then Excel preview, Arabic text and one voice interaction, 3D tanks and timeline, local saving, Arabic PDF.

**Golden command:** `أجّل المعدات، بس لا تغيّر التوظيف`. The Twin identifies the equipment purchase and the hires to lock, proposes searching months 2 to 6, waits for confirmation, and Decision Guard recommends month 3. Lowest month-end balance rises from SAR 58,000 to SAR 108,000.

---

## 2. Non-negotiable rules

1. **AI understands. The engine calculates.** The LLM never produces, estimates or edits a financial number. It converts Arabic text/voice into a structured proposal and explains results using engine facts.
2. **One engine, one result object.** Dashboard, 3D scene, 2D chart, Twin explanation and PDF all render the same stored `RunResult`. No view recomputes balances.
3. **The engine is pure TypeScript.** No React, network, Gemini, storage, `Date.now()` or randomness. It runs in the browser.
4. **Snapshots are immutable.** A change to company data creates a **new snapshot**.
5. **Runs are append-only.** Rerunning a scenario creates a new run. Old runs and PDFs stay reproducible.
6. **Scenarios never mutate records.** A scenario applies overrides to an in-memory copy of a snapshot.
7. **Money is integer halalas** (1 SAR = 100 halalas). No floats for money. Format to SAR only for display.
8. **Confirm before running.** If the Twin lacks a required item, amount or date range, it asks. Nothing runs on unconfirmed assumptions.
9. **No fabricated fixes.** If no permitted month passes the reserve test, return **Hold** and the remaining gap. Locked obligations are never overridden.
10. **Manual fallback always works.** The full decision flow works without Gemini, a microphone or WebGL.
11. **Wording:** say "below the reserve", not "out of cash". Label every result as a month-end projection.
12. **Two storage modes, one interface.** *Demo mode* (no login, fictional data) stores in the browser's IndexedDB. *Signed-in mode* stores in Supabase under Row-Level Security. Both sit behind `StorageAdapter`. The engine and the PDF always run in the browser from a stored `RunResult`; no server route computes or renders company figures.
13. **Tenant isolation is enforced by the database.** Every company-owned row carries `company_id` and is protected by RLS. UI checks are convenience only, never security.
14. **Stored data is language-neutral.** A `RunResult` stores numbers, ids, enums, message keys and params, never rendered sentences. Text is produced at render time from message files in the active language. Switching language re-renders saved runs and PDFs with identical figures. User-entered labels (item names) are shown as typed and are not translated.

---

## 3. Tech stack (decided, do not substitute)

| Concern | Choice |
|---|---|
| Framework | **Next.js (App Router) + TypeScript (strict)**, one repo, one deployment |
| Styling | Tailwind CSS with **logical properties** (`ms-*`, `me-*`, `ps-*`, `pe-*`, `text-start`) |
| i18n | `next-intl` with **Arabic (default, `dir="rtl"`) and English (`dir="ltr"`)**. Locale lives in the URL (`/ar/...`, `/en/...`) and a language switcher sits in the header. All UI text lives in `messages/ar.json` and `messages/en.json`. Numbers use **Latin digits (0-9) in both languages** so screen, Twin and PDF always match |
| Validation | **zod**, single source of types |
| Client state | Zustand |
| Tests | **Vitest** |
| 2D charts | Recharts |
| 3D | React Three Fiber + drei. Fixed camera, animated tank levels, no fluid physics |
| Excel | SheetJS (`xlsx`), client-side, with preview |
| LLM | **Gemini, server-side only**, function calling |
| Speech | Web Speech API (`ar-SA`) on the chosen demo browser (Chrome desktop). Typed input always available |
| PDF | `jspdf` **in the browser** (D-004), embedded Arabic and Latin fonts, language follows the active locale. Fallback: print-optimized HTML view (`window.print()`) fed by the same stored run |
| Auth | **Supabase Auth** for email and password signup and sign-in. Production requires email confirmation at signup. Local testing and the existing FinTwin test project in Sydney use direct signup (D-027). FinTwin does not store or log passwords. Roles: owner, editor, viewer |
| Database | **Supabase Postgres** with RLS (section 8). `@supabase/supabase-js` and `@supabase/ssr` |
| Storage | `StorageAdapter` with two implementations: **IndexedDB** (demo mode) and **Supabase** (signed-in mode) |
| Hosting | Vercel (app) and Supabase (data and auth). Separate preview and production Supabase projects |
| Monitoring | Error monitoring and structured, data-free logs (task T23) |

---

## 4. System overview

```
 Arabic voice/text      Excel (.xlsx)      Manual form
        │                    │                  │
        ▼                    ▼                  ▼
  /api/twin/parse      modules/inputs (client: parse, zod, preview)
  (Gemini proposal)          │
        │                    ▼
        ▼               Snapshot (immutable)
  User confirms              │
  assumptions ───────────────┤
                             ▼
              modules/cash-engine  (runs in browser)
              simulate + Decision Guard + next step
                             │
                             ▼
                  RunResult  (single source of truth)
                             │
     StorageAdapter: IndexedDB (demo) or Supabase (signed in)
      ┌──────────┬───────────┼───────────────┬───────────────┐
      ▼          ▼           ▼               ▼               ▼
  Dashboard   Cash Lab    Twin explains   Next-step card   PDF (browser)
              (2D + 3D)   (/api/twin/     (same component   from stored run
                           explain)        on screen & PDF)
```

Server routes: `/api/twin/parse` and `/api/twin/explain` (Gemini) and `/api/account/delete` (account deletion, the only place the service-role key is used). Signed-in storage calls use same-origin Server Actions with the user's HttpOnly session and Supabase RLS (D-028). The actions validate inputs and relay storage operations. The browser alone calculates projections and generates PDFs.

---

## 5. Repository layout

```
/
├─ app/
│  ├─ [locale]/
│  │  ├─ login/           # sign in, demo-mode entry
│  │  ├─ onboarding/      # create company, import local data
│  │  ├─ settings/        # company, members and roles, invite acceptance, privacy, export, delete
│  │  ├─ legal/           # privacy policy, terms (DRAFT until legal review)
│  │  ├─ data/            # Screen 1 · البيانات
│  │  ├─ dashboard/       # Screen 2 · نظرة عامة
│  │  ├─ lab/             # Screen 3 · مختبر السيولة
│  │  └─ decisions/       # Screen 4 · القرارات المحفوظة (+ print view for PDF fallback)
│  └─ api/
│     ├─ twin/
│     │  ├─ parse/route.ts      # text -> proposal (Gemini function calling)
│     │  └─ explain/route.ts    # explanationFacts -> text in the active language
│     └─ account/
│        └─ delete/route.ts     # delete the signed-in user's account (service role, server only)
│
├─ modules/
│  ├─ cash-engine/        # PURE TS
│  │  ├─ months.ts        # month indexing and window rules
│  │  ├─ simulate.ts      # simulate(snapshot, overrides) -> PlanResult
│  │  ├─ guard.ts         # Decision Guard (one movable item, earliest passing month)
│  │  ├─ nextStep.ts      # proceed | defer | adjust | hold
│  │  ├─ runScenario.ts   # assembles a full RunResult
│  │  ├─ money.ts
│  │  ├─ version.ts       # ENGINE_VERSION
│  │  └─ __tests__/
│  ├─ schemas/            # zod: Transaction, Snapshot, Scenario, RunResult ...
│  ├─ inputs/             # Excel parsing, preview, validation
│  ├─ twin/               # prompts, tool definitions, clarification logic, templates
│  ├─ cash-lab/           # R3F tanks, timeline, 2D fallback (props = RunResult only)
│  ├─ reports/            # NextStepCard, PDF document, print view
│  ├─ auth/               # session helpers, route protection, role checks (UI convenience only)
│  └─ storage/            # StorageAdapter + IndexedDB impl + Supabase impl
│
├─ supabase/
│  ├─ migrations/         # SQL: tables, RLS policies, functions
│  └─ tests/              # RLS isolation tests (SQL or script)
├─ fixtures/              # fictional distributor + golden expectations
├─ public/fonts/          # Arabic and Latin font files (UI and PDF)
├─ messages/ar.json       # UI strings (Arabic)
├─ messages/en.json       # UI strings (English)
├─ README.md
└─ docs/
   ├─ AGENTS.md
   ├─ ARCHITECTURE.md
   ├─ DECISIONS.md
   ├─ OPERATIONS.md
   ├─ PRD.md
   ├─ PRD_ADDITIONS.md
   ├─ SECURITY.md
   ├─ TASKS.md
   └─ design/            # approved design references and UI interaction spec
```

**Dependency direction (ESLint `no-restricted-imports`):**
- `cash-engine` imports only `schemas`.
- `schemas` imports nothing from the app.
- `cash-lab`, `reports`, `twin` and `inputs` **never import `cash-engine`** and do no money arithmetic. They receive plain data or a `RunResult` as props.
- Only page-level containers in `app/[locale]/**` call `runScenario()` and pass the resulting `RunResult` down.
- `storage` imports `schemas` only. Supabase client creation lives only in `modules/storage` and `modules/auth`.
- The service-role key is read only inside `app/api/account/delete`.

---

## 6. Domain model (zod schemas)

All money is **integer halalas**. Dates are ISO `YYYY-MM-DD`.

```ts
Transaction {
  id, direction: "receipt" | "payment", category, label,
  amount,                         // positive integer halalas
  dueDate, expectedDate,          // expectedDate defaults to dueDate
  recurrence: "none" | "monthly",
  flexibility: "fixed" | "flexible",   // fixed = protected commitment
  status: "confirmed" | "assumed",
  source: "demo" | "excel" | "manual" | "twin",
  updatedAt
}

Snapshot {                         // IMMUTABLE
  id, companyId, asOfDate, openingCash, reserve,
  horizonMonths: 6, transactions: Transaction[],
  parentSnapshotId?, createdAt
}

ScenarioOverrides {                // applied to a COPY of a snapshot
  moveReceipts?: { transactionId, newExpectedDate }[]
  recurringCosts?: { id, label, amount, startMonth }[]          // e.g. two hires, locked
  oneTimeCosts?:   { id, label, amount, month }[]               // e.g. equipment
  movableItemId?: string        // at most ONE one-time cost may be searched/moved (MVP)
  searchRange?: { fromMonth, toMonth }   // permitted months for the movable item
  lockedTransactionIds: string[]
}

Scenario { id, companyId, snapshotId, name, overrides, createdAt, savedAt? } // optional demo metadata (D-018)

PlanResult {
  months: { month, opening, receipts, payments, closing }[]     // 6 entries
  firstBreachMonth: number | null     // first month with closing < reserve
  minBalance, minBalanceMonth, endingCash,
  drivers: { transactionId, label, month, amount, direction }[], // movements behind the first breach
  breaches?: { month, drivers: PlanResult["drivers"] }[], // all below-reserve months; absent in older runs (D-017)
  windowFlags: { transactionId, expectedDate, reason: "onOrBeforeAsOf" | "rolledForward" | "outsideWindow",
                 firstProjectedMonth: number | null }[] // null means there are no occurrences in the projection
}

OptionResult { movableMonth: number; plan: PlanResult; feasible: boolean;
               failure?: { key: string; params: Record<string, number | string> } }   // message key, not text

NextStep {
  action: "proceed" | "defer" | "adjust" | "hold",
  // Text is NOT stored. Each field is a message key; params carry the numbers and ids.
  headlineKey, reasonKey, tradeOffKey,
  nextActionKey,            // immediate next action
  assumptionToVerifyKey,    // e.g. confirm the SAR 90,000 collection date
  rerunConditionKey,        // what would change the result
  params: Record<string, number | string>,
  sensitivity?: { month, closing, breaches: boolean },
  remainingGap?: number     // only for hold
}

Company { id, name, createdBy, createdAt }
Membership { companyId, userId, role: "owner" | "editor" | "viewer" }
Profile { userId, locale, termsAcceptedAt?, aiNoticeAcceptedAt? }

RunResult {                         // STORED, append-only
  id, companyId, scenarioId, snapshotId, engineVersion, ranAt,
  assumptions: { key, params, confirmedByUser }[],   // message keys, not text
  baseline: PlanResult      // dashboard plan, no growth scenario items
  tested: PlanResult        // scenario as stated (original purchase month)
  options: OptionResult[]   // each permitted month for the movable item
  recommended: { movableMonth, plan } | null
  nextStep: NextStep
  explanationFacts: Record<string, number | string>   // only facts the Twin may quote
}
```

The before/after hero comparison is **tested vs recommended** (both growth plans), not the baseline.

`adjust` exists in the type for later use. The MVP engine produces `proceed`, `defer` and `hold`.

---

## 7. Cash engine specification

### 7.1 Months and windows
- The model covers **six calendar months**.
- **Month 1 = the calendar month after the month that contains `asOfDate`.**
- A transaction is placed by the month of its `expectedDate`:
  - On or before `asOfDate`: exclude and flag that occurrence (already in opening cash). An ongoing monthly schedule still contributes future occurrences from Month 1.
  - After `asOfDate` but within the as-of month: **rolled forward into Month 1** and flagged "rolled forward".
  - After Month 6: excluded and flagged "outside window".
- **Monthly recurrence:** the item occurs once in every month from `max(1, month of expectedDate)` through Month 6. A rolled-forward first occurrence counts once in Month 1. Day-of-month is irrelevant in the monthly model after window placement.
- Excluded and rolled-forward items are listed in the import preview and on the dashboard.

### 7.2 Calculation
- `closing = opening + receipts - payments`; each closing is the next opening; Month 1 opening = `openingCash`.
- A month **breaches** only if `closing < reserve`. `closing == reserve` **passes**.
- Negative balances are valid and stay visible in text and charts.
- Moving a receipt **moves the existing transaction**; it never adds a second one (invoice conservation).
- Recurring costs apply from `startMonth` every month; one-time costs apply once in their month.
- `simulate()` deep-copies the snapshot and never mutates inputs.
- The reported minimum is the **lowest month-end balance across the six months**.
- No intra-month or day-level logic.

### 7.3 Decision Guard (MVP: simple on purpose)
1. Inputs: the scenario, one `movableItemId` (the equipment purchase), a `searchRange`, and locked items (hires, payroll, anything in `lockedTransactionIds`).
2. For every month in `searchRange`, run `simulate()` with the movable item in that month, locked items unchanged. Record firstBreach, minBalance, feasible.
3. **Recommend the earliest passing month.** No ranking engine and no user-priority options in the MVP.
4. Explain why each earlier month failed (breach month, shortfall, driver transactions).
5. If none passes: `recommended = null`, `action = hold`, `remainingGap = reserve - best minBalance across the tested months`. Never invent a workaround.
6. Hiring and total six-month spending stay unchanged across options.

### 7.4 Next step
- With a permitted range, use only the earliest passing permitted month for the next step. Return `defer` when that month is later than the tested purchase month, and `proceed` when it is the same month or earlier. If none passes, return `hold` even if the tested plan passes outside the range. Without a search, return `proceed` if the tested plan passes and `hold` with the tested gap otherwise.
- Compute one **sensitivity**: if a delayed receipt in the scenario slips one more calendar month, report the recommended month's closing balance and whether it breaches (golden: month 3 closes at SAR 57,000, which breaches). If several delayed receipts qualify, prefer the largest unlocked receipt due to be collected in the recommended month whose slip moves it past that month.
- Always include `assumptionToVerify` and `rerunCondition`.
- Message parameters ending in `Halalas` are stored as integers. Format them as SAR at display time before interpolation.

### 7.5 Versioning
`ENGINE_VERSION` (semver) is stored on every `RunResult`. Bump on any behaviour change.

---

## 8. Storage, accounts and tenancy

### 8.1 Interface (the only thing views and pages touch)
```ts
interface StorageAdapter {
  saveSnapshot(s: Snapshot): Promise<void>
  getSnapshot(id: string): Promise<Snapshot | null>
  listSnapshots(companyId: string): Promise<Snapshot[]>
  saveScenario(s: Scenario): Promise<void>        // insert, or update by an editor
  getScenario(id: string): Promise<Scenario | null>
  listScenarios(companyId: string): Promise<Scenario[]>
  saveRun(r: RunResult): Promise<void>            // insert only
  getRun(id: string): Promise<RunResult | null>
  listRuns(scenarioId: string): Promise<RunResult[]>
  exportCompany(companyId: string): Promise<ExportBundle>   // JSON of everything the company owns
  clearAll(): Promise<void>                       // demo mode only: "clear my data"
}
```
Every object read from either implementation is zod-validated.

In demo mode, a snapshot's dashboard projection is saved as an append-only run under its internal, no-overrides baseline scenario. The dashboard reuses the run for that snapshot and engine version. Internal scenarios are excluded from `listScenarios` (the saved decision list) but included in the corresponding storage export. See D-015.

A confirmed Cash Lab preview in demo mode appends a private scenario and its run. It uses the same storage adapter and is included in the local export, but not in the saved-decision list until the user explicitly saves it. Saving sets the scenario's optional `savedAt` without changing any run. See D-016 and D-018.

The signed-in Cash Lab uses the same preview and save lifecycle with company-scoped Server Actions. It marks previews using `scenario_kind` and includes them in Saved Decisions only once `saved_at` is set. Any member may read saved reports for the selected company. Only owners and editors may save or rerun. The browser computes a rerun using the reviewed latest snapshot and appends a new run under the same scenario. The PDF and printable view load the original snapshot named by the selected run, never the current snapshot or another company's data.

Signed-in writes can encode large runs in a versioned format that shares repeated movement and date-flag details across plans. The server validates the decoded `RunResult` after checking company scope, and Supabase reads accept both encodings. This preserves existing stored results and the exported JSON format without changing the request or database size limits.

### 8.2 Modes
- **Demo mode** (no login): IndexedDB, fictional demo company only, data stays in the browser, no sync. A visible "Try the demo" path from the login page. Reviewers must never be forced to sign up.
- The demo adapter lists the latest records first. Invalid stored records return `null` on single reads and are omitted from lists without being changed. A demo export contains the company ID, snapshots, scenarios, and runs. A corrupt record indexed under the requested company rejects the export instead of returning an incomplete bundle.
- **Signed-in mode**: Supabase. The adapter is chosen by session state, not by an env flag. Same-origin Server Actions recheck the session and company membership before using the signed-in adapter. Switching modes never mixes data. The onboarding import is an exception initiated by the user: after reviewing snapshots from IndexedDB, the user may append new copies via one validated Supabase insert. The source snapshots, scenarios, and runs remain local. The import copies snapshots only and does not loosen the request or database size limits.

### 8.3 Behaviour rules
- A changed payment date creates a **new snapshot** (`parentSnapshotId`), the saved scenario is rerun against it, and a **new run** is stored. Old runs and PDFs render and export from their stored data **without recomputation**.
- Every run stores `companyId`, `snapshotId` and `engineVersion`.
- Snapshots and runs are **insert-only**. Scenarios may be edited by editors and owners but never deleted. Company deletion removes everything (section 8.6).

### 8.4 Postgres schema (`supabase/migrations`)
Money columns are `bigint` halalas. All JSONB payloads are validated by zod before insert and size-limited in the database.

```sql
create type member_role as enum ('owner','editor','viewer');

create table profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  locale text not null default 'ar' check (locale in ('ar','en')),
  terms_accepted_at timestamptz,
  ai_notice_accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create table companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table memberships (
  company_id uuid not null references companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role member_role not null,
  created_at timestamptz not null default now(),
  primary key (company_id, user_id)
);

create table invitations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  role member_role not null check (role <> 'owner'),
  token_hash text not null unique,            -- store a hash, never the token
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table snapshots (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  parent_snapshot_id uuid references snapshots(id),
  as_of_date date not null,
  opening_cash bigint not null,
  reserve bigint not null check (reserve >= 0),
  data jsonb not null check (pg_column_size(data) < 524288),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table scenarios (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  snapshot_id uuid not null references snapshots(id),
  name text not null check (char_length(name) between 1 and 160),
  overrides jsonb not null check (pg_column_size(overrides) < 65536),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table runs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  scenario_id uuid not null references scenarios(id),
  snapshot_id uuid not null references snapshots(id),
  engine_version text not null,
  result jsonb not null check (pg_column_size(result) < 524288),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default current_date,
  count int not null default 0,
  primary key (user_id, day)
);

create index on snapshots (company_id, created_at desc);
create index on scenarios (company_id);
create index on runs (company_id, created_at desc);
create index on runs (scenario_id);
```
(`scenarios` and `runs` reference `snapshots` and `scenarios` without cascade; they are removed by the company cascade or by `delete_company`.)

### 8.5 Row-Level Security (mandatory on every table)
- A `SECURITY DEFINER` helper `has_role(company_id, min_role)` returns true if the caller (`auth.uid()`) is a member at or above `min_role` (owner > editor > viewer). Set `search_path` explicitly.
- `snapshots`, `scenarios`, `runs`: **select** requires viewer or above; **insert** requires editor or above and `created_by = auth.uid()`; **no update or delete policy** on `snapshots` and `runs`, and `UPDATE`/`DELETE` are revoked for `anon` and `authenticated`. `scenarios` allow update by editors and owners, no delete.
- `companies`: select for members; update (rename) for owners; **no direct insert or delete**. Creation and deletion go through the RPCs below.
- `memberships`: a user can select their own rows; owners can select their company's rows. Changes go through RPCs, never direct writes. A company must always keep at least one owner.
- `invitations`: owners only. Acceptance goes through an RPC.
- `profiles`: a user reads and updates only their own row.
- `ai_usage`: no direct access; only the quota RPC.
- Anonymous (not signed-in) requests can read and write nothing.

**RPCs (`SECURITY DEFINER`, explicit `search_path`)**
- `create_company(name)`: inserts the company and the caller's owner membership atomically.
- `create_invitation(company_id, role)`: owner only, for the editor or viewer role; returns a one-time token (stored as hash); expires in 7 days. Owner promotion is an explicit role change on an existing member (D-031).
- `accept_invitation(token)`: validates the hash and expiry, creates the membership, marks the invitation used.
- `change_member_role` and `remove_member`: owner only; cannot remove or demote the last owner.
- `delete_company(company_id)`: owner only; deletes the company and all its rows.
- `consume_ai_quota(daily_limit)`: atomically increments the caller's daily count and returns whether the call is allowed.

Invitations are **links the owner shares manually**. The token is a URL fragment, never a server-rendered path or query value. The recipient signs in and then explicitly redeems it through a same-origin Server Action, which runs under their verified session. The app sends no email invitations and never uses the service-role key in this flow. A workspace preference is revalidated against the current user's memberships before each page uses it.

### 8.6 Data rights, retention and deletion
- **Export:** any member can download their company's data as JSON (`exportCompany`).
- **Delete company:** owner only, via `delete_company`. Removes all rows for that company.
- **Delete account:** `/api/account/delete` requires explicit confirmation, a verified session and the configured same origin. It makes a hard delete through Auth with the server credential, with an atomic database guard and cascade (D-030). If the user is the sole owner of a company with other members, the entire deletion is refused until ownership is transferred. Sole-member owned companies are deleted. Shared companies with another owner stay and their financial records do not change, except the departing user's creator ID is cleared by foreign keys. The user's memberships, profile, quota rows and authored invitations are removed.
- **Retention:** stored data is kept until the owner deletes it. Database backups follow the provider's backup retention; document this in the privacy policy. Define and publish the retention rule before launch.
- **Region and legal:** choose the Supabase project region deliberately **before creating the project** (it is hard to change later). Verify current region options, Saudi PDPL obligations, and cross-border transfer rules with qualified legal advice. This document makes no compliance claim.

### 8.7 Environments and keys
| Key | Where | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | client and server | project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | client and server | safe in the browser **only because RLS is on every table** |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only**, used only in `/api/account/delete` | bypasses RLS; never in client code or `NEXT_PUBLIC_*` |
| `GEMINI_API_KEY` | server only | Twin routes |
Use separate Supabase projects for preview and production. Never point preview deployments at production data.

## 9. Twin (`modules/twin`, `app/api/twin/*`)

**Parse (`POST /api/twin/parse`)**
1. During fictional-data testing, the client sends Arabic or English text (typed or transcribed), an optional clarification and the locale. Only item IDs and labels from company records are sent to Gemini for reference resolution. The notice discloses that the authored text is sent as entered (D-029).
2. Server calls Gemini with function calling: `propose_scenario(...)` and `ask_clarification(...)`.
3. Output is validated with zod; invalid output is rejected.
4. The golden command yields: equipment = movable item, hires = locked, search range months 2 to 6, shown as an assumptions card. For "find the earliest date" the Twin **confirms the allowed range** instead of requiring a target date. Ambiguous item, amount or range triggers one clarification.
5. After the user confirms, the client builds `ScenarioOverrides` and runs the engine locally.

**Explain (`POST /api/twin/explain`)**
- Input is `explanationFacts`, approved assumptions and the active locale. Output is first-person text in that language (Arabic or English).
- Server verifies every number in the output appears in `explanationFacts`; otherwise it returns the **deterministic template** text. The template (one per language, from the message files) is also used when Gemini is unavailable.
- Explanation text carries validated fact references, not rendered figures. Gemini can choose a grounded supporting detail without receiving raw balances, and the browser formats the referenced amounts from the selected stored run. Opening the explanation first shows the same local template, so the result remains readable offline.

**Voice:** Web Speech API; language follows the active locale (`ar-SA` for Arabic, `en-US` for English). **Arabic is the required, tested voice path** and the golden demo; English voice is best effort. Same flow as typed text; typed fallback always present.

**Access:** in signed-in mode both routes require a verified session and share 20 Gemini attempts per user per UTC day through `consume_ai_quota` (D-029). Demo mode requires explicit demo entry and keeps its per-IP limit and fictional data only. The signed-in user's first AI-notice acceptance is stored in `profiles.ai_notice_accepted_at`. The manual path and deterministic explanation work without accepting it or using quota.

**Not allowed:** inventing amounts, forecasting a customer's real payment date, deciding for the business.

---

## 10. Input pipeline

- Sources: fictional demo, `.xlsx` template, manual form, Twin proposals. All pass the same zod validation and all create a new snapshot only after user confirmation.
- Excel columns: amount, direction, category, due date, expected date, recurrence, movable (fixed/flexible).
- Preview flags: invalid values, missing required fields, possible duplicates, rolled-forward items, excluded items. The user can cancel; nothing is imported until confirmed.
- Each transaction carries `status`, `source`, `updatedAt`, shown on the dashboard.

---

## 11. Views

| Screen | Purpose | Reads |
|---|---|---|
| Data | demo, manual entry, Excel import and preview | creates Snapshot |
| Dashboard | last recorded balance and date, projected month-end line vs reserve, first breach or "none", contributing movements, confirmed vs assumed. **Unaffected by lab scenarios** | `RunResult.baseline` |
| Cash Lab | Twin or manual controls, assumption confirmation, tested vs alternatives, timeline, 3D and 2D | `RunResult` |
| Decisions | saved scenarios and runs, rerun, PDF download | stored runs |
| Login / Onboarding | sign in, "Try the demo", create company, import local demo data | session, profile |
| Settings | company name, members and roles, invitation links, AI notice, export, delete company or account, language | company, memberships |

**Comparison rules (2D and 3D):** both series/tanks always show the same selected month; shared reserve line; exact SAR labels as HTML text; the summary labels the minimum as the lowest **month-end** balance across six months; each breach links to its source transactions.

**3D:** equal-scale glass tanks, fixed camera, subtle flow cues, animated levels, props = `RunResult` only. Negative balances appear in text even when the tank is empty. 2D chart and table are the fallback when WebGL is unavailable and on mobile.

**Next-step card:** one component used on screen and in the PDF.

---

## 12. PDF export (browser only)

- Generated in the browser from a **stored `RunResult`** via `jspdf` (dynamic import, D-004), with embedded Arabic and Latin fonts. **No recalculation. No server route.**
- Contents: decision compared, reserve and key results, cash chart, next-step card, snapshot and run dates, projection label.
- The PDF is produced in the active language. Arabic is RTL and must have correct shaping; English is LTR with the same template. Verify Arabic shaping and RTL early using the golden run, then check the English version.
- Numbers use Latin digits in both languages.
- Fallback if direct rendering fails: a print-optimized HTML view of the same stored run, saved via the browser's print-to-PDF. Log the choice in `DECISIONS.md`.
- **Parity test:** min balance, first breach, ending cash and recommended action in the PDF equal the screen for the same run.

---

## 13. Non-functional requirements

- **Browser:** Chrome desktop is the target for the voice demo. The manual flow must work on current Chrome, Safari and Edge.
- **Responsive:** usable at mobile width. 3D is replaced by 2D on mobile.
- **Accessibility (minimum):** sufficient text contrast, keyboard-operable controls, labelled form fields, charts also available as tables.
- **Performance:** a simulation run completes in well under 100 ms; screens usable within a few seconds on a normal connection.
- **Language switching:** switching between Arabic and English flips direction (RTL/LTR) without losing state or data, and re-renders saved runs in the new language with identical figures. Only logical CSS properties are used.
- **Multi-device:** a signed-in user sees the same company data on any device after login. Role limits are enforced by RLS (a viewer cannot insert).
- **Resilience:** Gemini failure, missing microphone, or no WebGL must never block the golden outcome.

---

## 14. Testing

**Golden fixture (fictional Saudi distributor)**
Opening cash SAR 200,000; reserve SAR 100,000; operating payments SAR 85,000 per month; scheduled receipts SAR 100,000 per month. Month 1's receipts include a SAR 90,000 invoice that is **expected in month 3 instead**, so after the move Month 1 receives SAR 10,000, Month 2 receives SAR 100,000, and Month 3 receives SAR 190,000. Growth scenarios add two hires at SAR 8,000 each per month from Month 1 and one SAR 50,000 equipment purchase.

| Scenario | First breach | Month 1 close | Lowest month-end | Month 6 close |
|---|---|---:|---:|---:|
| Dashboard baseline, no growth | none | 125,000 | 125,000 | 290,000 |
| Buy in month 1 (tested) | month 1 | 59,000 | 58,000 | 144,000 |
| Buy in month 2 | month 2 | 109,000 | 58,000 | 144,000 |
| Buy in month 3 (recommended) | none | 109,000 | 108,000 | 144,000 |

Invoice slips to month 4 with the month 3 purchase: month 3 closes at SAR 57,000.

**Required tests:** golden table; one-halala reserve boundary (equal passes, one halala below fails); recurring hires from start month; one-time purchase once; delayed receipt without duplication; no-feasible case returns Hold and the remaining gap; locked items never moved; month-window rules (rolled forward, excluded, outside window, recurring start); input not mutated; stored run renders and exports without recomputation after reload; PDF parity; Twin invalid output rejected; ambiguity triggers clarification, not a run.

**RLS and tenancy tests (required for signed-in mode):** a user of company A cannot select, insert, update or delete any row of company B; a viewer cannot insert; an editor cannot update or delete `snapshots` or `runs`; only an owner can invite, change roles and delete; the last owner cannot be removed; an unauthenticated request reads and writes nothing; an expired or reused invitation is rejected; `delete_company` removes all rows.

CI: lint (including import boundaries), typecheck, Vitest, and RLS tests against a local Supabase on every push.

---

## 15. Deployment and operations

- **Hosting:** Vercel for the app; Supabase for data and auth. Production and preview use **separate Supabase projects**. HTTPS only, custom domain.
- **Migrations:** SQL files in `supabase/migrations`, applied through the Supabase CLI in CI. No manual schema edits in production.
- **Email:** production signup confirmation emails require a custom SMTP provider and a verified sender domain. The default Supabase mailer is rate-limited and not for production.
- **Auth settings:** configure allowed redirect URLs and session lifetime per environment. Require email confirmation in production and verify that signup cannot grant access before the email is confirmed. Only local testing and the existing FinTwin test project in Sydney may use direct signup without email confirmation (D-027). That setting does not prove mailbox ownership and must not be copied to production.
- **Backups:** enable the provider's backups for production and verify what plan covers point-in-time recovery. Perform and record one restore test before launch.
- **Monitoring:** error monitoring with no company data in events; structured logs with route, status and duration only; uptime check on the main page and the Twin routes.
- **Secrets:** environment variables per environment in Vercel; rotation procedure documented in `DECISIONS.md`.
- **Releases:** preview deployment per branch; production deploys from the main branch after CI passes.
- **Pitch package:** working link, editable PowerPoint, short MP4 of the golden demo (record a backup).

**Later (not in scope now):** daily forecasting with weekly action plan, invoice document extraction, forecast-vs-actual, accounting or bank connections, Excel export, financing comparison from user-supplied terms, billing and subscriptions, SSO.

## 16. Build order

Follow `TASKS.md`.
1. **P0** (T1 to T9): engine through PDF, manual flow, demo mode. **Milestone A.**
2. **P1** (T10 to T14): Excel, Twin text and voice, 3D. Hackathon hardening (T15) gives a demo-ready build. **Milestone B.**
3. **Production** (T16 to T24): Supabase schema and RLS, adapter, auth, onboarding, protected Twin routes, privacy and data rights, members and roles, operations, launch hardening.
Demo mode stays available throughout.

## 17. Readiness tests

**Demo test (hackathon):** from a fresh browser session, tap "Try the demo", load the fictional company, give the golden command by Arabic voice on the demo browser (or typed), confirm the Twin's assumptions, see the lowest balance rise from SAR 58,000 to SAR 108,000, see the next-step card, save, reload, download the PDF, and see the same figures. The same outcome works by manual controls without Gemini, a microphone or WebGL, in Arabic and in English.

**Product test (signed-in):** sign in on device 1, create a company, import an Excel schedule, run and save a decision; sign in on device 2 and see the same decision and PDF; a second account in another company sees none of it; a viewer cannot save; the owner can export and delete the company.



## 18. Non-goals

Day-level cash warnings; live bank or accounting feeds; moving or collecting money or sending customer messages; real loan offers or lending recommendations; physically simulated water; LLM-generated financial figures; profitability claims from cash projections alone; billing and subscriptions in this scope; SSO or enterprise identity; email invitations sent by the app; native mobile apps; languages other than Arabic and English; claims of proven demand or regulatory compliance.
