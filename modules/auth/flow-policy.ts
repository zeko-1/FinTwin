import { z } from "zod";

export const demoCookieName = "fintwin-demo";
export const signedInDemoCookieName = "fintwin-account-demo";
export const activeCompanyCookieName = "fintwin-company";
export const demoCookieValue = "fictional-v1";
export const emailCookieName = "fintwin-email-confirmation";
export const emailTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{20,256}$/u);
const pkceCodeSchema = z.string().regex(/^[A-Za-z0-9_-]{1,512}$/u);

export function isPublicDemoEnabled(
  env: Readonly<Record<string, string | undefined>> = process.env,
) {
  const stage = env.VERCEL_ENV;
  // The local demo marker is public, so it cannot grant access to a hosted app.
  return (
    stage !== "preview" &&
    stage !== "production" &&
    (env.VERCEL !== "1" || stage === "development")
  );
}

export function hasPublicDemoSession(value: string | undefined) {
  return isPublicDemoEnabled() && value === demoCookieValue;
}

type Callback =
  | { kind: "code"; code: string }
  | { kind: "email"; tokenHash: string }
  | { kind: "invalid" };

export function authCallback(query: URLSearchParams): Callback | null {
  if (query.has("error") || query.has("error_code")) return { kind: "invalid" };
  const codes = query.getAll("code");
  const hashes = query.getAll("token_hash");
  const types = query.getAll("type");
  if (codes.length === 0 && hashes.length === 0 && types.length === 0)
    return null;
  if (codes.length === 1 && hashes.length === 0 && types.length === 0) {
    // Supabase's default signup confirmation can return a PKCE authorization code.
    const parsed = pkceCodeSchema.safeParse(codes[0]);
    if (parsed.success) return { kind: "code", code: parsed.data };
  }
  if (
    hashes.length === 1 &&
    codes.length === 0 &&
    types.length === 1 &&
    types[0] === "email"
  ) {
    const parsed = emailTokenSchema.safeParse(hashes[0]);
    if (parsed.success) return { kind: "email", tokenHash: parsed.data };
  }
  return { kind: "invalid" };
}

export function demoWorkspacePath(path: string) {
  return /^\/(?:ar|en)\/(?:data|dashboard|lab|decisions(?:\/print)?)\/?$/u.test(
    path,
  );
}

export function privateCookie(secure: boolean) {
  return { path: "/", httpOnly: true, secure, sameSite: "lax" as const };
}

export function serverAuthCookie(name: string, base: string) {
  const suffix = name.startsWith(base) ? name.slice(base.length) : "invalid";
  return /^(?:-code-verifier)?(?:\.\d+)?$/u.test(suffix);
}

export function hasServerSessionCookie(
  cookies: readonly { name: string; value: string }[],
  base: string,
) {
  return cookies.some(
    ({ name, value }) =>
      Boolean(value) &&
      serverAuthCookie(name, base) &&
      !name.startsWith(`${base}-code-verifier`),
  );
}
