import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  demoCookieName,
  demoCookieValue,
  signedInDemoCookieName,
} from "./flow-policy";
import { forgetAuthCookies, isDemoWorkspace } from "./next-server";

const fake = vi.hoisted(() => ({ get: vi.fn(), getAll: vi.fn(), set: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => fake,
  headers: async () => new Headers({ origin: "https://app.example.invalid" }),
}));

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("VERCEL_ENV", undefined);
});
afterEach(() => vi.unstubAllEnvs());

it("applies the hosted policy independently of the routing proxy", async () => {
  fake.get.mockImplementation((name: string) =>
    name === demoCookieName ? { value: demoCookieValue } : undefined,
  );
  await expect(isDemoWorkspace()).resolves.toBe(true);
  vi.stubEnv("VERCEL_ENV", "production");
  await expect(isDemoWorkspace()).resolves.toBe(false);
});

it("expires the account demo marker without clearing unrelated preferences", async () => {
  const theme = "ft-workspace-theme";
  fake.getAll.mockReturnValue([
    { name: signedInDemoCookieName },
    { name: demoCookieName },
    { name: theme },
  ]);
  await forgetAuthCookies();
  expect(fake.set).toHaveBeenCalledWith(signedInDemoCookieName, "", {
    maxAge: 0,
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
  });
  expect(fake.set).toHaveBeenCalledTimes(2);
});
