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

  it("allows a workshop preview before a production project exists", () => {
    const previewOnly = { ...env, SUPABASE_PRODUCTION_URL: undefined };
    expect(authConfig(previewOnly)?.supabaseUrl).toBe(preview);
    expect(
      authConfig({ ...previewOnly, SUPABASE_PREVIEW_URL: undefined }),
    ).toBeNull();
    expect(
      authConfig({ ...previewOnly, NEXT_PUBLIC_SUPABASE_URL: production }),
    ).toBeNull();
    expect(
      authConfig({
        ...previewOnly,
        VERCEL_ENV: "production",
        NEXT_PUBLIC_SUPABASE_URL: production,
      }),
    ).toBeNull();
    expect(
      authConfig({ ...previewOnly, SUPABASE_PRODUCTION_URL: "" }),
    ).toBeNull();
  });

  it.each(["preview", "production"])(
    "requires an explicitly configured non-loopback HTTPS app origin in %s",
    (stage) => {
      const setup = {
        ...env,
        VERCEL_ENV: stage,
        NEXT_PUBLIC_SUPABASE_URL: stage === "preview" ? preview : production,
      };
      for (const origin of [
        undefined,
        "",
        "http://127.0.0.1:3031",
        "https://localhost:3031",
        "https://app.localhost:3031",
        "https://127.0.0.1:3031",
        "https://127.0.0.2:3031",
        "https://[::1]:3031",
        "https://app.example.invalid/login",
      ])
        expect(authConfig({ ...setup, AUTH_APP_ORIGIN: origin })).toBeNull();
      expect(authConfig(setup)?.appOrigin).toBe(env.AUTH_APP_ORIGIN);
    },
  );

  it("rejects hosted project markers that point to HTTPS loopback URLs", () => {
    const local = "https://localhost:54321";
    const badPreview = {
      ...env,
      SUPABASE_PREVIEW_URL: local,
      NEXT_PUBLIC_SUPABASE_URL: local,
    };
    expect(authConfig(badPreview)).toBeNull();
    expect(deploymentSupabaseUrl(badPreview)).toBeNull();
    expect(
      deploymentSupabaseUrl({ ...env, SUPABASE_PRODUCTION_URL: local }),
    ).toBeNull();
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

  it("keeps the loopback app default for local or Vercel development", () => {
    for (const stage of [undefined, "development"]) {
      expect(
        authConfig({
          VERCEL: stage ? "1" : undefined,
          VERCEL_ENV: stage,
          NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
          NEXT_PUBLIC_SUPABASE_ANON_KEY: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
        })?.appOrigin,
      ).toBe("http://127.0.0.1:3031");
    }
  });
});
