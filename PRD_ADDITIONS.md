# PRD additions: paste into PRD.md

FinTwin is now planned as a real product that companies sign in to, not only a hackathon demo. These edits keep `PRD.md` consistent with `ARCHITECTURE.md`, `SECURITY.md` and `TASKS.md`.

## 1. Change in section 7 (Constraints and non-goals)
**Replace** the bullet that says: "Generate the report locally for the public demo. Use IndexedDB … Supabase stays disabled by default…" **with:**

- The PDF is always generated in the browser from a stored run. Demo mode (no sign-in, fictional data) saves in the browser's IndexedDB. The signed-in product saves in Supabase under Row-Level Security so each company sees only its own data from any device.

## 2. Change in section 3 (Scope and build priority)
Add a row to the table:

| **Production (after the hackathon milestone)** | Signup and sign-in with email and password, email confirmation at signup, company workspaces, owner/editor/viewer roles and invitation links, company-scoped storage with Row-Level Security, protected Twin access with per-user limits, data export and deletion, privacy policy and terms (legal review required), monitoring and backups. Demo mode stays available without sign-in. |

Remove from "After the hackathon": "shared accountant access" and "cross-device sync" (now covered by Production). Keep daily forecasting, invoice extraction, forecast-vs-actual, accounting or bank connections, Excel export, financing comparison, and add billing and SSO.

## 3. Add functional requirements (new section D: Accounts and privacy)

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-11 | Sign in and create a company. | A user registers with an email address and password and confirms the address through the signup email. With a verified address, they can sign in, create a company, and land on the Data screen. A visible "Try the demo" path works with no account and fictional data. |
| FR-12 | Company data is isolated. | A user in company A cannot read or change company B's data by any route, including direct API calls. Saved snapshots and runs are never edited or deleted by members. |
| FR-13 | Members and roles. | Owners invite people as editors or viewers with a one-time link. An owner can promote an existing member to owner after the member joins (D-031). Viewers cannot save. The last owner cannot be removed or demoted. |
| FR-14 | Same decision on any device. | After signing in on a second device, saved scenarios, runs and PDFs match the first device exactly. |
| FR-15 | Privacy controls. | Members can export company data. Owners can delete the company. A user can delete their account. The Twin shows what is sent to the AI service and asks for acceptance before first use; the manual path works without it. |

**T18 testing exception (D-027).** Only local testing and the existing FinTwin test project in Sydney allow immediate signup with email and password without an email confirmation. This uses fictional company data only and does not satisfy the production signup acceptance criterion in FR-11.

## 4. Add to section 7 or a new "Operational requirements" list
- Real company data is accepted only after the launch checklist and the human sign-off in `SECURITY.md` and `TASKS.md` (T24).
- Privacy policy and terms are drafted placeholders until legally reviewed. The product makes no compliance claim.
- Data region, retention rule, backup plan and the decision to send item labels to the AI provider are recorded as pending human decisions in `DECISIONS.md`.

## 5. Add to section 8 (Release checklist)
- [ ] In production, a new user cannot enter the signed-in product before confirming their address. A real signup confirmation email from the verified sender through custom SMTP works end to end.
- [ ] Sign in on two devices and see the same saved decision and PDF.
- [ ] A second company's account cannot see the first company's data.
- [ ] A viewer cannot save; an owner can export and delete the company.
- [ ] Demo mode works from a clean browser with no account.

## 6. Keep from the previous additions
- **Companion files** line listing `ARCHITECTURE.md`, `AGENTS.md`, `SECURITY.md`, `TASKS.md`, `DECISIONS.md`.
- **Calendar rules** (Month 1, rolled-forward, excluded, recurrence), **Language** (Arabic and English, switcher, Latin digits, keys not sentences), **Browser and device**, **Accessibility minimum**.
- **Fixture clarification:** the SAR 90,000 invoice moves from Month 1 to Month 3, so Month 1 receives SAR 10,000, Month 2 receives SAR 100,000 and Month 3 receives SAR 190,000. It is moved, never counted twice.
- **One line under FR-07:** Decision Guard moves one purchase, tests each permitted month, keeps locked items fixed and recommends the earliest passing month.
- **Remove** the earlier "No accounts" bullet; it no longer applies.
