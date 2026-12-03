import { pathToFileURL } from "node:url";

const timeoutMs = 5_000;
const redirects = new Set([301, 302, 303, 307, 308]);
const loopback = new Set(["localhost", "127.0.0.1", "[::1]"]);
const endpointPaths = [
  "/api/health",
  "/",
  "/api/twin/parse",
  "/api/twin/explain",
];

function appOrigin(raw, httpsOnly) {
  const url = new URL(raw);
  if (
    url.pathname !== "/" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.protocol !== "https:" &&
      (httpsOnly || url.protocol !== "http:" || !loopback.has(url.hostname)))
  )
    throw new Error(
      "Provide a canonical HTTPS app origin or a local loopback HTTP origin.",
    );
  return url.origin;
}

async function exactJson(response, key, expected) {
  if (!response.headers.get("content-type")?.startsWith("application/json")) {
    await response.body?.cancel();
    return false;
  }
  let body;
  try {
    body = await response.json();
  } catch {
    return false;
  }
  return (
    body !== null &&
    typeof body === "object" &&
    !Array.isArray(body) &&
    Object.keys(body).length === 1 &&
    Object.hasOwn(body, key) &&
    body[key] === expected
  );
}

async function inspectMain(origin, request) {
  // The public landing page is the new entry. Accept the previous sign-in
  // route as well so the hosted probe works during a deployment or rollback.
  // Never forward any request across origins or to an unapproved destination.
  let path = "/";
  for (let hop = 0; hop < 3; hop++) {
    const response = await request(path);
    const type = response.headers.get("content-type");
    await response.body?.cancel();
    if (
      (path === "/ar/welcome" || path === "/ar/login") &&
      response.status === 200 &&
      type?.startsWith("text/html")
    )
      return { status: response.status, ok: true };
    const location = response.headers.get("location");
    if (!location || !redirects.has(response.status))
      return { status: response.status, ok: false };
    const target = URL.parse(location, origin);
    if (
      !target ||
      target.origin !== origin ||
      target.search ||
      target.hash ||
      target.username ||
      target.password ||
      !(
        (path === "/" && target.pathname === "/ar") ||
        ((path === "/" || path === "/ar") &&
          (target.pathname === "/ar/welcome" ||
            target.pathname === "/ar/login"))
      )
    )
      return { status: response.status, ok: false };
    path = target.pathname;
  }
  return { status: 0, ok: false };
}

async function measure(route, inspect) {
  const started = performance.now();
  let result;
  try {
    result = await inspect();
  } catch {
    // Do not print URLs, header/body details, or exception contents.
    result = { status: 0, ok: false };
  }
  return {
    route,
    ...result,
    durationMs: Math.round(performance.now() - started),
  };
}

export async function probeUptime(
  rawOrigin,
  { httpsOnly = false, fetcher = fetch } = {},
) {
  const origin = appOrigin(rawOrigin, httpsOnly);
  return Promise.all(
    endpointPaths.map((route) =>
      measure(route, async () => {
        const signal = AbortSignal.timeout(timeoutMs);
        const request = (path, init) =>
          fetcher(new URL(path, origin), {
            ...init,
            redirect: "manual",
            cache: "no-store",
            credentials: "omit",
            signal,
          });
        if (route === "/") return inspectMain(origin, request);
        if (route === "/api/health") {
          const response = await request(route, {
            headers: { accept: "application/json" },
          });
          const ok =
            response.status === 200 &&
            (await exactJson(response, "status", "ok"));
          if (!response.bodyUsed) await response.body?.cancel();
          return { status: response.status, ok };
        }
        // No cookies, login, demo marker, company data, or provider invocation.
        const response = await request(route, {
          method: "POST",
          headers: {
            accept: "application/json",
            "content-type": "application/json",
          },
          body: "{}",
        });
        const ok =
          response.status === 401 &&
          (await exactJson(response, "error", "auth_required"));
        if (!response.bodyUsed) await response.body?.cancel();
        return { status: response.status, ok };
      }),
    ),
  );
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  try {
    const results = await probeUptime(process.env.FINTWIN_UPTIME_ORIGIN, {
      httpsOnly: process.argv.includes("--https-only"),
    });
    for (const { route, status, durationMs } of results)
      console.log(JSON.stringify({ route, status, durationMs }));
    if (results.some(({ ok }) => !ok)) process.exitCode = 1;
  } catch {
    console.error("Set FINTWIN_UPTIME_ORIGIN to a valid app origin.");
    process.exitCode = 1;
  }
}
