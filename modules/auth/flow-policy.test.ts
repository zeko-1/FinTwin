import { describe, expect, it } from "vitest";
import { isPublicDemoEnabled } from "./flow-policy";

describe("public demo deployment policy", () => {
  it.each([
    [{}, true],
    [{ VERCEL: "1", VERCEL_ENV: "development" }, true],
    [{ VERCEL_ENV: "preview" }, false],
    [{ VERCEL_ENV: "production" }, false],
    [{ VERCEL: "1" }, false],
    [{ VERCEL: "1", VERCEL_ENV: "unknown" }, false],
  ] as const)("checks deployment markers %j", (env, expected) => {
    expect(isPublicDemoEnabled(env)).toBe(expected);
  });
});
