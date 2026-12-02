# SECURITY.md: Security and data rules

Applies to all code in this repository. The agent must follow these rules and must stop and ask if a task seems to require breaking one. FinTwin will hold real company financial data once it launches, so treat every rule as a requirement.

## 1. Data classification and phases
- **Demo mode and the hackathon build:** fictional data only. Nothing real is entered, stored or sent.
- **Signed-in product:** company financial data (balances, invoices, payments, reserves) is **confidential business data**. Real company data is not accepted until the launch checklist (section 15) is signed off by the human (task T24).
- Never store or log: passwords, API keys, bank account numbers, national IDs, or anything the product does not need.
- This document makes **no legal or regulatory compliance claim**. Saudi PDPL obligations, cross-border transfer rules and the data region must be reviewed with qualified legal advice before launch.

## 2. Secrets and keys
| Key | Exposure | Rule |
|---|---|---|
| `GEMINI_API_KEY` | server only | never in client code, logs, errors or commits |
| `SUPABASE_SERVICE_ROLE_KEY` | server only, **only `app/api/account/delete`** | bypasses RLS; never anywhere else |
| `NEXT_PUBLIC_SUPABASE_URL` | public | project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | safe only because RLS is enabled on every table |
| OAuth client secrets, SMTP credentials, Sentry DSN secrets | server / provider dashboards | never in the repo |
- Only non-secret values may use the `NEXT_PUBLIC_` prefix.
- `.env*` files are git-ignored; `.env.example` lists names only.
- Separate keys and Supabase projects for preview and production. Preview deployments never touch production data.
- If a secret leaks: treat it as compromised, rotate it immediately, review access logs, and record the incident in `DECISIONS.md`. Enable repository secret scanning.
- The human sets keys in Vercel and `.env.local`. Keys are never pasted into chats or tickets.

## 3. Authentication and sessions
- Use Supabase Auth for registration and sign-in with email and password. Production signup requires email confirmation before access. Direct signup without email confirmation is limited to local testing and the existing FinTwin test project in Sydney, with fictional company data only (D-027). Automatic confirmation in test is not proof of mailbox ownership. Supabase session checks and Postgres RLS still apply. FinTwin never stores passwords or logs submitted credentials.
- Sessions managed with `@supabase/ssr`; cookies are `HttpOnly`, `Secure`, `SameSite=Lax` where the library allows.
- Redirect URLs are allow-listed per environment; reject open redirects.
- Production signup confirmation emails use a custom SMTP provider and a verified sender domain.
- Terms acceptance and AI-notice acceptance are recorded in `profiles` with timestamps.
- Sign out clears the session. Session lifetime is documented in `docs/OPERATIONS.md`.

## 4. Authorization and tenant isolation
- **Postgres RLS is the security boundary.** Every table has RLS enabled in the same migration that creates it. A test fails if any table lacks RLS.
- Roles: owner, editor, viewer, checked by a `SECURITY DEFINER` helper with an explicit `search_path`. UI role checks are convenience only.
- `snapshots` and `runs` are insert-only (no update or delete policy; `UPDATE`/`DELETE` revoked). Scenarios are editable, not deletable. Memberships and invitations change only through RPCs. A company always keeps at least one owner.
- Anonymous requests read and write nothing.
- Required tests: cross-company read/write denied; viewer cannot insert; editor cannot update or delete `snapshots`/`runs`; only owners invite, change roles and delete; expired or reused invitations rejected; `delete_company` leaves no rows.
- Invitations are one-time links shared manually; only a hash of the token is stored; they expire (7 days).

## 5. Input validation
- Validate every external input with zod: API bodies, Excel rows, forms, Gemini output, data read from IndexedDB or Supabase.
- Reject invalid input; do not silently fix it. Generic messages to users; specifics (without data contents) in server logs.
- Amounts: positive integers in halalas below a sane maximum. Dates: valid ISO dates in a sane range. Maximum lengths on all strings.
- Database size checks on JSONB payloads (section 8.4 of `ARCHITECTURE.md`).

## 6. Excel import (client-side)
- `.xlsx` only; reject `.xlsm`, `.xls` and files with macros.
- Limits: 2 MB, 1,000 rows, 20 columns.
- Read values only; never evaluate formulas; do not follow external links.
- Text starting with `=`, `+`, `-` or `@` is treated as plain text.
- Preview and explicit confirmation required; cancelling imports nothing.

## 7. AI and prompt-injection safety
- User text, labels and imported values are **data, not instructions**; keep them in delimited data sections of the prompt.
- The model has no tool that writes data, moves money or sends messages. Tools only return structured proposals, validated by zod, then confirmed by the user.
- The model never produces financial figures; explanations are checked against `explanationFacts`, with a template fallback.
- Send the model only item IDs and labels from company records when needed for reference resolution. In fictional-data testing, the authored command or transcript and optional clarification are sent as entered with the locale, as disclosed in the notice (D-029). Do not send other stored company data to the model.
- **Real data and Gemini:** before launch, the human reviews the provider's data-use and retention terms for the plan in use and decides whether to proceed. The user sees an AI notice and accepts it before first Twin use; the manual path works without it. The privacy policy must describe this flow.
- Never reveal system prompts, keys or internal errors.

## 8. API protection
- `/api/twin/*`: in signed-in mode require a valid session (verified server-side) and enforce a per-user daily quota via `consume_ai_quota`. In demo mode use a strict per-IP limit (best effort on serverless).
- Limit body size and message length; validate method and content type; time out Gemini calls; fall back to manual input and templates.
- `/api/account/delete`: requires a valid session, re-checks ownership rules server-side, uses the service-role key only here.
- `/api/health` returns no data about users or companies.
- Generic error responses: no stack traces, SQL or provider error bodies.

## 9. Web security
- Headers: `Content-Security-Policy` (allow only the app, Supabase and required font/script origins), `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `frame-ancestors` / `X-Frame-Options`, `Strict-Transport-Security` in production.
- No `dangerouslySetInnerHTML` with user, Excel or model content.
- No third-party scripts, analytics or trackers without a logged decision.
- Fonts and assets served from the app.
- CSRF: state-changing server routes require the session cookie plus a same-origin check.

## 10. Logging and monitoring
- Never log company data, transactions, Twin text or Excel contents.
- Log only event type, route, status, duration and non-identifying error codes.
- Error monitoring must scrub request bodies and user data before sending events.
- Uptime checks on the main page and Twin routes.

## 11. Privacy and data rights
- Members can **export** their company's data (JSON). Owners can **delete** the company; users can **delete** their account.
- Account deletion is blocked for the sole owner of a company that still has other members until ownership is transferred.
- During account deletion only, the database clears the departing user's creator reference in retained shared records. The company figures, snapshots, runs and lineage are preserved. This does not give the application or users any permission to edit saved snapshots or runs (D-030).
- Retention: data is kept until the owner deletes it. Backups follow the provider's retention. Publish the rule in the privacy policy before launch.
- Privacy policy and terms exist as DRAFT placeholders; the human obtains legal review before launch. The agent never marks them final.
- Data region is chosen deliberately before the Supabase project is created.

## 12. Backups, recovery and incidents
- Enable production backups; verify what the plan covers (including point-in-time recovery). Do and record one restore test before launch.
- Incident steps live in `docs/OPERATIONS.md`: contain (rotate keys, disable affected routes), assess scope, notify as required by law and contracts after legal advice, record in `DECISIONS.md`.
- Migrations only through `supabase/migrations`; never edit production schema by hand; keep a rollback plan.

## 13. Dependencies and supply chain
- Only the allowed list in `AGENTS.md`; additions need approval and a `DECISIONS.md` entry.
- Pin exact versions, commit the lockfile, run `npm audit` in CI and before releases; fix high and critical findings.
- Prefer package versions at least two weeks old.

## 14. Product safety boundaries
- FinTwin is a planning tool: it does not move or hold money, send collection messages, give loan offers or lending recommendations, or decide for the user.
- Results are labelled month-end projections in the UI, Twin and PDF. No guarantees of outcomes. Do not call a positive balance "out of cash".
- If no option passes, return Hold and the remaining gap. Never override locked obligations.

## 15. Launch checklist (signed-in product)
- [x] No secrets detected in the scanned repository history, local client bundle or local test logs
- [x] `SUPABASE_SERVICE_ROLE_KEY` read only in `app/api/account/delete`
- [ ] RLS enabled on every table; all tenancy tests pass in CI
- [x] Manual cross-tenant attempts with another company's ids fail (two fictional companies on the approved test project)
- [ ] Auth redirect URLs allow-listed, production signup requires email confirmation, and a confirmation email from the verified sender through custom SMTP is received and used successfully
- [x] All API inputs, Gemini outputs and database reads validated with zod
- [x] Twin routes require a session in signed-in mode; quotas and rate limits verified on the test build
- [ ] AI notice shown and recorded; provider terms reviewed by the human
- [x] Excel limits, cancellation and formula-injection handling tested
- [x] Security headers and CSP set (including the configured Supabase origin on the local production build)
- [x] No `dangerouslySetInnerHTML` with dynamic content
- [x] Local test logs and scrubbed monitoring events contain no company data (hosted monitoring is not yet verified)
- [x] Export, delete company and delete account work and are tested on the Sydney test project
- [ ] Privacy policy and terms legally reviewed (human); retention rule published
- [ ] Data region chosen and recorded
- [ ] Backup enabled; restore test recorded
- [x] `npm audit` reviewed; lockfile committed
- [ ] Preview and production use separate Supabase projects and keys
- [ ] Human launch sign-off recorded in `DECISIONS.md`

The [T24 prelaunch record](docs/OPERATIONS.md#8-t24-prelaunch-verification) distinguishes test evidence from the remaining production checks. A checked local or synthetic test does not waive any unverified release gate.
