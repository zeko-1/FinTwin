import { isIP } from "node:net";
import type { TwinAccess } from "@/modules/auth/twin-access";

const MAX_BYTES = 16 * 1024;
const BODY_TIMEOUT_MS = 4_000;
const TIMEOUT_MS = 8_000;
const WINDOW_MS = 60_000;
const MAX_CALLS = 6;
const MAX_BUCKETS = 2048;

class TwinBodyTimeout extends Error {}

export type TwinAuthorize = (request: Request) => Promise<TwinAccess>;
type Authorized = Exclude<TwinAccess, { error: string }>;

const accessErrors = {
  auth_required: 401,
  notice_required: 403,
  bad_request: 403,
  unavailable: 503,
} as const;

export function twinJson(
  body: unknown,
  status = 200,
  extra?: Record<string, string>,
) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", ...extra },
  });
}

function sameOrigin(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const url = new URL(request.url);
  // Next can use localhost internally even when the browser reached 127.0.0.1.
  const host = request.headers.get("host");
  if (!host) return origin === url.origin;
  if (/[\\/?#@,\s]/u.test(host)) return false;
  try {
    return origin === new URL(`${url.protocol}//${host}`).origin;
  } catch {
    return false;
  }
}

async function readBounded(request: Request): Promise<unknown> {
  const declared = request.headers.get("content-length");
  if (
    declared !== null &&
    (!/^\d+$/u.test(declared) || Number(declared) > MAX_BYTES)
  )
    throw new RangeError();
  if (!request.body) throw new SyntaxError();
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let expired = false;
  const cancel = () => {
    void reader.cancel().catch(() => {});
  };
  const timeout = setTimeout(() => {
    expired = true;
    // Cancelling resolves a pending read without waiting for the transport.
    cancel();
  }, BODY_TIMEOUT_MS);
  let total = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (expired) throw new TwinBodyTimeout();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) throw new RangeError();
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch (error) {
    if (!expired) cancel();
    throw error;
  } finally {
    clearTimeout(timeout);
    reader.releaseLock();
  }
}

export function createTwinRequestPolicy(
  onVercel: boolean,
  authorize?: TwinAuthorize,
) {
  const buckets = new Map<string, { until: number; used: number }>();
  let sweepAt = 0;

  function throttle(request: Request) {
    // Only use IP metadata inserted by the trusted deployment proxy.
    const header = onVercel
      ? request.headers.get("x-vercel-forwarded-for")
      : null;
    const address = header?.split(",")[0].trim();
    const key = address && isIP(address) ? address : "unknown";
    const now = Date.now();
    if (now >= sweepAt) {
      for (const [ip, bucket] of buckets)
        if (bucket.until <= now) buckets.delete(ip);
      sweepAt = now + WINDOW_MS;
    }
    const bucket = buckets.get(key);
    if (bucket && bucket.until > now) {
      if (bucket.used >= MAX_CALLS)
        return Math.ceil((bucket.until - now) / 1000);
      bucket.used++;
      return 0;
    }
    if (!bucket && buckets.size >= MAX_BUCKETS) return 60;
    buckets.set(key, { until: now + WINDOW_MS, used: 1 });
    return 0;
  }

  return async function read(
    request: Request,
  ): Promise<{ body: unknown; access: Authorized } | { response: Response }> {
    const reject = (status: number, extra?: Record<string, string>) => ({
      response: twinJson({ error: "bad_request" }, status, extra),
    });
    if (request.method !== "POST") return reject(405, { Allow: "POST" });
    if (!sameOrigin(request)) return reject(403);
    if (
      request.headers
        .get("content-type")
        ?.split(";")[0]
        .trim()
        .toLowerCase() !== "application/json"
    )
      return reject(415);
    let access: TwinAccess;
    try {
      access = authorize ? await authorize(request) : { mode: "demo" };
    } catch {
      access = { error: "unavailable" };
    }
    if ("error" in access)
      return {
        response: twinJson({ error: access.error }, accessErrors[access.error]),
      };
    if (access.mode === "demo") {
      const wait = throttle(request);
      if (wait)
        return {
          response: twinJson({ error: "limited" }, 429, {
            "Retry-After": String(wait),
          }),
        };
    }
    try {
      return { body: await readBounded(request), access };
    } catch (error) {
      return reject(
        error instanceof TwinBodyTimeout
          ? 408
          : error instanceof RangeError
            ? 413
            : 400,
      );
    }
  };
}

export async function twinQuotaResponse(access: Authorized) {
  if (access.mode === "demo") return null;
  try {
    const quota = await access.consumeQuota();
    if (quota === "allowed") return null;
    if (quota === "limited") {
      // The database counts each user's calls by UTC day.
      const now = new Date();
      const until = Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate() + 1,
      );
      return twinJson({ error: "quota" }, 429, {
        "Retry-After": String(Math.ceil((until - now.getTime()) / 1_000)),
      });
    }
  } catch {
    // Authorization errors never expose provider/SQL responses.
  }
  return twinJson({ error: "unavailable" }, 503);
}

export class TwinTimeout extends Error {}

export async function withTwinDeadline<T>(
  client: AbortSignal,
  operation: (signal: AbortSignal) => Promise<T>,
) {
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, client]);
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const deadline = new Promise<never>((_, reject) => {
      timeout = setTimeout(() => {
        controller.abort();
        reject(new TwinTimeout());
      }, TIMEOUT_MS);
    });
    return await Promise.race([operation(signal), deadline]);
  } catch (error) {
    if (controller.signal.aborted) throw new TwinTimeout();
    throw error;
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}
