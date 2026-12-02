import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/app/locales";
import { authPaths } from "@/modules/auth/config";
import { getLoginState } from "@/modules/auth/next-server";
import {
  acceptTestTerms,
  confirmEmail,
  signInWithPassword,
  signOut,
  signUpWithPassword,
  tryDemo,
} from "./actions";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    mode?: string | string[];
    status?: string | string[];
  }>;
};

const statusKeys = {
  "verify-email": "status.verifyEmail",
  "signed-out": "status.signedOut",
  "account-deleted": "status.accountDeleted",
  "signup-error": "status.signupError",
  "invalid-email": "status.invalidEmail",
  "invalid-password": "status.invalidPassword",
  "password-mismatch": "status.passwordMismatch",
  "invalid-credentials": "status.invalidCredentials",
  "auth-error": "status.authError",
  "profile-error": "status.profileError",
  "invalid-terms": "status.invalidTerms",
  "wrong-origin": "status.wrongOrigin",
} as const;

const panel = "rounded-2xl border border-soil/40 bg-surface p-6 sm:p-8";
const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soil";
const button = `inline-flex min-h-11 items-center justify-center rounded-lg border border-soil/75 py-2 ps-4 pe-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60 ${focus}`;
const primary = `${button} bg-accent hover:bg-[#b7c9dc]`;
const secondary = `${button} bg-[#ddcbba] hover:bg-[#e9dac8]`;
const input = `min-h-11 w-full min-w-0 rounded-lg border border-[#6f5749] bg-[#e1d2c3] py-2 ps-3 pe-3 text-base disabled:opacity-60 ${focus}`;

// Public display values for the fictional workspace, not account credentials.
const demoAccess = {
  email: "demo@fintwin.example",
  password: "FinTwin-Demo",
} as const;

function loginStatus(
  value: string | string[] | undefined,
  signedIn: boolean,
): keyof typeof statusKeys | undefined {
  if ((value === "signed-out" || value === "account-deleted") && signedIn)
    return undefined;
  return typeof value === "string" && Object.hasOwn(statusKeys, value)
    ? (value as keyof typeof statusKeys)
    : undefined;
}

export async function generateMetadata({
  params,
}: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "auth" });
  return { title: t("title") };
}

export default async function LoginPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const [t, onboarding, account, query] = await Promise.all([
    getTranslations("auth"),
    getTranslations("onboarding"),
    getLoginState(locale),
    searchParams,
  ]);
  const signedIn = account.state === "signed-in";
  const pendingEmail = !signedIn && account.pendingEmail;
  const signingUp = query.mode === "signup";
  const status =
    loginStatus(query.status, signedIn) ??
    (signedIn && !account.profileReady ? "profile-error" : undefined);
  const informationalStatus =
    status === "verify-email" ||
    status === "signed-out" ||
    status === "account-deleted";
  const emailError =
    status === "invalid-email" || status === "invalid-credentials";
  const passwordError =
    status === "invalid-password" || status === "invalid-credentials";
  const passwordMismatch = status === "password-mismatch";

  return (
    <main className="site-width py-8 ps-5 pe-5 sm:py-12 sm:ps-8 sm:pe-8">
      <div
        className={`grid items-start gap-4 ${signedIn ? "max-w-2xl" : "md:grid-cols-5"}`}
      >
        <section
          className={`${panel} ${signedIn ? "" : "md:col-span-3"}`}
          aria-labelledby="auth-title"
        >
          <h1
            id="auth-title"
            className="text-2xl font-bold leading-relaxed sm:text-3xl"
          >
            {t(
              signedIn
                ? "signedIn"
                : pendingEmail
                  ? "confirmEmailTitle"
                  : signingUp
                    ? "signUpTitle"
                    : "title",
            )}
          </h1>
          {!signedIn && (
            <p className="mt-2 text-sm leading-loose text-soil">
              {t(
                pendingEmail
                  ? "confirmEmailDescription"
                  : signingUp
                    ? "signUpIntro"
                    : "intro",
              )}
            </p>
          )}
          {status && (
            <p
              id="auth-feedback"
              role={informationalStatus ? "status" : "alert"}
              className={`mt-4 rounded-lg border p-3 text-sm leading-relaxed ${informationalStatus ? "border-soil/60 bg-[#c8ced3]" : "border-[#7c4338] bg-[#e7c8b8] text-[#4d0e12]"}`}
            >
              {t(statusKeys[status])}
            </p>
          )}
          {signedIn ? (
            <div className="mt-5 grid gap-4">
              {account.profileReady && !account.hasAcceptedTestTerms && (
                <form
                  action={acceptTestTerms.bind(null, locale)}
                  className="grid justify-items-start gap-3 rounded-xl border border-soil/45 bg-[#d7c8b9] p-4"
                >
                  <h2 className="text-lg font-semibold">
                    {t("testTermsTitle")}
                  </h2>
                  <p
                    id="auth-terms-note"
                    className="text-sm leading-loose text-soil"
                  >
                    {t("testTermsDescription")}
                  </p>
                  <p
                    id="auth-terms-instructions"
                    className="text-sm font-medium leading-relaxed"
                  >
                    {t("testTermsInstructions")}
                  </p>
                  <label className="flex min-h-12 w-full cursor-pointer items-start gap-3 rounded-lg border border-[#6f5749] bg-[#e1d2c3] py-3 ps-3 pe-3 text-sm font-medium hover:bg-[#ebe0d2]">
                    <input
                      type="checkbox"
                      name="accepted"
                      value="yes"
                      required
                      aria-describedby={
                        status === "invalid-terms"
                          ? "auth-terms-note auth-terms-instructions auth-feedback"
                          : "auth-terms-note auth-terms-instructions"
                      }
                      aria-invalid={status === "invalid-terms" || undefined}
                      className={`mt-0.5 size-5 shrink-0 cursor-pointer accent-[#355476] ${focus}`}
                    />
                    <span>{t("testTermsConsent")}</span>
                  </label>
                  <button type="submit" className={primary}>
                    {t("acceptTestTerms")}
                  </button>
                </form>
              )}
              {account.profileReady && account.hasAcceptedTestTerms && (
                <>
                  <p
                    role="status"
                    className="rounded-lg border border-soil/60 bg-[#c8ced3] p-3 text-sm leading-relaxed"
                  >
                    {t("testTermsAccepted")}
                  </p>
                  <Link href={authPaths(locale).onboarding} className={primary}>
                    {onboarding("continueToCompany")}
                  </Link>
                </>
              )}
              <Link href={authPaths(locale).settings} className={secondary}>
                {t("settingsLink")}
              </Link>
              <form action={signOut.bind(null, locale)}>
                <button
                  type="submit"
                  className={`${secondary} w-full sm:w-auto sm:min-w-[9rem]`}
                >
                  {t("signOut")}
                </button>
              </form>
            </div>
          ) : (
            <div className="mt-5 grid gap-4">
              {!account.configured && (
                <p
                  id="auth-unavailable"
                  role="status"
                  className="rounded-lg border border-soil/60 bg-[#e2d2c1] p-3 text-sm leading-relaxed text-soil"
                >
                  {t("unavailable")}
                </p>
              )}
              {pendingEmail ? (
                <form action={confirmEmail.bind(null, locale)}>
                  <button
                    type="submit"
                    disabled={!account.configured}
                    className={primary}
                  >
                    {t("confirmEmail")}
                  </button>
                </form>
              ) : (
                <>
                  <form
                    action={(signingUp
                      ? signUpWithPassword
                      : signInWithPassword
                    ).bind(null, locale)}
                    className="grid gap-3"
                  >
                    <div className="grid gap-2">
                      <label
                        htmlFor="auth-email"
                        className="text-sm font-semibold"
                      >
                        {t("email")}
                      </label>
                      <input
                        id="auth-email"
                        name="email"
                        type="email"
                        dir="ltr"
                        required
                        maxLength={254}
                        autoComplete="email"
                        autoCapitalize="none"
                        spellCheck={false}
                        disabled={!account.configured}
                        aria-invalid={emailError || undefined}
                        aria-describedby={
                          emailError
                            ? "auth-feedback"
                            : !account.configured
                              ? "auth-unavailable"
                              : undefined
                        }
                        className={input}
                      />
                    </div>
                    <div className="grid gap-2">
                      <label
                        htmlFor="auth-password"
                        className="text-sm font-semibold"
                      >
                        {t("password")}
                      </label>
                      <input
                        id="auth-password"
                        name="password"
                        type="password"
                        required
                        autoComplete={
                          signingUp ? "new-password" : "current-password"
                        }
                        minLength={signingUp ? 8 : undefined}
                        disabled={!account.configured}
                        aria-invalid={passwordError || undefined}
                        aria-describedby={
                          signingUp
                            ? passwordError
                              ? "auth-password-hint auth-feedback"
                              : "auth-password-hint"
                            : passwordError
                              ? "auth-feedback"
                              : undefined
                        }
                        className={input}
                      />
                      {signingUp && (
                        <p
                          id="auth-password-hint"
                          className="text-sm leading-relaxed text-soil"
                        >
                          {t("passwordHint")}
                        </p>
                      )}
                    </div>
                    {signingUp && (
                      <div className="grid gap-2">
                        <label
                          htmlFor="auth-password-confirm"
                          className="text-sm font-semibold"
                        >
                          {t("confirmPassword")}
                        </label>
                        <input
                          id="auth-password-confirm"
                          name="confirmPassword"
                          type="password"
                          autoComplete="new-password"
                          required
                          minLength={8}
                          disabled={!account.configured}
                          aria-invalid={passwordMismatch || undefined}
                          aria-describedby={
                            passwordMismatch ? "auth-feedback" : undefined
                          }
                          className={input}
                        />
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={!account.configured}
                      className={`${primary} justify-self-start`}
                    >
                      {t(signingUp ? "signUpTitle" : "title")}
                    </button>
                  </form>
                  <Link
                    href={`/${locale}/login${signingUp ? "" : "?mode=signup"}`}
                    className={`inline-flex min-h-11 w-fit items-center rounded text-sm font-semibold text-soil underline ${focus}`}
                  >
                    {t(signingUp ? "goToSignIn" : "goToSignUp")}
                  </Link>
                </>
              )}
            </div>
          )}
        </section>
        {!signedIn && (
          <section
            className={`${panel} md:col-span-2`}
            aria-labelledby="auth-demo-title"
          >
            <h2 id="auth-demo-title" className="text-xl font-semibold">
              {t("demoTitle")}
            </h2>
            <p className="mt-2 text-sm leading-loose text-soil">
              {t("demoDescription")}
            </p>
            <dl className="mt-4 grid gap-3 rounded-xl border border-soil/45 bg-[#d7c8b9] p-3 text-sm">
              <div className="min-w-0">
                <dt className="font-semibold">{t("demoEmail")}</dt>
                <dd className="mt-1">
                  <code className="break-all" dir="ltr">
                    {demoAccess.email}
                  </code>
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="font-semibold">{t("demoPassword")}</dt>
                <dd className="mt-1">
                  <code className="break-all" dir="ltr">
                    {demoAccess.password}
                  </code>
                </dd>
              </div>
            </dl>
            <p
              id="auth-demo-note"
              className="mt-3 text-sm leading-relaxed text-soil"
            >
              {t("demoAccessNote")}
            </p>
            <form action={tryDemo.bind(null, locale)} className="mt-4">
              <button
                type="submit"
                className={secondary}
                aria-describedby="auth-demo-note"
              >
                {t("tryDemo")}
              </button>
            </form>
          </section>
        )}
      </div>
    </main>
  );
}
