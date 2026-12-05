"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sessionCookieName } from "@/modules/auth/client";
import { acceptedCompanySession } from "@/modules/auth/company-session";
import {
  authPaths,
  parseAuthLocale,
  type AuthLocale,
} from "@/modules/auth/config";
import {
  parseSignInCredentials,
  parseSignUpCredentials,
} from "@/modules/auth/credentials";
import {
  demoCookieName,
  demoCookieValue,
  emailCookieName,
  emailTokenSchema,
  hasServerSessionCookie,
  isPublicDemoEnabled,
  privateCookie,
  signedInDemoCookieName,
} from "@/modules/auth/flow-policy";
import { getVerifiedUser } from "@/modules/auth/identity";
import {
  authStore,
  forgetAuthCookies,
  mayUseAuthOrigin,
} from "@/modules/auth/next-server";
import {
  readOrCreateProfile,
  recordTestTermsAcceptance,
  saveProfileLocale,
} from "@/modules/auth/profile";

type Status =
  | "signed-out"
  | "verify-email"
  | "invalid-email"
  | "invalid-password"
  | "password-mismatch"
  | "invalid-credentials"
  | "signup-error"
  | "auth-error"
  | "profile-error"
  | "invalid-terms"
  | "wrong-origin";

function keepLocale(locale: unknown): AuthLocale {
  return parseAuthLocale(locale) ?? "ar";
}

function finish(locale: AuthLocale, status?: Status, mode?: "signup"): never {
  const query = new URLSearchParams();
  if (mode === "signup") query.set("mode", "signup");
  if (status) query.set("status", status);
  redirect(`${authPaths(locale).login}${query.size ? `?${query}` : ""}`);
}

async function writableAuth(locale: AuthLocale, mode?: "signup") {
  const store = await authStore(true);
  if (!store) finish(locale, "auth-error", mode);
  if (!(await mayUseAuthOrigin(store.config.appOrigin)))
    finish(locale, "wrong-origin", mode);
  return store;
}

type AuthStore = NonNullable<Awaited<ReturnType<typeof authStore>>>;

function clearPreSessionState({ config, jar }: AuthStore) {
  const expired = {
    ...privateCookie(new URL(config.appOrigin).protocol === "https:"),
    maxAge: 0,
  };
  jar.set(demoCookieName, "", expired);
  jar.set(signedInDemoCookieName, "", expired);
  jar.set(emailCookieName, "", expired);
}

export async function signInWithPassword(
  rawLocale: AuthLocale,
  form: FormData,
) {
  const locale = keepLocale(rawLocale);
  const credentials = parseSignInCredentials(form);
  if (!credentials.success) finish(locale, credentials.status);
  const store = await writableAuth(locale);
  if (await getVerifiedUser(store.client)) finish(locale);

  let status: Status | undefined;
  try {
    const { data, error } = await store.client.auth.signInWithPassword({
      email: credentials.email,
      password: credentials.password,
    });
    if (error || !data.session) status = "invalid-credentials";
  } catch {
    status = "auth-error";
  }
  if (!status) clearPreSessionState(store);
  finish(locale, status);
}

export async function signUpWithPassword(
  rawLocale: AuthLocale,
  form: FormData,
) {
  const locale = keepLocale(rawLocale);
  const credentials = parseSignUpCredentials(form);
  if (!credentials.success) finish(locale, credentials.status, "signup");
  const store = await writableAuth(locale, "signup");
  if (await getVerifiedUser(store.client)) finish(locale);

  const emailRedirectTo = new URL(
    authPaths(locale).callback,
    store.config.appOrigin,
  ).href;
  let status: Status = "signup-error";
  let signedIn = false;
  try {
    const { data, error } = await store.client.auth.signUp({
      email: credentials.email,
      password: credentials.password,
      options: { emailRedirectTo },
    });
    // Only a successful signup without a session can need email confirmation.
    // All explicit signup failures share a message, including existing accounts.
    if (!error) status = "verify-email";
    signedIn = !error && !!data.session;
  } catch {
    // Never render or log provider details, email addresses or passwords.
  }
  if (signedIn) {
    clearPreSessionState(store);
    finish(locale);
  }
  finish(locale, status, "signup");
}

export async function confirmEmail(rawLocale: AuthLocale) {
  const locale = keepLocale(rawLocale);
  const { config, client, jar } = await writableAuth(locale);
  if (await getVerifiedUser(client)) finish(locale);
  const token = emailTokenSchema.safeParse(jar.get(emailCookieName)?.value);
  if (!token.success) finish(locale, "auth-error");
  const attributes = {
    ...privateCookie(new URL(config.appOrigin).protocol === "https:"),
    maxAge: 0,
  };
  jar.set(emailCookieName, "", attributes);
  let signedIn = false;
  try {
    const result = await client.auth.verifyOtp({
      token_hash: token.data,
      type: "email",
    });
    signedIn = !result.error && !!result.data.session;
  } catch {
    // The auth error is always localized and generic.
  }
  if (signedIn) {
    jar.set(signedInDemoCookieName, "", attributes);
    jar.set(demoCookieName, "", attributes);
  }
  finish(locale, signedIn ? undefined : "auth-error");
}

async function endLocalSession() {
  const jar = await cookies();
  const store = hasServerSessionCookie(jar.getAll(), sessionCookieName)
    ? await authStore(true)
    : null;
  if (store && (await mayUseAuthOrigin(store.config.appOrigin))) {
    try {
      await store.client.auth.signOut({ scope: "local" });
    } catch {
      // Clear this browser's credentials even if Supabase is unreachable.
    }
  }
  await forgetAuthCookies();
}

export async function signOut(rawLocale: AuthLocale) {
  const locale = keepLocale(rawLocale);
  await endLocalSession();
  revalidatePath(authPaths(locale).login);
  finish(locale, "signed-out");
}

export async function tryDemo(rawLocale: AuthLocale) {
  const locale = keepLocale(rawLocale);
  if (!isPublicDemoEnabled()) finish(locale);
  await endLocalSession();
  const origin = (await headers()).get("origin");
  (await cookies()).set(
    demoCookieName,
    demoCookieValue,
    privateCookie(origin?.startsWith("https://") ?? false),
  );
  redirect(authPaths(locale).dashboard);
}

async function chooseAccountWorkspace(locale: AuthLocale) {
  try {
    const session = await acceptedCompanySession(locale, true);
    if (session) return session;
  } catch {
    // Report only the localized, generic Auth status.
  }
  finish(locale, "auth-error");
}

export async function startSignedInDemo(rawLocale: AuthLocale) {
  const locale = keepLocale(rawLocale);
  const { config, jar, profile } = await chooseAccountWorkspace(locale);
  const attributes = privateCookie(
    new URL(config.appOrigin).protocol === "https:",
  );
  jar.set(demoCookieName, "", { ...attributes, maxAge: 0 });
  jar.set(signedInDemoCookieName, profile.userId, attributes);
  redirect(authPaths(locale).data);
}

export async function continueToCompany(rawLocale: AuthLocale) {
  const locale = keepLocale(rawLocale);
  const { config, jar } = await chooseAccountWorkspace(locale);
  const attributes = {
    ...privateCookie(new URL(config.appOrigin).protocol === "https:"),
    maxAge: 0,
  };
  jar.set(demoCookieName, "", attributes);
  jar.set(signedInDemoCookieName, "", attributes);
  redirect(authPaths(locale).onboarding);
}

export async function acceptTestTerms(rawLocale: AuthLocale, form: FormData) {
  const locale = keepLocale(rawLocale);
  const { client } = await writableAuth(locale);
  const user = await getVerifiedUser(client);
  if (!user) finish(locale, "auth-error");
  if (!z.tuple([z.literal("yes")]).safeParse(form.getAll("accepted")).success)
    finish(locale, "invalid-terms");
  try {
    await readOrCreateProfile(client, user.id, locale);
    await recordTestTermsAcceptance(client, user.id);
  } catch {
    finish(locale, "profile-error");
  }
  // The profile update is outside Next's cache. Refresh the current account
  // page so a same-page server action cannot leave the old consent form visible.
  revalidatePath(authPaths(locale).login);
  finish(locale);
}

export async function changeLoginLocale(
  rawLocale: AuthLocale,
  requestedMode?: "signup",
) {
  const locale = keepLocale(rawLocale);
  const store = await authStore(true);
  if (store && (await mayUseAuthOrigin(store.config.appOrigin))) {
    const user = await getVerifiedUser(store.client);
    if (user) {
      try {
        await readOrCreateProfile(store.client, user.id, locale);
        await saveProfileLocale(store.client, user.id, locale);
      } catch {
        finish(locale, "profile-error");
      }
    }
  }
  finish(locale, undefined, requestedMode);
}
