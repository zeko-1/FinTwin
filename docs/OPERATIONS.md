# FinTwin operations runbook

Applies to the T23 test build and a future approved release. It does not authorize a deployment, a hosted change, real company data, or a production restore. The setup and tests use fictional data until the human signs off on T24.

## 1. Environments and access

| Environment                     | App and storage                                                  | Operating rule                                                                                                                                                                                                                                       |
| ------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Browser demo                    | Local app or signed-in hosted preview, IndexedDB                | Local guests can use the demo. Hosted visitors opt in after sign-in and test terms. No real company data. See [D-047](DECISIONS.md#d-047-sign-in-required-for-the-hosted-workshop-preview).                                                             |
| Local or CI                     | Local app, disposable Supabase stack for migration and RLS tests | No production keys. The separately approved Sydney test project is available only for authorized fictional signed-in checks, not as production. Local signup and the Sydney test project may skip email confirmation under [D-027](DECISIONS.md). |
| Vercel Preview, when authorized | Preview app and a dedicated preview Supabase project             | Set only preview project credentials. Keep test data fictional and do not point at the production database or use its admin key.                                                                                                                     |
| Production, pending T24         | Canonical HTTPS app and its own Supabase project                 | Choose the region before creating the project. Require signup confirmation through custom SMTP, plan-level backup verification, and recorded launch approval.                                                                                        |

Set `AUTH_APP_ORIGIN` to the exact origin without a path, query, or fragment. The local default is `http://127.0.0.1:3031`. On Vercel Preview and Production, set it explicitly to the non-loopback HTTPS origin you will open in the browser. Match each target's `NEXT_PUBLIC_SUPABASE_URL` to its project marker. A preview-only setup requires `SUPABASE_PREVIEW_URL` and can omit `SUPABASE_PRODUCTION_URL` until a separate production project exists. If the production marker is present, it must be valid and different from the preview marker. Production requires both markers. These markers are non-loopback HTTPS project origins, not credentials. Keep preview and production credentials separate. [Vercel environment variables](https://vercel.com/docs/environment-variables)

If the auth form is unavailable on a hosted deployment, verify the deployment's environment label and origin settings before testing credentials. Missing, conflicting, or loopback hosted settings disable signed-in access without disclosing the configuration or falling back to the local or other Supabase project. The hosted demo is also unavailable until sign-in works. Liveness checks can still succeed. If sign-in is rejected from an alternate hostname, open the configured `AUTH_APP_ORIGIN` and retry there. Do not paste credential values into logs or tickets while checking the settings.

Use [.env.example](../.env.example) for variable names only. The human enters approved local values in the ignored `.env.local` or the intended provider dashboard. Never put values in commits, command output, tickets, or chat.

- `NEXT_PUBLIC_SUPABASE_ANON_KEY` accepts the project-specific publishable key or legacy anon key. It is a public credential, so RLS must be in force. Never put an elevated key in this variable.
- `SUPABASE_SERVICE_ROLE_KEY` accepts a Supabase secret key or legacy service-role key and is read only in `app/api/account/delete`. Leave it unset when testing flows that don't delete accounts.
- `GEMINI_API_KEY` and optional `SENTRY_DSN` are server-only. Without Gemini, use the manual comparison and local explanation. Without a Sentry DSN, there is no connection to a hosted monitoring project.
- SMTP credentials live in the selected environment's Supabase/SMTP dashboards, not in application files.

FinTwin uses server-managed Supabase sessions with HttpOnly, SameSite=Lax cookies and Secure cookies on HTTPS. Refresh and access-token expiry are managed by Supabase. The app does not impose a fixed absolute sign-in lifetime. Local sign-out revokes the current session where possible and clears its local cookies even if the provider is unavailable. It does not sign out other devices. Record the production access-token TTL, any maximum session lifetime or inactivity limit, and the configured policy owner before launch. Do not infer those values from the cookie expiry or the Sydney test project. [Supabase user sessions](https://supabase.com/docs/guides/auth/sessions)

## 2. Build and checks

Use a Node.js version supported by `package.json`. From a clean checkout run:

```sh
npm ci
npm run lint
npm run typecheck
npm run test
npm run build
```

For the local signed-in test origin, start the app with `npm run dev -- --hostname 127.0.0.1 --port 3031`. This only launches the web app. The local Supabase stack, if selected, is a separate Docker-backed process. In CI or a disposable local stack, use the pinned Supabase CLI from this repository:

```sh
npx --no-install supabase start > /dev/null
npx --no-install supabase db reset --no-seed
npx --no-install supabase test db
```

The pinned Supabase CLI 3.2.0 targets local by default for these commands. Use an unlinked checkout, do not pass `--remote`, and suppress startup stdout because it can contain local credentials. In Windows PowerShell use `npx.cmd` and `> $null` for that redirect. The reset recreates only the disposable local database and applies the checked-in migrations. Keep the seed off for the pgTAP suite, which creates its own fixture rows. A migration error or a pgTAP failure must fail [CI](../.github/workflows/ci.yml). Before an explicitly approved release, check the intended target separately and apply only reviewed files from `supabase/migrations`. [Supabase CLI reference](https://supabase.com/docs/reference/cli/introduction)

## 3. Health, probes, and monitoring

| Probe                                               | Expected on a clean session                                                                                                                            |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /`                                             | Same-origin redirect to `/ar/welcome` with HTTP 200. The probe also accepts `/ar/login` for rollback compatibility.                                       |
| `GET /api/health`                                   | HTTP 200 and `{"status":"ok"}`. It is a liveness check and does not confirm that Auth, the database, or Gemini is healthy.                             |
| `POST /api/twin/parse` and `POST /api/twin/explain` | Content type `application/json`, body `{}`, no session or demo cookie. Expect HTTP 401 and `auth_required`, with no model call or signed-in quota use. |

With the local production build running on its loopback origin, run the same probe used by CI:

```powershell
$env:FINTWIN_UPTIME_ORIGIN = 'http://127.0.0.1:3031'
node .github/scripts/check-uptime.mjs
```

The script follows only the expected same-origin redirect path and prints route, status, and elapsed time, never request or response bodies. The [external uptime workflow](../.github/workflows/uptime.yml) is manual only. Invoke it only when approved, set `FINTWIN_UPTIME_ORIGIN` to the intended canonical public HTTPS origin, and use no real accounts, credentials, or content. A successful unauthenticated probe confirms the route and its gate, not Gemini availability. For provider failure, separately test the documented manual and local-explanation paths with fictional data.

Keep the monitoring project and credentials scoped to the intended environment. API request logs contain only the fixed route label, HTTP status, and duration. The Sentry error event contains a fixed message and route label plus technical event metadata. Neither channel sends original exceptions, stack traces, bodies, user or company data, user identifiers, credentials, query strings, cookies, or provider errors. Verify one synthetic error using the sanitized server-side path. Inspect the received event or an isolated local relay envelope for forbidden fields and record the destination type, test date, and pass/fail without including the payload or credential. Do not add a public error-trigger endpoint. [Sentry SDK and server-side data scrubbing](https://docs.sentry.io/platforms/javascript/guides/nextjs/data-management/sensitive-data/)

**T23 monitoring rehearsal (2026-12-02 UTC):** Passed. The real Node SDK sent one synthetic Next.js request-error event to an HTTP receiver on loopback. The receiver confirmed the approved fields and no injected financial amount, private error text, cookie, or request authorization data. Hosted Sentry delivery was not exercised.

## 4. Custom SMTP and signup confirmation

1. In the approved target environment, have the human set up a verified sender domain with the mail provider and follow its DNS authentication requirements. Enter that environment's custom SMTP connection and sender settings in Supabase Auth. Keep the SMTP credential in the provider and Supabase dashboards, and disable email link tracking or rewriting that would break the confirmation URL. [Supabase custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
2. In Supabase Auth, set the site URL to the canonical app origin and allow the exact `/ar/login` and `/en/login` callback URLs on that origin. Do not share a production redirect with preview or permit a wildcard. Enable email confirmation for production. FinTwin uses email and password; the link verifies signup, not passwordless sign-in. [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
3. FinTwin handles both the default PKCE code callback and the app's explicit confirmation flow. If configuring an app confirmation template, use the locale-preserving `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email` link. The app moves the hash to a short-lived HttpOnly cookie, removes it from the visible URL and requires a user click to confirm. Do not forward confirmation links, put them in logs, or paste them into a ticket. [Supabase Auth template variables](https://supabase.com/docs/guides/local-development/customizing-email-templates)
4. When authorized, register a disposable account with a controlled inbox on the confirmation-enabled environment. Confirm it cannot sign in before verification, the sender and target locale are correct, the real email arrives, and following the link and completing confirmation permits the intended sign-in. Verify a reload and local sign-out, then remove the fixture and record only the result and date. Successful auto-confirm on Sydney does not satisfy this check.

## 5. Rotate credentials

1. Identify the exact environment, credential type, and affected deployment. If a key may have leaked, contain the affected path and revoke the exposed credential promptly. Review access and provider logs for the relevant time window without copying request contents. Log only the incident outcome in [DECISIONS.md](DECISIONS.md).
2. Issue a replacement in the same provider project. Use a dedicated current Supabase secret key for account deletion and a publishable key for RLS-protected clients. For legacy Supabase keys or JWT signing key incidents, follow the provider procedure and assess their wider effect on sessions and clients before a rotation. Never attempt to rotate a Supabase legacy key by editing application code or weakening RLS. [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)
3. Replace the value only in the intended local or hosted environment. Restart a local app. On Vercel, changed environment values take effect only in new deployments. Any hosted rebuild needs approval. For routine rotation, exercise the replacement on its target before retiring the old key. A compromised value is not a rollback option. [Vercel environment variables](https://vercel.com/docs/environment-variables)
4. Check signed-in isolation and the affected flow with fictional data. For Gemini, check the manual fallback as well. For SMTP, check signup confirmation. For account deletion, use only an intentionally disposable account. Remove old values from the approved store, revoke them in the provider, and record the environment, date, owner, and sanitized result.

## 6. Backups and restore

### Managed project plan, pending before launch

In the intended Supabase project's database backup dashboard, verify what backups actually exist, frequency, retention, access, and whether PITR is enabled and covered by the plan. Record the backup owner, applicable restore window, acceptable data loss (RPO), and target recovery time (RTO). The retention rule published after review must describe the provider backup window as well as active records. Database backups do not include files stored through the Storage API. The Settings company JSON download is a user export, not a database backup. Never assume the Sydney test project or a local SQL dump establishes production coverage. [Supabase backups and PITR](https://supabase.com/docs/guides/platform/backups)

When authorized to rehearse with hosted data, select the intended backup or recovery timestamp and restore into a separate recovery target if supported. Verify the new project is isolated and has the expected migrations, constraints, permissions, RLS policies, and saved results before routing any traffic. Supabase database restoration does not configure all services, credentials, or settings on a new project. Verify Auth/SMTP and other settings independently. An in-place restore takes the target offline and replaces later state, so reserve it for an approved incident operation with a preservation and reconciliation plan. [Supabase restore to a new project](https://supabase.com/docs/guides/platform/clone-project)

### Isolated logical drill

Use PostgreSQL 17 to match [supabase/config.toml](../supabase/config.toml). Prefer the disposable local Supabase runtime when available. If Windows lacks it, use the PostgreSQL project's linked EDB binary ZIP only if the operator approves the download. Verify the vendor checksum before extracting. Run a throwaway server bound to loopback with its own data directory and test credentials. Native Postgres needs the auth roles, `auth.users`, `auth.uid()`, and extensions used by the migrations. A minimal test-only compatibility setup can verify Postgres restoration of the application's state and rules. It does not validate the hosted Auth service or PITR. [PostgreSQL Windows downloads](https://www.postgresql.org/download/windows/), [EDB binary archives and checksums](https://www.enterprisedb.com/download-postgresql-binaries)

1. Create distinct source and empty target databases in the isolated environment. Verify the host, port, role, and both database names. Apply the repository migrations to the source and seed one or more fictional companies, memberships, snapshots, scenarios, and runs. Record row counts and a known saved-run value without recording emails, IDs, or payloads outside the drill.
2. Store a custom-format archive in a restricted scratch location outside the repository. Using PostgreSQL tools already provisioned and a locally configured connection that does not put passwords in command history:

   ```powershell
   $drillPort = 65431
   pg_dump --host=127.0.0.1 --port=$drillPort --dbname=fintwin_drill_source --format=custom --file=$drillArchive
   pg_restore --list $drillArchive
   pg_restore --host=127.0.0.1 --port=$drillPort --dbname=fintwin_drill_target --single-transaction --exit-on-error $drillArchive
   ```

   Set `$drillArchive` to the restricted scratch path before running the commands. Stop if a command fails. Keep the matching global roles and extensions available at the target. Do not use full database restore commands against an existing hosted project. [PostgreSQL 17 pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html), [PostgreSQL 17 pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html)

3. Confirm source and restored table counts, the known saved-run data, referential constraints, and RLS. For example, verify a fixture owner can read its company records, a member of a different company cannot read them, and a viewer cannot write. Run the complete pgTAP suite if the runtime includes pgTAP. Record exactly which checks ran.
4. Tear down the disposable runtime and remove the synthetic backup once findings are recorded. Do not keep a temporary archive in the repository, or allow a recovery system to restore access to data already deleted under the approved retention policy without review.

**T23 restore drill record (2026-12-02 UTC, 2026-12-03 local):** Passed. The project agent ran PostgreSQL 17.12 on Windows loopback using a vendor-checksum-verified EDB archive and an isolated test cluster. Five checked-in migrations (`20261202000100` through `20261203000100`) were applied to `fintwin_drill_source`. Its 56,687-byte custom archive took 327 ms to write and 406 ms to restore into the initially empty `fintwin_drill_restored`.

Row counts and row-content digests matched for nine relations, including all eight app tables and the fictional Auth users. The saved result and parent snapshot lineage matched. RLS remained enabled on all eight app tables, cross-company reads and viewer writes were denied, and the tested update/delete grants remained unavailable to signed-in users. The temporary server was stopped and the cluster and archive were removed. It used a minimal test Auth schema and did not exercise hosted Supabase Auth, the full Docker Supabase workflow, provider backups, or PITR. No Sydney or production database was contacted by the drill.

## 7. Incident response and rollback

| Responsibility                       | Contact to fill before launch                     |
| ------------------------------------ | ------------------------------------------------- |
| Incident lead and app releases       | `[Owner and private on-call channel]`             |
| Supabase database, backups, and auth | `[Project admin and provider support owner]`      |
| Credential and SMTP rotation         | `[Credential custodian and mail provider admin]`  |
| Privacy and legal review             | `[Designated reviewer / qualified legal contact]` |

1. Open an incident record in the private channel. Capture UTC time, affected environment, route, status, release/migration versions, and non-identifying codes. Do not collect or paste customer records, logs with unredacted fields, or keys.
2. Contain the problem. Pause affected releases, isolate affected routes or projects under operator control, and revoke exposed credentials. If only Gemini is affected, leave the manual path available. Preserve sanitized diagnostics for the affected interval and check whether preview, production, or both were touched.
3. Evaluate scope by environment and impact. Have the authorized human and qualified advisor decide whether and how to notify people, providers, or authorities under the applicable obligations. Record decisions and corrective actions without sensitive content.
4. For an app regression, choose the last known-good compatible release. Verify it targets the right Supabase project and does not carry a revoked key. An approved Vercel instant rollback restores a previous deployment, including build-time assumptions. It does not revert database migrations. If credentials changed, rebuild the known-good source with current values rather than reactivating an old credential. [Vercel Instant Rollback](https://vercel.com/docs/deployments/instant-rollback)
5. For a schema regression, prefer a reviewed forward corrective migration tested on a clean local stack and a restored copy. Do not edit the hosted schema by hand. If a database restore is necessary, use the approved recovery procedure above and account for writes and deletions since the recovery point before reopening traffic.
6. Repeat health checks, both locales, session and cross-tenant checks, the fictional golden flow and manual fallback, and confirm that incident data did not enter monitoring. Record the recovery, what remains open, and release approval in [DECISIONS.md](DECISIONS.md).

## 8. T24 prelaunch verification

The T24 software changes are safe to test locally with fictional data. This is not launch approval. The checked items in [SECURITY.md](SECURITY.md) and [PRD.md](PRD.md) describe the evidence available for this build and the agreed test environment only.

On 2026-12-03 the production build passed a fictional signed-in verification through localhost and the approved Sydney test project. The test drove the rendered signup and consent forms, created a company, previewed and saved a real `.xlsx` fixture using the browser's import code, ran and saved a manual Lab decision, and reopened it in a second independent HTTP session in the other locale. The data action, print route and report source matched. A changed collection date produced a second run recommending month 4 (SAR 57,000 tested and SAR 107,000 recommended). The archived Arabic and English reports retained their original run, figures and assumptions. The owner exported both runs and deleted the company, the other session could no longer export it, and the test account was removed. A separate fresh account verified enhanced signup and explicit test consent when the response was read to completion, and was also removed.

The one-page Arabic PDF from the stored fixture was rasterized and visually inspected. It showed the tested minimum of SAR 58,000, recommended minimum of SAR 108,000 against the SAR 100,000 reserve, defer-to-month-3 recommendation, and the SAR 57,000 sensitivity if collection slips. The keyboard focus, responsive and fallback checks available in this run were source or automated regression checks. The browser host did not open, so the verification was not an interactive browser download or a second physical device test.

On 2026-12-05, clean Chromium profiles drove the local production build in Arabic at desktop width and in English at mobile width. The browser checks opened the demo, confirmed the fictional snapshot, selected a forecast month on the actual chart by mouse and touch, and previewed and cancelled the Excel import. Desktop Fin returned a live Gemini proposal and grounded explanation, and the WebGL comparison rendered. The keyless mobile build used the manual comparison, the compact 2D view and the local explanation. Both runs showed SAR 58,000 tested and SAR 108,000 recommended in month 3 against the SAR 100,000 reserve. Each was saved, reopened after a reload, and downloaded as a one-page PDF in both locales. These checks used one machine and did not test an actual hosted deployment or a physical microphone.

The signed-in browser check created a fictional company and confirmed the Excel snapshot in the approved Sydney test project. It exposed a missing onboarding title and a native account-delete form rejected under the existing origin guard. After the UI fixes, an HTTP check against the final build verified fictional signup, test consent, the localized setup title, and account deletion using the same URL-encoded request as the corrected button. The final button click was not independently repeated in the browser. The initial browser fixture was not removed because its own session was no longer available; only that disposable test fixture needs operator cleanup. The final HTTP fixture was deleted.

| Release requirement                                | Current evidence or requirement                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tenant isolation                                   | The two disposable Sydney test users each could read their own company records. Ten cross-company reads returned no rows, six valid-shape cross-company inserts were denied, and two cross-company updates changed nothing. Both fixture accounts were deleted and could no longer sign in. This did not exercise a hosted production project.                                                                                                       |
| Built app and dependency security                  | The local production build passed the nonce CSP and configured Supabase `connect-src` checks, release headers, and `npm audit`. The secret scan checked reachable repository history and built client bundles without printing credential values. GitHub secret scanning and GitHub-hosted CI have not been verified.                                                                                                                                |
| Second device and deployed demo                    | Pending. The human selected a local test only. Use a clean release-test browser on each of two physical devices once an approved HTTPS environment is available. Use the same fictional company and download the same saved run in both locales. Also check mobile width, keyboard, the 2D fallback, microphone/voice or its text fallback, and record the playable golden demo backup. Test HTTP sessions on one machine do not replace this check. |
| Production identity and projects                   | Pending. The tested Sydney project deliberately auto-confirms fictional signups. In a separate approved production project, configure a verified SMTP sender and allowed redirect URLs, and prove a new user cannot enter before receiving and using the confirmation. Record the production session policy. Supply explicitly distinct preview and production projects and keys before enabling either environment.                                 |
| Managed backups, monitoring and incident ownership | Pending. T23 proved a local restore and a scrubbed event delivered to a local receiver. Verify the production backup plan, retention and PITR window, record recovery targets, designate incident owners, and verify hosted monitoring and uptime on the release target.                                                                                                                                                                             |
| Legal, region and Gemini                           | Pending. The privacy policy and terms are drafts. Obtain qualified review, decide and record the region before creating a production project, agree the published retention rule after verifying provider backups, and review the Gemini plan's use and retention terms before deciding whether any real data may be sent.                                                                                                                           |
| Release authorization                              | None. The human has not approved launch, external deployment, or real data. Do not treat authorization to do T24 or test locally as launch sign-off.                                                                                                                                                                                                                                                                                                 |
