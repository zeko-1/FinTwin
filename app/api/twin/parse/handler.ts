import { isIP } from "node:net";
import {
  twinRequestSchema,
  validateTwinCall,
  type TwinErrorCode,
  type TwinRequest,
} from "@/modules/twin/parse-contract";

const MAX_BYTES = 16 * 1024;
const TIMEOUT_MS = 8_000;
const WINDOW_MS = 60_000;
const MAX_CALLS = 6;
const MAX_BUCKETS = 2048;
type Model = (
  input: TwinRequest,
  signal: AbortSignal,
) => Promise<readonly { name?: string; args?: unknown }[] | undefined>;

function json(body: unknown, status = 200, extra?: Record<string, string>) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", ...extra },
  });
}

function failure(
  code: TwinErrorCode,
  status: number,
  extra?: Record<string, string>,
) {
  return json({ error: code }, status, extra);
}

function sameOrigin(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const url = new URL(request.url);
  // Next's Node adapter can use localhost internally even for a request sent
  // to 127.0.0.1. The HTTP Host is the origin the browser actually connected to.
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
  let total = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) throw new RangeError();
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}

export function createTwinHandler(
  getModel: () => Model | null,
  onVercel = false,
) {
  const buckets = new Map<string, { until: number; used: number }>();
  let sweepAt = 0;
  function throttle(request: Request) {
    // Only trust the address inserted by the known deployment proxy. Local or
    // unidentifiable requests share a bucket rather than trusting spoofable headers.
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

  return async (request: Request) => {
    if (request.method !== "POST")
      return failure("bad_request", 405, { Allow: "POST" });
    if (!sameOrigin(request)) return failure("bad_request", 403);
    if (
      request.headers
        .get("content-type")
        ?.split(";")[0]
        .trim()
        .toLowerCase() !== "application/json"
    )
      return failure("bad_request", 415);
    const wait = throttle(request);
    if (wait) return failure("limited", 429, { "Retry-After": String(wait) });

    let body: unknown;
    try {
      body = await readBounded(request);
    } catch (error) {
      return failure("bad_request", error instanceof RangeError ? 413 : 400);
    }
    const input = twinRequestSchema.safeParse(body);
    if (!input.success) return failure("bad_request", 400);
    const runModel = getModel();
    if (!runModel) return failure("unavailable", 503);

    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, request.signal]);
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const deadline = new Promise<never>((_, reject) => {
        timeout = setTimeout(() => {
          controller.abort();
          reject(new Error("timeout"));
        }, TIMEOUT_MS);
      });
      const calls = await Promise.race([
        runModel(input.data, signal),
        deadline,
      ]);
      const result = validateTwinCall(calls, input.data.items);
      if (!result) return failure("invalid_response", 502);
      if (input.data.clarification && result.kind === "clarification")
        return failure("needs_manual", 422);
      return json(result);
    } catch {
      return controller.signal.aborted
        ? failure("timeout", 504)
        : failure("unavailable", 503);
    } finally {
      if (timeout) clearTimeout(timeout);
    }
  };
}
