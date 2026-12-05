import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { makeAuthClient, sessionCookieName } from "./client";
import { authConfig, authPaths, type AuthLocale } from "./config";
import {
  activeCompanyCookieName,
  demoCookieName,
  emailCookieName,
  emailTokenSchema,
  hasPublicDemoSession,
  hasServerSessionCookie,
  privateCookie,
  serverAuthCookie,
  signedInDemoCookieName,
} from "./flow-policy";
import { getVerifiedUser } from "./identity";
import { readOrCreateProfile } from "./profile";

export async function authStore(writable = false) {
  const config = authConfig();
  if (!config) return null;
  const jar = await cookies();
  const client = makeAuthClient(config, {
    getAll: () => jar.getAll(),
    setAll: (changes) => {
      // The proxy handles token refresh for page renders before they read cookies.
      if (!writable) return;
      for (const { name, value, options } of changes)
        jar.set(name, value, options);
    },
  });
  return { config, client, jar };
}

export async function mayUseAuthOrigin(expected: string) {
  const request = await headers();
  return (
    request.get("origin") === expected &&
    request.get("host") === new URL(expected).host
  );
}

export async function isDemoWorkspace() {
  return hasPublicDemoSession((await cookies()).get(demoCookieName)?.value);
}

export async function requireDemoWorkspace(locale: AuthLocale) {
  if (!(await isDemoWorkspace())) redirect(authPaths(locale).login);
}

export async function forgetAuthCookies() {
  const jar = await cookies();
  const origin = (await headers()).get("origin");
  const attributes = {
    ...privateCookie(origin?.startsWith("https://") ?? false),
    maxAge: 0,
  };
  for (const { name } of jar.getAll()) {
    if (
      serverAuthCookie(name, sessionCookieName) ||
      name === activeCompanyCookieName ||
      name === demoCookieName ||
      name === signedInDemoCookieName ||
      name === emailCookieName
    )
      jar.set(name, "", attributes);
  }
}

type LoginState =
  | { state: "signed-out"; configured: boolean; pendingEmail: boolean }
  | {
      state: "signed-in";
      profileReady: boolean;
      hasAcceptedTestTerms: boolean;
    };

export async function getLoginState(locale: AuthLocale): Promise<LoginState> {
  const store = await authStore();
  if (!store)
    return { state: "signed-out", configured: false, pendingEmail: false };
  const user = hasServerSessionCookie(store.jar.getAll(), sessionCookieName)
    ? await getVerifiedUser(store.client)
    : null;
  if (!user) {
    return {
      state: "signed-out",
      configured: true,
      pendingEmail: emailTokenSchema.safeParse(
        store.jar.get(emailCookieName)?.value,
      ).success,
    };
  }
  try {
    const profile = await readOrCreateProfile(store.client, user.id, locale);
    return {
      state: "signed-in",
      profileReady: true,
      hasAcceptedTestTerms: !!profile.testTermsAcceptedAt,
    };
  } catch {
    return {
      state: "signed-in",
      profileReady: false,
      hasAcceptedTestTerms: false,
    };
  }
}
