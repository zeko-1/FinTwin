import { randomUUID } from "node:crypto";
import {
  init,
  type ErrorEvent,
  type EventHint,
  type NodeOptions,
} from "@sentry/nextjs";

const routes = new Set([
  "/",
  "/[locale]",
  "/[locale]/login",
  "/[locale]/onboarding",
  "/[locale]/data",
  "/[locale]/dashboard",
  "/[locale]/lab",
  "/[locale]/decisions",
  "/[locale]/decisions/print",
  "/[locale]/settings",
  "/[locale]/settings/invite",
  "/[locale]/legal/privacy",
  "/[locale]/legal/terms",
  "/api/twin/parse",
  "/api/twin/explain",
  "/api/account/delete",
  "/api/health",
]);
const loopback = new Set(["localhost", "127.0.0.1", "[::1]"]);
const message = "FinTwin server error";
const marker = Symbol("FinTwin server monitoring");

function routeLabel(value: unknown) {
  return typeof value === "string" && routes.has(value) ? value : "other";
}

function monitoringDsn(raw: string | undefined) {
  const dsn = raw?.trim();
  const url = dsn ? URL.parse(dsn) : null;
  if (
    !url ||
    url.href !== dsn ||
    !(
      url.protocol === "https:" ||
      (url.protocol === "http:" && loopback.has(url.hostname))
    ) ||
    url.search ||
    url.hash ||
    url.password ||
    !/^[A-Za-z0-9_]+$/u.test(url.username) ||
    !/^\/(?:[A-Za-z0-9._~-]+\/)*[1-9][0-9]*$/u.test(url.pathname)
  )
    return null;
  return dsn;
}

function scrub(event: ErrorEvent, hint: EventHint): ErrorEvent | null {
  if (hint.data?.monitor !== marker) return null;
  const route = routeLabel(event.tags?.route);
  hint.attachments = [];
  // Do not copy fields or identifiers from the original event or SDK scope.
  return {
    type: undefined,
    event_id: randomUUID().replaceAll("-", ""),
    timestamp: Date.now() / 1000,
    platform: "node",
    level: "error",
    message,
    tags: { route },
    fingerprint: ["fintwin-server-error", route],
  };
}

export function createServerMonitoring(
  rawDsn: string | undefined,
  transport?: NodeOptions["transport"],
) {
  const dsn = monitoringDsn(rawDsn);
  if (!dsn) return null;
  try {
    const options: NodeOptions = {
      dsn,
      defaultIntegrations: false,
      enableOpenTelemetrySetup: false,
      dataCollection: {
        userInfo: false,
        cookies: false,
        httpHeaders: false,
        httpBodies: [],
        urlQueryParams: false,
        graphQL: { document: false, variables: false },
        genAI: { inputs: false, outputs: false },
        mcp: { inputs: false, outputs: false },
        databaseQueryData: false,
        queues: false,
        stackFrameVariables: false,
        frameContextLines: 0,
      },
      enhanceFetchErrorMessages: false,
      attachStacktrace: false,
      maxBreadcrumbs: 0,
      traceLifecycle: "static",
      tracesSampleRate: 0,
      tracePropagationTargets: [],
      beforeSendTransaction: () => null,
      beforeSendLog: () => null,
      beforeSendMetric: () => null,
      sendClientReports: false,
      debug: false,
      beforeSend: scrub,
      ...(transport ? { transport } : {}),
    };
    const client = init(options);
    // Never send through a different client if the SDK was already initialized.
    if (!client || client.getOptions().beforeSend !== scrub) return null;
    return {
      async report(routePath: unknown) {
        try {
          client.captureEvent(
            { message, tags: { route: routeLabel(routePath) } },
            {
              data: { monitor: marker },
            },
          );
          await client.flush(1_000);
        } catch {
          // Monitoring must never replace the original response or log SDK details.
        }
      },
    };
  } catch {
    return null;
  }
}

let monitoring: ReturnType<typeof createServerMonitoring> | undefined;

export function startServerMonitoring() {
  if (monitoring === undefined)
    monitoring = createServerMonitoring(process.env.SENTRY_DSN);
}

export async function reportServerError(routePath: unknown) {
  startServerMonitoring();
  await monitoring?.report(routePath);
}
