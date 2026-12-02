# FinTwin | Product Requirements Document

> **Release:** NMKKN hackathon MVP · **Audience:** FinTwin team and Codex · **Status:** Implementation brief

## 1. Product at a glance

**FinTwin helps Saudi founders and SME owners decide when they can afford a cash commitment.** They can bring an Excel schedule, enter data manually, or open a fictional company. They then test a decision in the Cash Lab and leave with a next step they can share as a PDF.

| Item | MVP decision |
|---|---|
| Problem | A profitable business can still fall below its cash reserve if collections arrive after payroll, supplier payments or a purchase. A balance or a spreadsheet alone does not tell the owner what to change first. |
| Primary user | Owner-manager of a small Saudi distributor selling on credit. The owner makes purchase and hiring decisions without a dedicated financial planning team. |
| Secondary user | Saudi startup founder, or finance lead at a small or medium-sized business, testing hiring or other operating commitments. The hackathon uses one distributor demo rather than separate products for each audience. |
| Product promise | See the first projected reserve breach, test a permitted change, and get a recommended next step with the reason and an assumption to verify. |
| Differentiation to validate | Start from a simple cash schedule instead of an accounting-system connection. Compare alternatives while keeping protected commitments fixed, and share the result without asking others to read a dashboard. |
| Release constraints | Arabic-first RTL, SAR, six calendar months, month-end balances, one fictional public demo, and no real payments or borrowing decisions. |

## 2. Goals and success measures

- **Release gate:** Complete the golden flow from a fresh browser session through save, reload and PDF download. Test it by Arabic voice on the chosen demo browser and by manual controls without AI, a microphone or WebGL.
- **Result parity:** All displayed Cash Lab and PDF figures come from the same saved run. The tested minimum is **SAR 58,000** and the recommended minimum is **SAR 108,000** in the golden fixture.
- **Pilot target, not an achieved result:** Let three target users try the demo unaided. Aim for at least two to identify the first reserve breach and explain the recommended change. Record time to first comparison and ask whether they would return to update a real schedule next week.

## 3. Scope and build priority

| Priority | Product slice |
|---|---|
| **P0 — Build first** | Four screens, one fictional company, manual input, baseline projection, rules-based simulation, Decision Guard, 2D comparison, next-step card, local saving and an Arabic PDF. |
| **P1 — Complete for the hackathon demo** | Excel template and preview, Arabic text and one voice interaction, interactive 3D tanks and timeline. All connect to the same validated data and simulation path as P0. |
| **Production (after the hackathon milestone)** | Accounts, company workspaces and roles, company-scoped storage and cross-device access, protected Twin access, data rights, legally reviewed privacy terms, monitoring and backups. The fictional demo remains available without an account. |
| **Later** | Daily forecasting and weekly action plans, invoice document extraction, forecast-vs-actual tracking, accounting or bank connections, Excel export, financing comparison based on user-supplied terms, billing, and SSO. |

P1 items are part of the demo target. If a mic, Gemini session or 3D rendering fails during judging, the manual 2D flow still demonstrates the full decision outcome.

## 4. End-to-end user journey

1. **Data · `البيانات`** — Load the fictional company or enter an opening cash balance, its date, a reserve and expected receipts and payments. Review the Excel import preview or any proposed text/voice entry before saving.
2. **Dashboard · `نظرة عامة`** — Read the last entered cash balance, projected month-end cash against the reserve, upcoming cash movements and the first projected breach. Pick a decision to test.
3. **Cash Lab · `مختبر السيولة`** — Open a scenario, tell the Twin what to change or use manual timeline controls, review the proposed changes and locks, then run the comparison. Scrub through months in 3D or read the equivalent 2D chart and table.
4. **Result · `وش الخطوة التالية؟`** — See the recommended action, why it ranks first, the main trade-off, the assumption to verify and when to rerun.
5. **Saved Decisions · `القرارات المحفوظة`** — Save the scenario and run. Reopen the same result or download its PDF. If an expected payment changes, update the company data and rerun the scenario on the new snapshot without replacing the old result.

## 5. Functional requirements

### A. Data and dashboard

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-01 | Start with fictional data or create a company snapshot manually. | Opening cash and as-of date, reserve, and receipts/payments are visible and editable before confirmation. Each saved update creates a new snapshot. |
| FR-02 | Provide a downloadable `.xlsx` template and import preview. | Show amount, direction, category, due date, expected date, recurrence and whether the item may move. Flag invalid values, missing required fields and potential duplicates. Nothing is imported until the user confirms. |
| FR-03 | Show the current plan on the dashboard. | Label the last recorded balance and update date separately from projected balances. Show the reserve, the first projected breach or “none”, and its contributing cash movements. Mark dates as confirmed or assumed, and show source and update information. Changing a lab scenario does not change this plan. |

### B. Cash Lab and conversational Twin

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-04 | Test a cash decision without changing original company records. | Create a scenario for a purchase or recurring hiring cost, or move an expected receipt in the test. Manual controls can run the full comparison. The original snapshot and tested plan remain unchanged when evaluating alternatives. |
| FR-05 | Interpret Arabic commands by text or voice. | The Twin maps words to known items or drafted inputs, presents the change for confirmation, and asks if a required item, amount or date range is ambiguous. For “find the earliest date”, confirm the allowed range instead of demanding a target date. If speech or Gemini is unavailable, the manual path works. |
| FR-06 | Compare the tested plan with alternatives. | Display the same selected month for both tanks or both chart series. In the summary, label the minimum as the lowest **month-end** balance across the six months. Show exact SAR amounts, a common reserve line and the source transactions for each breach. The 2D view remains available without WebGL. |
| FR-07 | Find a feasible next step. | Decision Guard tests one movable purchase over the permitted months and keeps hiring and other locked items fixed. A month-end balance equal to the reserve passes. Recommend the earliest passing permitted month. If none passes, return **Hold** and the remaining gap, even if the original plan passes outside the permitted range. |

### C. Result, saving and report

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-08 | Show **What is the next step?** after every completed comparison. | Show one of **Proceed, Defer, Adjust, Hold**, as applicable, with the reason, main trade-off, immediate next action and a condition that can change it. The Twin explains the engine’s result using its facts, with a deterministic text fallback. |
| FR-09 | Save a scenario separately from its runs. | A saved scenario can be rerun against updated data. Reloading in the same browser preserves prior runs. Each run retains its original snapshot, assumptions and recommendation. Browser-only saves do not sync between devices. |
| FR-10 | Download a readable one-page Arabic PDF. | Generate it from the stored run in the browser, without recalculation. Include the decision compared, reserve and key results, a cash chart, the next-step card, snapshot/run dates and a projection label. Verify Arabic shaping and RTL. The print-to-PDF view is the fallback if direct rendering is unavailable. |

### D. Accounts and privacy

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-11 | Sign in and create a company. | Register with email and password and verify the address through the signup email before production access. Create a company and open Data. The fictional demo needs no account. |
| FR-12 | Isolate company data. | Another company's account cannot read or modify its data, including through the data API. Members never edit or delete saved snapshots or runs. |
| FR-13 | Support members and roles. | Owners invite editors or viewers with one-time links and may promote a joined member to owner. Viewers cannot save and the last owner cannot be removed or demoted (D-031). |
| FR-14 | See the same decision on another device. | After signing in on a second device, saved decisions, runs and PDFs match the first device. |
| FR-15 | Provide data rights and an AI notice. | Members can export company data, owners can delete the company, and users can delete their account. The Twin discloses what is sent and records acceptance before first use. The manual path works without acceptance. |

Automatic email confirmation is limited to fictional-data testing locally and in the approved Sydney test project (D-027). That exception does not satisfy FR-11 for production.

## 6. Golden demo fixture

**One company, one decision.** Start with SAR 200,000 cash and a SAR 100,000 reserve. The original schedule has SAR 100,000 monthly receipts and SAR 85,000 monthly operating payments. A SAR 90,000 invoice included in month 1 receipts is expected in month 3. Growth scenarios include two hires at SAR 8,000 each per month from month 1 and one SAR 50,000 equipment purchase.

| Scenario | First breach | Month 1 close | Lowest month-end balance | Month 6 close |
|---|---|---:|---:|---:|
| Dashboard baseline, no growth | None | 125,000 | 125,000 | 290,000 |
| Original tested plan, buy in month 1 | Month 1 | 59,000 | 58,000 | 144,000 |
| Alternative, buy in month 2 | Month 2 | 109,000 | 58,000 | 144,000 |
| Recommended alternative, buy in month 3 | None | 109,000 | 108,000 | 144,000 |

*All figures are in SAR. All four rows share the same delayed receipt. The before/after hero comparison uses the two growth plans, not the dashboard baseline.*

**Golden command** · `أجّل المعدات، بس لا تغيّر التوظيف`

- The Twin identifies the equipment purchase and the hiring costs to lock, proposes searching months 2–6, then waits for confirmation.
- Decision Guard recommends month 3. Month 2 fails even though month 1 looks better. The two hires and total six-month spending stay unchanged.
- **Sample next step in the PDF** · “Confirm the SAR 90,000 invoice collection date, then defer equipment to month 3 while keeping hiring fixed. The lowest projected balance rises from SAR 58,000 to SAR 108,000. If the invoice slips to month 4, month 3 closes at SAR 57,000. Rerun before committing.”

## 7. Constraints and non-goals

- The TypeScript engine is the only place that calculates balances and ranks tested alternatives. Gemini interprets and explains. It does not invent amounts, forecast a customer’s actual payment date or decide on behalf of the business.
- Use identical period and reserve definitions in the UI and report. Say **“below the reserve”**, not “out of cash” when the balance is still positive. Do not present month-end estimates as day-level liquidity alerts or profitability assessments.
- Month 1 is the calendar month after the one containing the as-of date. Exclude and flag occurrences on or before that date, but include future occurrences of an ongoing monthly schedule starting in Month 1. Roll a later occurrence in the as-of month into Month 1 and flag it. Exclude and flag anything after Month 6. A recurring item appears once per projected month from its first projected occurrence through Month 6.
- Always generate the PDF in the browser from a saved or otherwise already stored run. The fictional demo persists to IndexedDB only. The signed-in product stores company data in Supabase under Postgres RLS for cross-device access.
- Do not build payment or collection execution, live bank feeds, real loan offers, lending recommendations, or physically simulated water. Use fictional data for the public demo. Financing scenarios, if added later, depend on terms provided by the user.
- Do not accept real data until the signed-in checklist in [SECURITY.md](SECURITY.md) and T24 are signed off by the human. Privacy policy and terms remain drafts until legal review. Record the data region, retention, backup plan and Gemini real-data decision in [DECISIONS.md](DECISIONS.md).

## 8. Release checklist for the team

- [x] Verify the golden fixture, one-halala reserve boundary, recurring hires, delayed receipt without duplication, one-time purchases, and the no-feasible-option case.
- [ ] Run the manual 2D flow end to end before adding visual or AI polish.
- [ ] Verify Excel preview and cancellation, an invalid AI response, one clarification, and the golden Arabic voice command or its text fallback.
- [x] Save, reopen in an independent test session, rerun after a changed payment date, and confirm the old PDF still shows its original figures and assumptions.
- [ ] Open the deployed demo and the downloaded Arabic PDF on a clean browser profile. Verify the visible labels and PDF numbers match the saved run. Record a backup of the golden demo.

### Signed-in release checklist

- [ ] Production blocks signup access until a real confirmation email from the verified custom SMTP sender is received and used.
- [ ] Sign in on two physical devices and see the same saved decision and PDF.
- [x] A second company's account cannot see the first company's data on the test project.
- [x] A viewer cannot save, and the owner can export and delete the company on the test project.
- [ ] Demo mode works from a clean browser with no account.

**Companion files:** [ARCHITECTURE.md](ARCHITECTURE.md), [AGENTS.md](AGENTS.md), [SECURITY.md](SECURITY.md), [TASKS.md](TASKS.md), and [DECISIONS.md](DECISIONS.md). The signed-in requirements incorporate [PRD_ADDITIONS.md](docs/PRD_ADDITIONS.md). The [UI and interaction handoff](docs/design/FinTwin_UI_INTERACTION_SPEC.md) links to the approved design board.
