# DECISIONS.md: Decision log

Purpose: record anything that deviates from, or is not covered by, `PRD.md`, `ARCHITECTURE.md`, `SECURITY.md` or `TASKS.md`.

## How to use
- **Agent:** to add a dependency, change structure, skip a requirement or deviate in any way, **stop and ask first**. After approval, add an entry here.
- **Human:** set Status to approved or rejected. Only approved entries may be implemented.
- Never delete entries. Mark replaced ones `superseded by D-xxx`.

## Entry template
```
### D-000: Short title
- Date: YYYY-MM-DD
- Task: T#
- Proposed by: agent | human
- Status: proposed | approved | rejected | superseded
- Context:
- Decision:
- Alternatives considered:
- Impact:
```

---

## Standing decisions

### D-001: Single Next.js app, not a monorepo
- Task: T0 · Proposed by: human · Status: approved
- Decision: one Next.js (App Router) + TypeScript app. Boundaries enforced by `modules/` folders and ESLint import rules.

### D-002: Money as integer halalas
- Task: T1 · Proposed by: human · Status: approved
- Decision: all money is integer halalas (1 SAR = 100 halalas); format to SAR in display only.

### D-003: Storage behind one interface, two implementations
- Task: T4, T17 · Proposed by: human · Status: approved
- Decision: `StorageAdapter` with IndexedDB (demo mode, built in T4) and Supabase (signed-in mode, built in T17). Supersedes the earlier "IndexedDB only" decision: real companies will use the product from several devices.

### D-004: PDF generated in the browser from a stored run
- Task: T9 · Proposed by: human · Status: approved (per PRD FR-10)
- Decision: generate the report in the browser with embedded fonts, without recalculation or a server route. The human approved replacing `@react-pdf/renderer` with `jspdf@4.2.1` on 2026-12-02 for one-click downloading. Keep the print-optimized HTML view of the same run available if direct generation fails.
- T9 investigation (2026-12-02): in production Chrome, the unchanged CSP rejected Yoga's embedded `data:` WebAssembly input and WASM compilation. The approved PDF generator uses the browser's existing CSP as-is.
- Milestone A handoff (2026-12-02): the human confirmed that the browser PDF download worked and authorized starting T10. The automated tests cover both locales and the unchanged historical run after a rerun.

### D-005: Monthly engine only
- Task: T2 · Proposed by: human · Status: approved
- Decision: six calendar months, month-end balances, no day-level alerts. Say "below the reserve".

### D-006: Decision Guard is intentionally simple
- Task: T3 · Proposed by: human · Status: approved (per PRD FR-07)
- Decision: one movable purchase, permitted months, locked items fixed, earliest passing month. If none passes, Hold and the remaining gap. No ranking engine.

### D-007: Month 1 and window rules
- Task: T2 · Proposed by: agent · Status: approved by the human on 2026-12-02
- Decision: Month 1 is the calendar month after the month containing the as-of date. Occurrences on or before the as-of date are excluded and flagged. A monthly schedule that started on or before that date still recurs from Month 1 through Month 6. Items after the as-of date but still in its month roll into Month 1 and are flagged. Items after Month 6 are excluded and flagged. This rule is mirrored in `PRD.md`.

### D-008: Arabic and English, switchable
- Task: T0 · Proposed by: human · Status: approved
- Decision: Arabic (default, RTL) and English (LTR), header switcher, `/ar` and `/en` routes, all text in `ar.json` and `en.json`. `RunResult` stores message keys and params, not sentences. Latin digits in both languages. PDF follows the active language. Arabic voice is the required tested path; English voice is best effort. User-entered labels are not translated.

### D-009: Accounts and multi-tenant production product
- Task: T16 to T24 · Proposed by: human · Status: approved
- Context: real companies will use FinTwin from several places after the hackathon.
- Decision: Supabase Auth (magic link and Google) and Postgres with RLS. Hackathon P0 and P1 are built first in demo mode; production tasks follow after Milestone B. Supersedes the PRD line that keeps Supabase disabled; the human updates `PRD.md` to match.
- Sign-in provider choice superseded by D-025.

### D-010: Roles and tenancy model
- Task: T16, T22 · Proposed by: agent (drafted) · Status: **proposed, human to confirm**
- Decision: companies with memberships and three roles: owner, editor, viewer. `snapshots` and `runs` insert-only; scenarios editable, not deletable. Invitations are one-time links shared manually (no app-sent emails), so no service-role key is needed for invites.

### D-011: Demo mode stays
- Task: T18 · Proposed by: agent (drafted) · Status: **proposed, human to confirm**
- Decision: a "Try the demo" path without an account, using IndexedDB and fictional data, so judges and prospects are never forced to sign up.

### D-012: Service-role key limited to account deletion
- Task: T21 · Proposed by: agent (drafted) · Status: **proposed, human to confirm**
- Decision: `SUPABASE_SERVICE_ROLE_KEY` is used only in `/api/account/delete`. Everything else uses the anon key plus RLS and `SECURITY DEFINER` RPCs.

### D-013: Ownership is granted separately from invitations
- Date: 2026-12-02
- Task: T16, T22 · Proposed by: agent · Status: approved (decision delegated by the human)
- Context: [PRD_ADDITIONS.md](PRD_ADDITIONS.md) FR-13 lists owner as an invitation role, while `ARCHITECTURE.md` section 8.4 explicitly disallows owner invitations.
- Decision: Invitation links grant editor or viewer membership only. An existing owner may explicitly promote an existing member to owner through `change_member_role`. Owner-only authorization and last-owner protection remain enforced by the database.
- Alternatives considered: Allow an invitation link to directly grant ownership.
- Impact: Supersedes only the direct owner invitation part of FR-13. Possession of an invitation link cannot grant ownership. Implementation stays in the production tasks after Milestone B.

### D-014: Permitted months and receipt-slip sensitivity
- Date: 2026-12-02
- Task: T3 · Proposed by: agent · Status: approved by the human
- Decision: The permitted range is binding. If no permitted month passes, return Hold with its gap even if the original plan passes outside the range. For sensitivity, when more than one delayed receipt is eligible, prioritize the largest receipt whose planned collection is in the recommended month and whose slip changes that month's close. Locked commitments stay fixed.

---

### D-015: Store the dashboard baseline separately from decisions
- Date: 2026-12-02
- Task: T6 · Proposed by: agent · Status: approved by the human
- Decision: In demo mode, the dashboard reads the latest snapshot's stored baseline run. On first use it creates a no-overrides internal scenario and an append-only run for that snapshot and engine version. The existing adapter and stores are used. Internal baseline scenarios are excluded from decision lists, and lab runs never replace the dashboard baseline. Signed-in behavior remains deferred.

### D-016: Keep confirmed Lab previews out of Saved Decisions
- Date: 2026-12-02
- Task: T7 · Proposed by: agent · Status: approved by the human
- Decision: In demo mode, pressing Run after confirming the inputs appends a private local scenario and its immutable run through the existing adapter. The Lab displays that stored result. Previews are not listed as saved decisions and do not change the company snapshot. User-controlled saving stays in T8. No unconfirmed inputs are saved or run.

### D-017: Record sources for every projected reserve breach
- Date: 2026-12-02
- Task: T7 · Proposed by: agent · Status: approved by the human
- Decision: The engine records the movements for each below-reserve month in the plan, keeping the first-breach `drivers` field for compatibility. Preserve older records and do not infer missing historical drivers in the view. The calculation and decision rules remain unchanged.

### D-018: Explicitly save the existing demo scenario
- Date: 2026-12-02
- Task: T8 · Proposed by: agent · Status: approved by the human
- Decision: The local scenario gains an optional `savedAt`. Explicit saving sets it on the existing record and keeps the original `RunResult` and its ID unchanged. Baselines are never shown. Reruns review the newest snapshot and then append a run under the same saved decision without rewriting the scenario's original snapshot or any older run. No IndexedDB migration or production schema change is required.

### D-019: Append imported Excel rows to the current snapshot
- Date: 2026-12-02
- Task: T10 · Proposed by: agent · Status: approved by the human
- Decision: After preview and confirmation, append reviewed Excel movements to the current schedule in a new immutable snapshot. Flag possible duplicates both within the workbook and against the current snapshot. Cancellation leaves the current and historical snapshots intact.
- T10 handoff (2026-12-02): all 109 automated tests, lint, type check, and production build passed. Browser automation was unavailable for the manual picker and drag-and-drop check. With that limitation disclosed, the human explicitly directed closing T10 and starting T11.

### D-020: Use Gemini Flash-Lite for text parsing
- Date: 2026-12-02
- Task: T11 · Proposed by: agent · Status: approved by the human
- Decision: Use `gemini-3.5-flash-lite` for `/api/twin/parse`. Live diagnostic requests through the route returned the expected equipment and hiring-lock proposal in Arabic and English, while the previous model returned `503`. Keep tool validation, the request timeout, and the manual fallback unchanged.

### D-021: Build the Cash Lab scene from the approved board and motion spec
- Date: 2026-12-02
- Task: T13 · Proposed by: agent · Status: approved by the human
- Decision: The standalone Cash Lab reference and optional motion preview were not supplied in the workspace. Use the approved [FinTwin four-screen board](design/FinTwin_UI.png) and the written interaction spec for the scene. Add matching development-only Three.js type declarations for strict TypeScript checking.

### D-022: Local demo-hardening verification
- Date: 2026-12-02
- Task: T15 · Status: local handoff approved by the human; hosted release checks pending
- **Demo security:** Twin accepts bounded same-origin JSON, limits request rate using trusted Vercel IP metadata when available, and now cancels stalled body reads after four seconds. Malformed requests and model responses produce generic errors. Actual keyless local requests returned the manual path from `/api/twin/parse` and a deterministic template from `/api/twin/explain` in both locales. Platform IP quotas remain best effort per route and instance and were tested in Vitest, not on a hosted deployment.
- **Demo data and supply chain:** Existing Excel guards and preview/cancellation tests, immutable IndexedDB records, and the no-dynamic-HTML and no-payload-logging source review passed. The tracked environment history contained only `.env.example`; the known credential-pattern and synthetic client secret checks found no matches. The npm audit reported zero advisories. No new dependency. Signed-in, tenant, legal, production backup and provider-review items in `SECURITY.md` remain separate and unchecked.
- **User experience:** Fixed chart month taps, form contrast and misleading saved-history empty/error states. The automated manual flow covers the golden 58,000 / 108,000 comparison, saves and reopens the decision, moves the fictional receipt, verifies a new month-4 recommendation, and checks that both original PDF outputs remain unchanged. Revised Arabic and English PDFs were rendered and visually inspected page by page; the full rerun condition and golden assumptions fit on one page, with ISO dates in the correct order. D-004's direct PDF and print fallback remain the same.
- **Release status:** Lint, type check, 166 tests and production build passed. All four routes returned 200 with the expected locale direction and production security headers. The agent could not independently complete the interactive Chrome walkthrough because the browser access host was unavailable and the FinTwin window appeared minimized. The human confirmed the local save, reload and download with the expected figures and approved closing T15 locally. Hosted verification and the recorded demo backup are pending. No publish, push or deploy was authorized or performed. This does not mark the deployed Milestone B gate complete.

### D-023: Prepare a hosted test database while keeping FinTwin local
- Date: 2026-12-02
- Task: T16 · Status: user-approved hosted test project verified
- Decision: The human deferred deployment of the FinTwin application and selected the existing, empty FinTwin project in Sydney (`ap-southeast-2`) instead of creating one in Singapore or setting up Docker. This project is used only for testing even though Supabase labels a standalone project's main database `production`. The application remains local. No other project, hosted config, auth provider, or application environment key was changed. The app adapter and authentication are later tasks. The hosted app check for Milestone B has not been performed.
- **Verification:** The approved database had no public app relations, migration history or auth users before the two migrations were applied. Both SQL suites ran through the Supabase Management query command with TAP counts and failure checks inside transactions that rolled back. All 97 RLS/integrity and 61 RPC checks passed. A separate read confirmed both migration versions, RLS on all eight app tables, and zero remaining application or auth user rows. No remote reset was performed. Local `db reset` and the Docker-based Windows runner were not used. Supabase CLI 3.2.0 config validation, lint, type check, 166 Vitest tests and the app build passed. The demo's IndexedDB storage remains unchanged.

### D-024: Preserve saved-decision metadata in Supabase
- Date: 2026-12-02
- Task: T17 · Status: user-approved and verified on the Sydney test project
- Decision: Add `scenario_kind` and `saved_at` in a forward-only migration. Supabase uses UUIDs, so it cannot infer scenario purpose from the legacy demo ID prefixes. Baselines remain hidden, previews appear in decision history only after an explicit save, and exports include all scenarios. Keep existing demo records and IDs unchanged. RLS remains enabled and only `saved_at`, not the scenario kind, is editable by writers.
- Verification: The shared adapter contract passed against IndexedDB and the hosted Supabase Data API with a signed-in fictional owner and a publishable key. The fictional account and company were removed, and separate queries confirmed the account, company and storage rows were gone, RLS stayed enabled, and the new column privileges were correct. T17 does not expose a login screen or move demo data to Supabase. The application was not deployed.

### D-025: Use email links for account sign-in
- Date: 2026-12-02
- Task: T18 · Proposed by: human · Status: approved
- Decision: Use Supabase Auth email magic links for account sign-in and keep the fictional demo available without an account. Defer Google sign-in. Consider Microsoft Entra only if the pilot needs it.
- Impact: This supersedes the sign-in provider choice in D-009. Supabase Auth, Postgres with RLS, and the demo-first build order still apply. T18 remains in progress pending end-to-end verification of an emailed sign-in link.
- Verification: Lint, typecheck, and 258 local tests passed. The local Next.js production build completed with separate Webpack compile and generate steps after Windows memory errors in the combined build. Both localized login pages served the email form with no Google option. A clean local HTTP session verified the demo form, the protected workspace redirect, and safe email callback staging without sending an email.
- Account sign-in method superseded by D-026.

### D-026: Use email and password with signup confirmation
- Date: 2026-12-02
- Task: T18 · Proposed by: human · Status: approved
- Decision: Use Supabase Auth for registration and sign-in with an email address and password. The signup email link confirms the address. Hosted access requires a verified email. Keep the fictional demo available without an account.
- Impact: This supersedes D-025's email-link sign-in method. Google, Microsoft Entra, SSO, and password recovery remain outside T18. Supabase Auth manages passwords, and FinTwin never stores passwords or logs submitted credentials. Production confirmation emails still require custom SMTP with a verified sender domain. The app remains local. T18 stays in progress pending receipt and confirmation of a real signup email.
- Verification: Lint, typecheck, and 269 local tests passed, and the production build completed with separate Webpack compile and generate steps after Windows ran out of memory in the combined build. The served app returned both languages and exercised the signup form validation without sending mail. A temporary confirmed user verified real password sign-in, profile bootstrap, test-use acknowledgement, reload, separate local sign-out, and separation from demo across two independent HTTP sessions on Sydney Supabase. The fixture user, identity, and profile were removed and their absence was verified. A real signup confirmation email was not sent or verified, and the Chrome automation host was unavailable for visual inspection.
- Signup confirmation for testing superseded by D-027. The production requirement still applies.

### D-027: Allow direct signup in the approved test environments only
- Date: 2026-12-02
- Task: T18 · Proposed by: human · Status: approved
- Decision: Keep email and password for signup and sign-in and allow test accounts to register without an email confirmation only in local testing and the existing FinTwin test project in Sydney (D-023). The demo stays available without an account. The future production project must require email confirmation with custom SMTP and a verified sender domain, and verify delivery and confirmation before launch.
- Evidence: Read-only diagnostics on the Sydney project found no custom SMTP configured and observed HTTP 429 on signup. This does not identify the cause of any specific missing message.
- Impact: This supersedes D-026 for the test environments only. Automatic confirmation does not prove mailbox ownership. Session checks, RLS, tenant isolation, and the prohibition on real company data before launch are unchanged. No application deployment is authorized.
- Verification: The only hosted configuration change was `auth.email.enable_confirmations=false` in the verified Sydney test project. A fresh fictional account signed in immediately from the rebuilt local app. Supabase recorded no confirmation email request and created the profile. Password sign-in in an independent session, reload, and local sign-out succeeded. The temporary test account and associated profile and sessions were removed. The separate production environment was not changed.

### D-028: Keep signed-in credentials out of browser code during company storage

- Approved on 2026-12-02 for T19. Architecture §4 originally specified direct browser-to-Supabase calls, while Security §3 requires an HttpOnly session.
- Relay storage operations through same-origin Next.js Server Actions, using the existing Supabase adapter and verified user's session. Require test consent while the app is test-only, validate bound tenant and data, and retain Postgres RLS. Do not send access credentials to client code, add an API route, or use a service-role key.
- Onboarding copies only the reviewed demo snapshots into new rows, without automatically reading or clearing browser storage. Calculation and rendering of company projections remain browser-only.

### D-029: Limit Twin traffic and disclose the authored request

- Approved by the human on 2026-12-02 for T20.
- Signed-in use has 20 Gemini call attempts per verified user per UTC day, shared between parsing and explanation. Only a validated request with a configured provider consumes quota. The existing demo IP limits stay in effect.
- In fictional-data testing, parsing sends the typed request or voice transcript, an optional clarification and the locale. From company records it sends only the necessary item IDs and labels. The AI notice says the authored text is sent as entered. Explanation candidates use references instead of stored values. No stored balances, dates, movement rows or full run are sent to Gemini.
- Signed-in users must accept the notice before either route can use Gemini. Accepting the notice records only its first timestamp and does not call the model. Manual calculation and the local explanation remain available before consent and after quota exhaustion. This decision does not authorize sending real data or deploying FinTwin.

### D-030: Preserve shared company records when an account is deleted

- Approved by the human on 2026-12-03 for T21. Delete a company when its only member is the departing owner. Block the entire deletion if the account is the only owner of any company that has other members. Otherwise preserve the shared company and its financial records.
- Remove the departing account's membership, profile, usage and invitations it created. In retained companies, clear only its relational creator ID in company, snapshot, scenario and run metadata. This identity-only change is performed by database foreign keys during the account deletion, not by the user or application storage adapter. Financial payloads, dates, scenario contents, run IDs and lineage are untouched. Normal tenant grants, RLS and insert-only rules remain unchanged.
- The verified self-service route uses the server-only Auth admin credential for hard deletion. The database serializes against ownership and membership changes and applies the checks and cascade in the same transaction. A friendly read-only precheck is not the authorization boundary.
- Draft pages describe the planned retention policy and backup review only. No final legal notice, real-data use or deployment is approved.

### D-031: Promote existing members to owner instead of issuing owner links

- Approved by the human on 2026-12-03 for T22. The original FR-13 allowed an owner invitation while the existing database explicitly limited invitations to editor and viewer. Keep that limit. A current owner may promote a specific member after they have joined.
- Use existing RLS and owner-only RPCs. Owners see their own company's roster. Other roles see only their own row, without access to accounts' email addresses. The new workspace preference never grants membership or write access.
- Keep the token out of the invite page's HTTP URL and persistent browser storage. Share the link manually, sign in separately if needed, and explicitly accept in the original invite tab. The existing seven-day expiry, one-time redemption and last-owner protections are unchanged.

### D-032: Rehearse monitoring and PostgreSQL recovery locally

- Approved by the human on 2026-12-03 for T23. Use a loopback Sentry receiver and a disposable PostgreSQL cluster with distinct source and restore databases and fictional data. Do not use the hosted Sydney test database for either rehearsal.
- Server monitoring sends only fixed event and route labels and technical event metadata. Hosted preview and production must use distinct configured Supabase project origins. Run uptime checks locally in CI and leave the hosted uptime workflow manual until an approved target is available.
- The [operations runbook](OPERATIONS.md) records the rehearsals. Results do not establish delivery to hosted Sentry, a managed backup policy, or PITR, and do not authorize deployment.

### D-033: T24 verification without launching

- On 2026-12-03, the human confirmed that legal review is pending and requested local verification, with the second physical device recorded as pending. This does not waive either release requirement, authorize a deployment, or constitute launch sign-off.
- The release documents continue to require two separate hosted Supabase projects, verified signup email via custom SMTP, an actual production backup policy, and reviews for retention, region and AI-provider use. The Sydney project in D-023 remains test-only. See [prelaunch verification](OPERATIONS.md#8-t24-prelaunch-verification) for the distinction between local evidence and launch blockers.

### D-034: Ready-to-try local demo inputs

- Requested on 2026-12-03 as a demo usability follow-up. Offer clickable, localized example commands for the compatible fictional equipment scenario in the Cash Twin. Choosing an example fills the editable prompt only. Review and confirmation remain separate, and no draft or saved records change just by selecting an example.
- Show a fictional email and password in the separate demo card and let the existing demo button open the IndexedDB workspace immediately. The displayed values are examples, not Supabase credentials, and are never submitted in the account form. Do not create a shared hosted user or grant access to signed-in company data.

### D-035: Cash Twin microphone mascot

- Requested on 2026-12-03. Put a compact, animated tank-inspired character beside the Twin composer and examples. It is the existing microphone control, not a separate recorder or a new audio service. Motion gives pointer, keyboard and listening feedback and respects reduced-motion preferences.
- Listening starts only from user activation and stays active over ordinary pauses until the user presses Fin again. The browser adds the finished dictation to the current editable prompt or clarification without submitting it. Keep the signed-in AI notice, explicit review and run confirmation, and typed fallback unchanged.
- The character is named Fin (فين). The voice prompt uses that name, and the character appears without a surrounding button card.

### D-036: Compact type and frosted screen surfaces

- Requested on 2026-12-03. Scale down prominent screen titles and figures while preserving readable small text and existing touch targets. Use shared translucent warm card surfaces with backdrop blur and a solid fallback. Keep the brown navigation, blue actions, status colors, and dark Cash Lab stage distinct.
- Put the existing login form and the optional fictional demo in separate responsive cards. Keep all authentication, demo, cash calculations, and print/PDF behavior unchanged.

### D-037: Cash Lab input and result layout

- Requested on 2026-12-03. Center a larger Fin above the wider composer, shorten routine guidance, and collapse manual categories without hiding validation errors or changing the consent and confirmation flows.
- Use the existing purchase-month cards for alternative previews and remove the duplicate drag and select controls. Keep six-month playback independent of the purchase choice.
- Place the next-step and report cards side by side when space allows. Keep Save Decision centered below. In signed-in workspaces, downloads still require a saved decision.

### D-038: Fin purchase amount handoff

- If a request needs a purchase amount, open the local purchase section rather than asking the user to repeat the amount in chat. New amounts are entered or edited in the manual form and used only after review. Already entered amounts stay available for timing comparisons.
- A stale client submitting an amount clarification is redirected to the existing manual fallback without another provider call. Item and month clarifications keep the single follow-up and review gate.
- Gemini's proposal schema requires both month endpoints for an explicit range, including an exact month. The application still rejects incomplete or out-of-range proposals.

### D-039: Tanks first in Cash Lab results

- Requested on 2026-12-03. Show the tanks or equivalent 2D chart before the purchase alternatives. Remove the separate projection-month button row. Keep six-month playback and direct month selection via the existing balances table and 2D chart.

### D-040: Compact Lab disclosures and tank loading

- Requested on 2026-12-03. Reserve the tank space during setup instead of briefly showing the 2D chart on a supported desktop. Retain the chart for compact screens and when the tank view cannot be shown.
- Collapse the entire manual form by default, opening it for direct links or a relevant validation error. Give the next-step and report panels equal compact headers at rest and reveal their full content on demand. Keep PDF, saving, and simulation behavior unchanged.

### D-041: Compact comparison controls and reserve details

- Requested on 2026-12-03. Keep the alternative preview and review shortcut compact and show the balances table and reserve details on demand. Show the first risky month or no breach for each available plan in the closed summary. Preserve links to the source details for each risky month and the six-month replay.

### D-042: Replace the product skin with Liquid Glass

- Requested on 2026-12-03. The supplied recording and [Liquid Glass Dashboard v2](https://preview.21st.dev/%40automateflows/components/liquid-glass-dashboard-v2) replace the taupe visual direction. Reuse the blue photographic backdrop, frosted stage, bright inset cards, compact typography, animated navigation and the as-shown appearance controls. The tabs link to existing FinTwin screens, with a bottom dock on narrow screens.
- Keep FinTwin's own feature set, immutable data, actual comparison and reports. No reference-only metrics, charts, sample product pages, purchase links, external runtime fetches, package additions or CSP changes. Use CSS/React and the existing chart and Three.js stack, with reduced motion and transparency support.
- Local assets: the reference backdrop credited to [Debora Pilati on Unsplash](https://unsplash.com/photos/dOG0z4-gqp0), Manrope from [Google Fonts](https://github.com/google/fonts/tree/main/ofl/manrope) with its OFL in `public/fonts`, and existing Noto Sans Arabic and FinTwin brand mark.

### D-043: Match the Cash Lab vessels to Liquid Glass

- Apply the existing light/dark appearance to the tank stage, glass, pipework and shared reserve marker. Match the tested blue and alternative mint across the HTML legend and both renderers. Keep warnings explicit and preserve all stored results, motion controls and compact/WebGL fallback behavior.

### D-044: Restore the reference's 3D tank proportions and motion

- Use the supplied Cash Lab before-and-after PNG for scene depth and choreography only. Keep the current Liquid Glass palette, six-month controls and stored results. The two equal tanks turn together to show raised sides and open tops. Keep the shared reserve guide level, and make the curved pipes, liquid surface and rising bubbles visibly move under normal motion.

### D-045: Make Fin a moving water droplet

- Use the supplied translucent reference for Fin's saturated pink and cyan glass, bright reflections and dark eyes. Blend the thinner parts of its body over the actual page and keep the reflective rim denser. The asymmetric outline and pointer ripples stay animated. Reserve the art space during WebGL startup and reveal the first complete 3D frame without flashing the SVG. The SVG appears only when the renderer is unavailable or fails. Both renderers honor reduced motion and leave the native speech button independent.

### D-046: Neon glass studio for the Cash Lab tanks

- Apply the latest Cash Lab image to the 3D comparison only. Keep the clear beveled vessels, coral tested liquid, cyan alternative liquid, gold reserve and glowing pipes. The follow-up replaces the reference's brown studio with the app's own light sage glass or dark forest glass, including the 3D stage floor and lighting. Keep the surrounding app and 2D fallback palette unchanged.
- Do not copy the reference labels or balances. Keep the equal scale, fixed camera, projected amounts, accessible HTML labels, controls, reduced-motion behavior and 2D fallback.

### D-047: Sign-in required for the hosted workshop preview

- After signing in and accepting the test terms, visitors can choose the existing fictional browser demo or continue to their company workspace. Do not create a company or save sample data just by signing in. Demo and company storage stay separate. The public guest demo remains available for local development only.
- For Vercel deployments this replaces the anonymous access in D-011 and the no-account demo references in the product and architecture handoff. A demo marker cannot grant hosted access without a verified, eligible account. Hosted Fin in the demo remains subject to the signed-in notice and quota rules.
- The approved deployment scope is the fictional workshop preview, with the Vercel server functions and dedicated preview Supabase project in Sydney. Production and real company data remain outside the approved scope.
- The human approved assigning the existing Sydney test project to Preview, subject to checking its test-only data. A preview-only setup can omit the production origin marker. If provided, that marker must be valid and different from the preview origin. Production still requires both project markers and must never use the preview database.

## Pending human decisions (record the answer here)

- **Production data region:** pending selection before creating the project. Sydney (`ap-southeast-2`) is approved for fictional tests only.
- **Gemini with real data:** provider plan, data use and retention have not been reviewed or approved. Use no real data.
- **Published retention rule:** pending legal and backup-plan review. The labeled draft says active company records are kept until the owner deletes them and describes provider-managed backup retention separately. No final period has been published.
- **Legal review of privacy policy and terms:** pending, as confirmed on 2026-12-03. Both pages remain drafts.
- **Production backup plan:** pending the provider project/plan, retention, PITR and recovery objectives. The isolated PostgreSQL logical restore passed in T23 and does not establish hosted backup coverage.
- **Launch sign-off:** not given. The fictional workshop preview is authorized under D-047. Production setup and real company data are not authorized.

## Dependency approvals
(name, version, reason, task, date)

- `@types/node` 22.20.5 and `@types/react` 19.3.0. Development-only types required by Next.js to type-check a strict TypeScript App Router project. Approved by the human for T0 on 2026-12-02.
- `jspdf` 4.2.1. Generate a one-page Arabic/English PDF directly from a stored run without WebAssembly or CSP changes. Approved by the human for T9 on 2026-12-02 as a replacement for `@react-pdf/renderer` (D-004).
- `@types/three` 0.186.0. Development-only declarations matching Three.js r186, which has no bundled declarations. Approved by the human for T13 on 2026-12-02 (D-021).
- `@sentry/nextjs` 11.14.0. Server error monitoring explicitly allowed by T23 and AGENTS.md from T23 onwards. Exercised through a local HTTP receiver only (D-032).

## Ideas (not approved, not to be implemented)
(Agent: add ideas here instead of building them.)

- Dashboard scope discrepancy for future review: the [UI interaction spec](design/FinTwin_UI_INTERACTION_SPEC.md) §2 calls for a separate expense donut and cash-in/cash-out bars. `PRD.md` FR-03 and T6 require the baseline forecast and movement detail without those two widgets, and T15 explicitly excludes new features. They were not added in hardening.

## Deviations and incidents
(Rule exceptions, leaked secrets, rotated keys, reverted work.)
