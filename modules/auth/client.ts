import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import type { AuthConfig } from "./config";

export type AuthCookies = Required<
  Pick<CookieMethodsServer, "getAll" | "setAll">
>;
export type AuthCookieUpdate = Parameters<AuthCookies["setAll"]>[0][number];
export const sessionCookieName = "fintwin-session";

export function makeAuthClient(config: AuthConfig, cookies: AuthCookies) {
  return createServerClient(config.supabaseUrl, config.publicKey, {
    cookieOptions: {
      name: sessionCookieName,
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: config.appOrigin.startsWith("https://"),
    },
    // The response adapter receives both cookie updates and cache headers.
    cookies,
  });
}
