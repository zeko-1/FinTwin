import { describe, expect, it } from "vitest";
import { authConfig, deploymentSupabaseUrl } from "./config";

const preview = "https://preview-db.example.invalid";
const production = "https://production-db.example.invalid";
const env = {
  VERCEL: "1",
  VERCEL_ENV: "preview",
  AUTH_APP_ORIGIN: "https://app.example.invalid",
  SUPABASE_PREVIEW_URL: preview,
  SUPABASE_PRODUCTION_URL: production,
  NEXT_PUBLIC_SUPABASE_URL: preview,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_test_key",
};

describe("deployed database boundaries", () => {
  it("permits each listed HTTPS project only for its deployment environment", () => {
    expect(authConfig(env)?.supabaseUrl).toBe(preview);
    expect(
      authConfig({
        ...env,
        VERCEL_ENV: "production",
        NEXT_PUBLIC_SUPABASE_URL: production,
      })?.supabaseUrl,
    ).toBe(production);
    expect(authConfig({ ...env, VERCEL_ENV: "production" })).toBeNull();
    const badPreview = { ...env, NEXT_PUBLIC_SUPABASE_URL: production };
    expect(authConfig(badPreview)).toBeNull();
    expect(deploymentSupabaseUrl(badPreview)).toBeNull();
  });

  it("fails closed for duplicate, missing, insecure or unknown configuration", () => {
    for (const changed of [
      { ...env, SUPABASE_PRODUCTION_URL: preview },
      { ...env, SUPABASE_PREVIEW_URL: "" },
      {
        ...env,
        SUPABASE_PREVIEW_URL: "http://127.0.0.1:54321",
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      },
      { ...env, VERCEL_ENV: undefined },
    ])
      expect(authConfig(changed)).toBeNull();
  });

  it("keeps an explicitly configured local workspace independent from hosting", () => {
    expect(
      authConfig({
        AUTH_APP_ORIGIN: "http://127.0.0.1:3031",
        NEXT_PUBLIC_SUPABASE_URL: preview,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      })?.supabaseUrl,
    ).toBe(preview);
  });
});
