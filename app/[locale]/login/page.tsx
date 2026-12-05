import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { directionFor, routing } from "@/app/locales";
import { authPaths } from "@/modules/auth/config";
import { isPublicDemoEnabled } from "@/modules/auth/flow-policy";
import { getLoginState } from "@/modules/auth/next-server";
import { AuthFilm } from "./auth-film";
import {
  acceptTestTerms,
  confirmEmail,
  continueToCompany,
  signInWithPassword,
  signOut,
  signUpWithPassword,
  startSignedInDemo,
  tryDemo,
} from "./actions";
import "./login-preview.css";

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

const primary = "ft-auth-button ft-auth-button--primary";
const secondary = "ft-auth-button ft-auth-button--secondary";
const input = "ft-auth-input";
const notice = "ft-auth-feedback ft-auth-feedback--notice";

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
  const [t, home, onboarding, account, query] = await Promise.all([
    getTranslations("auth"),
    getTranslations("home"),
    getTranslations("onboarding"),
    getLoginState(locale),
    searchParams,
  ]);
  const signedIn = account.state === "signed-in";
  const pendingEmail = !signedIn && account.pendingEmail;
  const signingUp = query.mode === "signup";
  const alternate = locale === "ar" ? "en" : "ar";
  const direction = directionFor(locale);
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
    <main className="ft-auth-page" dir="ltr">
      <AuthFilm />
      <aside className="ft-auth-media" dir={direction}>
        <Link
          className="ft-auth-wordmark"
          dir="ltr"
          href={`/${locale}/welcome`}
        >
          <span className="ft-auth-wordmark-text ft-wordmark-lettering">
            {home("brand")}
          </span>
        </Link>
        <div className="ft-auth-media-copy">
          <p className="ft-auth-media-title">{t("previewHeadline")}</p>
          <p className="ft-auth-media-caption">{t("previewCaption")}</p>
        </div>
      </aside>
      <div className="ft-auth-side" dir={direction}>
        <nav className="ft-auth-nav" aria-label={t("previewNavigation")}>
          <Link className="ft-auth-home" href={`/${locale}/welcome`}>
            <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="m10 4-4 4 4 4"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            {t("previewHome")}
          </Link>
          <Link
            href={`/${alternate}/login${signingUp ? "?mode=signup" : ""}`}
            lang={alternate}
            hrefLang={alternate}
          >
            {home("switchLabel")}
          </Link>
        </nav>
        <div className="ft-auth-grid">
          <section className="ft-auth-card" aria-labelledby="auth-title">
            <header className="ft-auth-header">
              <div className="ft-auth-heading">
                <h1 id="auth-title" className="ft-auth-title">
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
                  <p className="ft-auth-description">
                    {t(
                      pendingEmail
                        ? "confirmEmailDescription"
                        : signingUp
                          ? "signUpIntro"
                          : "intro",
                    )}
                  </p>
                )}
              </div>
            </header>
            {status && (
              <p
                id="auth-feedback"
                role={informationalStatus ? "status" : "alert"}
                className={
                  informationalStatus
                    ? notice
                    : "ft-auth-feedback ft-auth-feedback--error"
                }
              >
                {t(statusKeys[status])}
              </p>
            )}
            {signedIn ? (
              <div className="ft-auth-content">
                {account.profileReady && !account.hasAcceptedTestTerms && (
                  <form
                    action={acceptTestTerms.bind(null, locale)}
                    className="ft-auth-consent"
                  >
                    <h2 className="ft-auth-section-title">
                      {t("testTermsTitle")}
                    </h2>
                    <p id="auth-terms-note" className="ft-auth-description">
                      {t("testTermsDescription")}
                    </p>
                    <p
                      id="auth-terms-instructions"
                      className="ft-auth-instructions"
                    >
                      {t("testTermsInstructions")}
                    </p>
                    <label className="ft-auth-checkbox-label">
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
                        className="ft-auth-checkbox"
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
                    <p role="status" className={notice}>
                      {t("testTermsAccepted")}
                    </p>
                    <form action={continueToCompany.bind(null, locale)}>
                      <button type="submit" className={primary}>
                        {onboarding("continueToCompany")}
                      </button>
                    </form>
                    <form action={startSignedInDemo.bind(null, locale)}>
                      <button
                        type="submit"
                        aria-describedby="auth-signed-demo-note"
                        className={secondary}
                      >
                        {t("startSignedInDemo")}
                      </button>
                    </form>
                    <p id="auth-signed-demo-note" className="ft-auth-caption">
                      {t("signedDemoNote")}
                    </p>
                  </>
                )}
                <div className="ft-auth-account-actions">
                  <Link href={authPaths(locale).settings} className={secondary}>
                    {t("settingsLink")}
                  </Link>
                  <form action={signOut.bind(null, locale)}>
                    <button type="submit" className={secondary}>
                      {t("signOut")}
                    </button>
                  </form>
                </div>
              </div>
            ) : (
              <div className="ft-auth-content">
                {!account.configured && (
                  <p
                    id="auth-unavailable"
                    role="status"
                    className="ft-auth-feedback"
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
                      className="ft-auth-form"
                    >
                      <div className="ft-auth-field">
                        <label htmlFor="auth-email" className="ft-auth-label">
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
                      <div className="ft-auth-field">
                        <label
                          htmlFor="auth-password"
                          className="ft-auth-label"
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
                            className="ft-auth-caption"
                          >
                            {t("passwordHint")}
                          </p>
                        )}
                      </div>
                      {signingUp && (
                        <div className="ft-auth-field">
                          <label
                            htmlFor="auth-password-confirm"
                            className="ft-auth-label"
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
                      <div className="ft-auth-form-actions">
                        <button
                          type="submit"
                          disabled={!account.configured}
                          className={primary}
                        >
                          {t(signingUp ? "signUpTitle" : "title")}
                        </button>
                        <Link
                          href={`/${locale}/login${signingUp ? "" : "?mode=signup"}`}
                          className="ft-auth-switch"
                        >
                          {t(signingUp ? "goToSignIn" : "goToSignUp")}
                        </Link>
                      </div>
                    </form>
                  </>
                )}
              </div>
            )}
          </section>
          {!signedIn && isPublicDemoEnabled() && (
            <section
              className="ft-auth-card ft-auth-card--demo"
              aria-labelledby="auth-demo-title"
            >
              <header className="ft-auth-header">
                <div className="ft-auth-heading">
                  <h2 id="auth-demo-title" className="ft-auth-section-title">
                    {t("demoTitle")}
                  </h2>
                  <p className="ft-auth-description">{t("demoDescription")}</p>
                </div>
              </header>
              <dl className="ft-auth-demo-values">
                <div>
                  <dt>{t("demoEmail")}</dt>
                  <dd>
                    <code dir="ltr">{demoAccess.email}</code>
                  </dd>
                </div>
                <div>
                  <dt>{t("demoPassword")}</dt>
                  <dd>
                    <code dir="ltr">{demoAccess.password}</code>
                  </dd>
                </div>
              </dl>
              <p id="auth-demo-note" className="ft-auth-caption">
                {t("demoAccessNote")}
              </p>
              <form
                className="ft-auth-demo-action"
                action={tryDemo.bind(null, locale)}
              >
                <button
                  type="submit"
                  className={primary}
                  aria-describedby="auth-demo-note"
                >
                  {t("tryDemo")}
                </button>
              </form>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
