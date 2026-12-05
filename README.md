# FinTwin

**Test the decision before you spend.**

![FinTwin's Arabic landing page inviting users to try the demo](docs/screenshots/landing.webp)

## Hosted workshop preview

**[Open FinTwin on Vercel](https://fintwin-lab.vercel.app/ar/welcome)**

The preview is protected by Vercel. If you don't have access to the Vercel project, ask the FinTwin team for the workshop share link. In FinTwin, sign in with email and password, accept the test terms, and choose **Try the demo** or **Continue to company**. Use fictional data only. The demo keeps its data in your browser, separate from the signed-in company workspace.

## About FinTwin

FinTwin helps Saudi small and medium-sized businesses see what a purchase, a new hire, or a late customer payment could mean for their cash. It projects the next six month-end balances and shows when a plan would dip below the reserve you set.

Start with sample data, enter transactions by hand, or import an Excel workbook. The dashboard shows your baseline. In Cash Lab, you can test a different plan and see the earliest month a purchase can be made without breaching your reserve. Save the comparison and export a PDF with the recommendation and the assumptions it depends on.

The interface opens in Arabic with a right-to-left layout, with English also available. Amounts are in Saudi riyals (SAR). The local demo needs no account, and FinTwin does not connect to banks or move money.

> **Project status** — Use fictional data only. Launching the product or using real company data requires completing the [security checklist](docs/SECURITY.md#15-launch-checklist-signed-in-product) and obtaining the project owner's approval.

## Inside the app

These screenshots come from the running Arabic demo and use fictional company data. Select an image to view it at full size.

| Company Data                                                                                                                          | Dashboard                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| [![Manual entry, Excel upload, and the transaction table](docs/screenshots/company-data.webp)](docs/screenshots/company-data.webp)    | [![A six-month cash forecast, reserve threshold, and upcoming transactions](docs/screenshots/dashboard.webp)](docs/screenshots/dashboard.webp)        |
| Review balances and transactions before confirming your data.                                                                         | Follow the baseline forecast and see which receipts and payments drive it.                                                                            |
| **Cash Lab**                                                                                                                          | **Saved Decisions**                                                                                                                                   |
| [![3D cash tanks compare the tested purchase with buying in month 3](docs/screenshots/cash-lab.webp)](docs/screenshots/cash-lab.webp) | [![A saved purchase comparison with a recommendation and PDF download](docs/screenshots/saved-decisions.webp)](docs/screenshots/saved-decisions.webp) |
| Compare the tested plan with the first purchase month that protects the reserve.                                                      | Reopen a decision, check its assumptions, or download the PDF.                                                                                        |

## Run locally

Use **Node.js 24**, which is also used in CI, or another version supported by [package.json](package.json). If you don't have a local copy, clone the repository after obtaining access.

```sh
git clone https://github.com/zeko-1/FinTwin.git
cd FinTwin
```

From the repository root, install the dependencies and start the app.

```sh
npm ci
npm run dev -- --hostname 127.0.0.1 --port 3031
```

Open the [Arabic landing page](http://127.0.0.1:3031/ar/welcome) or the [English landing page](http://127.0.0.1:3031/en/welcome). If PowerShell blocks `npm.ps1`, use `npm.cmd` instead of `npm`.

**The local demo doesn't need an account, an `.env.local` file, or Docker.** Select **Try the demo**, then **Open the demo** to enter the demo workspace. The email and password on the demo card are fictional display values and don't sign you in to Supabase.

## Walk through the demo

1. Open **Company Data** and select **Try sample data**. Review the starting balance and transactions, then select **Confirm data**. The **Dashboard** shows the baseline forecast.
2. In **Cash Lab**, find the **Set up a manual test** section and select **Load the sample growth scenario**. Check **I’ve reviewed and confirm these test inputs** and select **Test the earliest suitable month**. This path works without Gemini.
3. To use the Cash Twin instead, set `GEMINI_API_KEY` as described below. In **Ask the Cash Twin**, select **Earliest suitable month** to fill the request with an example. If your browser supports speech recognition and you grant microphone access, you can also select **Talk to Fin** to dictate the request. Review the text, select **Review request**, then **Confirm and run**.
4. Select **Save decision** to open the comparison in **Saved Decisions**, then select **Download PDF report**. If the download doesn't start, choose **Open printable report** and use **Print or save PDF**. You can return to the same saved decision after refreshing in the same browser.

To test Excel import instead of loading sample data, use the [fictional distributor workbook](fixtures/FinTwin-Demo-Madar-Distribution.xlsx) with a fresh demo workspace. Enter a balance date of `2025-03-31`, a starting balance of SAR 200,000, and a reserve of SAR 100,000 in Company Data, then review and confirm the import. Import adds transactions to the current snapshot, so use this file in place of **Try sample data**.

### Expected results

The example starts with SAR 200,000 in cash and a reserve of SAR 100,000. The tested plan buys SAR 50,000 of equipment in month 1 and adds two hires at SAR 8,000 per person per month. The SAR 90,000 customer payment is counted once, in month 3 instead of month 1.

| Plan                    | Lowest month-end balance (SAR) | First month below reserve | Month 6 closing balance (SAR) |
| ----------------------- | -----------------------------: | ------------------------- | ----------------------------: |
| Baseline without growth |                        125,000 | None                      |                       290,000 |
| Buy in month 1          |                         58,000 | Month 1                   |                       144,000 |
| Buy in month 2          |                         58,000 | Month 2                   |                       144,000 |
| Buy in month 3          |                        108,000 | None                      |                       144,000 |

**The recommendation for this example is to defer the purchase to month 3 and keep the hiring plan unchanged.** If the customer payment slips to month 4, the month 3 balance under the recommended purchase plan falls to SAR 57,000. Rerun the comparison before committing. The baseline on the Dashboard excludes this growth scenario. See the [demo fixture](fixtures/saudi-distributor.ts) and the [expected results in the product requirements](docs/PRD.md#6-golden-demo-fixture).

## What's included

- **Company Data** — Enter transactions manually, load sample data, or import an Excel workbook. Use the single-sheet [Excel template](public/fintwin-excel-template.xlsx) in `.xlsx` format. The limits are 2 MB, 1,000 rows including the header, and 20 columns. Review the import preview before saving.
- **Dashboard** — See the last recorded balance, six projected month-end balances, the cash reserve, and the receipts and payments behind the forecast. A Cash Lab comparison doesn't change the baseline.
- **Cash Lab** — Test an alternative within a range of months while keeping fixed commitments unchanged. The 3D view falls back to a 2D view on smaller screens or when WebGL is unavailable. Manual entry and the built-in explanation work without Gemini or a microphone.
- **Saved Decisions** — Reopen and download a saved comparison, or run a new comparison against the latest data snapshot without changing the original. The browser generates the PDF from the saved result.
- **Test company workspaces** — Sign in with an email and password, assign owner, editor, or viewer roles, invite members, export JSON, and delete data where permissions allow. The demo stores data in the browser with IndexedDB. Signed-in workspaces use Supabase row-level security (RLS) to isolate company data.

## Optional configuration

For sign-in, Gemini, or monitoring, create `.env.local` from [.env.example](.env.example) if it doesn't already exist. Use values from an **authorized test environment**. Git ignores `.env.local`. Never put server keys in `NEXT_PUBLIC_*` variables.

| Variable                                          | Purpose                                                                                                                  |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`                        | Supabase project URL for the current environment.                                                                        |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`                   | Supabase publishable key or legacy `anon` key. This isn't a server key.                                                  |
| `AUTH_APP_ORIGIN`                                 | Application origin without a path. The local default is `http://127.0.0.1:3031`. Match the protocol, hostname, and port. |
| `GEMINI_API_KEY`                                  | Optional server key for interpreting requests and drafting explanations. The cash engine calculates balances.            |
| `SUPABASE_SERVICE_ROLE_KEY`                       | Server key used only by the account deletion route. Leave it blank unless you're testing account deletion.               |
| `SUPABASE_PREVIEW_URL`, `SUPABASE_PRODUCTION_URL` | URLs for separate Supabase projects when configuring Vercel preview and production. Local demo mode doesn't use them.    |
| `SENTRY_DSN`                                      | Optional server-side error monitoring configuration. It doesn't send company data.                                       |

See the [operations guide](docs/OPERATIONS.md) for redirect URLs, confirmation email, environment isolation, monitoring, and backups. Docker is required only if you choose to run the local Supabase stack to test migrations and permissions.

## Checks and production build

```sh
npm run lint
npm run typecheck
npm run test
node --test .github/scripts/check-uptime.node-test.mjs
npm run build
```

Stop the development server before starting the local preview of the production build.

```sh
npm run start -- --hostname 127.0.0.1 --port 3031
```

The [health endpoint](http://127.0.0.1:3031/api/health) checks whether the app responds. It does not check Supabase or Gemini. [GitHub Actions](.github/workflows/ci.yml) builds the app and checks migrations and permissions against a local test database. It does not deploy the app.

## Repository structure

FinTwin uses **Next.js, React, TypeScript, and Tailwind CSS**. The cash engine is separate from the UI and storage layers and works in integer halalas. Reports use saved engine results without recalculating them.

| Path                                                                                                                   | Contents                                                              |
| ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| [`app/`](app/)                                                                                                         | Arabic and English pages and server routes.                           |
| [`modules/cash-engine/`](modules/cash-engine/)                                                                         | Monthly simulation, golden fixture tests, and the decision rule.      |
| [`modules/inputs/`](modules/inputs/) and [`modules/schemas/`](modules/schemas/)                                        | Excel parsing and input validation with Zod.                          |
| [`modules/cash-lab/`](modules/cash-lab/), [`modules/twin/`](modules/twin/), and [`modules/reports/`](modules/reports/) | Visual comparisons, the Cash Twin and microphone, and PDF generation. |
| [`modules/auth/`](modules/auth/) and [`modules/storage/`](modules/storage/)                                            | Sessions, permissions, and browser and Supabase storage adapters.     |
| [`supabase/`](supabase/)                                                                                               | Migrations, tenant isolation tests, and permission tests.             |
| [`fixtures/`](fixtures/) and [`messages/`](messages/)                                                                  | Fictional demo data and localized UI copy.                            |

## Project documentation

- [Coding-agent instructions](docs/AGENTS.md). Read these before making changes to the project.
- [Product requirements](docs/PRD.md) and [signed-in workspace additions](docs/PRD_ADDITIONS.md)
- [Architecture](docs/ARCHITECTURE.md) and [security requirements](docs/SECURITY.md)
- [UI and interaction spec](docs/design/FinTwin_UI_INTERACTION_SPEC.md)
- [Operations guide](docs/OPERATIONS.md), [task status](docs/TASKS.md), and [decision log](docs/DECISIONS.md)
