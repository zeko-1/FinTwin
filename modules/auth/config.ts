import { Buffer } from "node:buffer";
import { z } from "zod";

const defaultAppOrigin = "http://127.0.0.1:3031";
const locales = z.enum(["ar", "en"]);
const dnsLabel = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";
const dnsName = new RegExp(`^${dnsLabel}(?:\\.${dnsLabel})*$`);
const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
const anonClaims = z.object({ role: z.literal("anon") });

export type AuthLocale = z.infer<typeof locales>;

export type AuthConfig = {
  supabaseUrl: string;
  publicKey: string;
  appOrigin: string;
};

function canonicalOrigin(value: string | undefined): string | null {
  const url = value && URL.parse(value);
  if (!url || (value !== url.origin && value !== `${url.origin}/`)) return null;

  const loopback = loopbackHosts.has(url.hostname);
  if (url.protocol === "http:") return loopback ? url.origin : null;
  if (
    url.protocol === "https:" &&
    (loopback || (url.hostname.length <= 253 && dnsName.test(url.hostname)))
  )
    return url.origin;
  return null;
}

function isHostedStage(stage: string | undefined) {
  return stage === "preview" || stage === "production";
}

function hostedHttpsOrigin(origin: string | null): origin is string {
  if (!origin) return false;
  const { protocol, hostname } = new URL(origin);
  return (
    protocol === "https:" &&
    !loopbackHosts.has(hostname) &&
    !hostname.endsWith(".localhost") &&
    !/^127(?:\.\d{1,3}){3}$/u.test(hostname)
  );
}

function publicApiKey(value: string | undefined): value is string {
  if (!value || value.length > 4096) return false;
  if (/^sb_publishable_[A-Za-z0-9_-]+$/u.test(value)) return true;
  const legacy = /^[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+$/u.exec(
    value,
  );
  if (!legacy) return false;
  try {
    const claims: unknown = JSON.parse(
      Buffer.from(legacy[1], "base64url").toString("utf8"),
    );
    return anonClaims.safeParse(claims).success;
  } catch {
    return false;
  }
}

export function deploymentSupabaseUrl(
  env: Readonly<Record<string, string | undefined>> = process.env,
) {
  const supabaseUrl = canonicalOrigin(env.NEXT_PUBLIC_SUPABASE_URL);
  const stage = env.VERCEL_ENV;
  if (isHostedStage(stage)) {
    const preview = canonicalOrigin(env.SUPABASE_PREVIEW_URL);
    const production = canonicalOrigin(env.SUPABASE_PRODUCTION_URL);
    if (!hostedHttpsOrigin(preview)) return null;
    // A workshop preview can be the first and only deployment. Once a
    // production origin exists, still reject invalid or shared markers.
    if (stage === "production" || env.SUPABASE_PRODUCTION_URL !== undefined) {
      if (!hostedHttpsOrigin(production) || production === preview) return null;
    }
    if (supabaseUrl !== (stage === "preview" ? preview : production))
      return null;
  } else if (env.VERCEL === "1" && stage !== "development") {
    // An unlabelled hosted runtime must not use an unverified project.
    return null;
  }
  return supabaseUrl;
}

export function authConfig(
  env: Readonly<Record<string, string | undefined>> = process.env,
): AuthConfig | null {
  const supabaseUrl = deploymentSupabaseUrl(env);
  const publicKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const isHosted = isHostedStage(env.VERCEL_ENV);
  const appOrigin = canonicalOrigin(
    env.AUTH_APP_ORIGIN || (isHosted ? undefined : defaultAppOrigin),
  );
  if (
    !supabaseUrl ||
    !appOrigin ||
    (isHosted && !hostedHttpsOrigin(appOrigin)) ||
    !publicApiKey(publicKey)
  )
    return null;
  return { supabaseUrl, publicKey, appOrigin };
}

export function parseAuthLocale(value: unknown): AuthLocale | null {
  return locales.safeParse(value).data ?? null;
}

export function authPaths(locale: AuthLocale) {
  const home = `/${locale}`;
  const login = `${home}/login`;
  return {
    home,
    login,
    callback: login,
    onboarding: `${home}/onboarding`,
    data: `${home}/data`,
    dashboard: `${home}/dashboard`,
    lab: `${home}/lab`,
    decisions: `${home}/decisions`,
    printDecision: `${home}/decisions/print`,
    settings: `${home}/settings`,
    invite: `${home}/settings/invite`,
  };
}
