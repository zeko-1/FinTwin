import { createRequire } from "node:module";
import {
  Children,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { createTranslator } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppLocale } from "@/app/locales";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import type { getLoginState } from "@/modules/auth/next-server";
import LoginPage from "./page";

const { readLogin, translate, setLocale, openDemo } = vi.hoisted(() => ({
  readLogin: vi.fn<typeof getLoginState>(),
  translate: vi.fn(),
  setLocale: vi.fn(),
  openDemo: vi.fn(),
}));

vi.mock("@/modules/auth/next-server", () => ({ getLoginState: readLogin }));
vi.mock("next-intl/server", () => ({
  getTranslations: translate,
  setRequestLocale: setLocale,
}));
vi.mock("./actions", () => ({
  acceptTestTerms: vi.fn(),
  confirmEmail: vi.fn(),
  continueToCompany: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  signUpWithPassword: vi.fn(),
  startSignedInDemo: vi.fn(),
  tryDemo: openDemo,
}));

const { renderToStaticMarkup } = createRequire(import.meta.url)(
  "react-dom/server",
) as { renderToStaticMarkup(element: ReactElement): string };
const messages = { ar, en };
afterEach(() => vi.unstubAllEnvs());
type LoginState = Awaited<ReturnType<typeof getLoginState>>;

async function makeLoginPage(
  locale: AppLocale,
  state: LoginState,
  searchParams: Record<string, string> = {},
) {
  readLogin.mockResolvedValue(state);
  translate.mockImplementation(
    async (namespace: "auth" | "onboarding" | "home") =>
      createTranslator({ locale, messages: messages[locale], namespace }),
  );
  const page = await LoginPage({
    params: Promise.resolve({ locale }),
    searchParams: Promise.resolve(searchParams),
  });
  expect(setLocale).toHaveBeenLastCalledWith(locale);
  expect(readLogin).toHaveBeenLastCalledWith(locale);
  return page;
}

async function renderLogin(
  locale: AppLocale,
  state: LoginState,
  searchParams: Record<string, string> = {},
) {
  return renderToStaticMarkup(await makeLoginPage(locale, state, searchParams));
}

type DemoFormProps = {
  className?: string;
  children?: ReactNode;
  action?: (data: FormData) => unknown;
  onSubmit?: unknown;
};

function findDemoForm(
  node: ReactNode,
): ReactElement<DemoFormProps> | undefined {
  for (const child of Children.toArray(node)) {
    if (!isValidElement<DemoFormProps>(child)) continue;
    if (
      child.type === "form" &&
      child.props.className === "ft-auth-demo-action"
    )
      return child;
    const match = findDemoForm(child.props.children);
    if (match) return match;
  }
}

describe.each(["ar", "en"] as const)("login UI in %s", (locale) => {
  const copy = messages[locale].auth;

  it("submits the demo form directly to its localized server action", async () => {
    const page = await makeLoginPage(locale, {
      state: "signed-out",
      configured: false,
      pendingEmail: false,
    });
    const form = findDemoForm(page);
    const action = form?.props.action;
    if (!form || !action) throw new Error("Missing the demo form action");
    expect(form.props.onSubmit).toBeUndefined();
    expect(renderToStaticMarkup(form)).toMatch(/<button\b[^>]*type="submit"/u);
    const payload = new FormData();
    openDemo.mockClear();
    await action(payload);
    expect(openDemo).toHaveBeenCalledExactlyOnceWith(locale, payload);
  });

  it("offers guests password sign-in, a signup link, and the demo", async () => {
    const html = await renderLogin(
      locale,
      {
        state: "signed-out",
        configured: true,
        pendingEmail: false,
      },
      { status: "invalid-credentials" },
    );
    expect(html).toContain(copy.title);
    expect(html).toContain(copy.intro);
    expect(html).toContain(`<label for="auth-email"`);
    expect(html).toContain(copy.email);
    expect(html).toContain(copy.password);
    expect(html).toContain(`>${copy.title}</button>`);
    expect(html).toContain(`href="/${locale}/login?mode=signup"`);
    expect(html).toContain(copy.goToSignUp);
    expect(html).toContain(copy.tryDemo);
    expect(html).not.toContain("ft-theme-control");
    expect(html).not.toMatch(/google|magic.link/i);
    expect(html).toContain(copy.status.invalidCredentials);
    expect(html).toContain('role="alert"');
    const email = html.match(/<input\b[^>]*\bname="email"[^>]*>/)?.[0];
    expect(email).toContain('type="email"');
    expect(email).toContain('dir="ltr"');
    expect(email).toContain('aria-describedby="auth-feedback"');
    expect(email).not.toContain('disabled=""');
    const password = html.match(/<input\b[^>]*\bname="password"[^>]*>/)?.[0];
    expect(password).toContain('type="password"');
    expect(password).toContain('autoComplete="current-password"');
    expect(password).toContain('aria-describedby="auth-feedback"');
    expect(password).not.toMatch(/\b(?:minLength|value)=/i);
    expect(html).not.toContain('name="confirmPassword"');
    expect(html).not.toContain(copy.signOut);
  });

  it("shows signup separately and connects the password hint and matching error", async () => {
    const html = await renderLogin(
      locale,
      {
        state: "signed-out",
        configured: true,
        pendingEmail: false,
      },
      {
        mode: "signup",
        status: "password-mismatch",
        password: "synthetic-password-marker",
      },
    );
    expect(html).toContain(copy.signUpTitle);
    expect(html).toContain(copy.signUpIntro);
    expect(html).toContain(copy.passwordHint);
    expect(html).toContain(copy.confirmPassword);
    expect(html).toContain(copy.status.passwordMismatch);
    expect(html).toContain(`href="/${locale}/login"`);
    expect(html).toContain(copy.goToSignIn);
    expect(html).toContain(copy.tryDemo);
    expect(html).toContain(
      `href="/${locale === "ar" ? "en" : "ar"}/login?mode=signup"`,
    );
    expect(html).not.toContain("synthetic-password-marker");
    const password = html.match(/<input\b[^>]*\bname="password"[^>]*>/)?.[0];
    const confirmation = html.match(
      /<input\b[^>]*\bname="confirmPassword"[^>]*>/,
    )?.[0];
    for (const field of [password, confirmation]) {
      expect(field).toContain('type="password"');
      expect(field).toContain('autoComplete="new-password"');
      expect(field).toContain('minLength="8"');
      expect(field).not.toMatch(/\bvalue=/i);
    }
    expect(password).toContain('aria-describedby="auth-password-hint"');
    expect(confirmation).toContain('aria-invalid="true"');
    expect(confirmation).toContain('aria-describedby="auth-feedback"');
  });

  it("keeps ready demo details separate from real sign-in and offers one-click access without an account", async () => {
    const html = await renderLogin(locale, {
      state: "signed-out",
      configured: false,
      pendingEmail: false,
    });
    const demo = html.match(
      /<section\b[^>]*aria-labelledby="auth-demo-title"[^>]*>(.*?)<\/section>/u,
    )?.[1];
    expect(demo).toBeDefined();
    expect(demo).toContain(copy.demoEmail);
    expect(demo).toContain(copy.demoPassword);
    expect(demo).toContain(renderToStaticMarkup(<>{copy.demoAccessNote}</>));
    expect(demo).toContain('dir="ltr">demo@fintwin.example</code>');
    expect(demo).toContain('dir="ltr">FinTwin-Demo</code>');
    expect(demo).toContain(
      `aria-describedby="auth-demo-note">${copy.tryDemo}</button>`,
    );
    expect(demo).not.toMatch(
      /<(?:input|button)\b[^>]*(?:\sdisabled(?:=|[\s>])|\sname="(?:email|password)"|\svalue="FinTwin-Demo")/u,
    );
    expect(
      html.slice(0, html.indexOf('aria-labelledby="auth-demo-title"')),
    ).not.toMatch(/demo@fintwin\.example|FinTwin-Demo/u);
  });

  it("shows neutral email guidance and a route back to sign in after signup", async () => {
    const html = await renderLogin(
      locale,
      {
        state: "signed-out",
        configured: true,
        pendingEmail: false,
      },
      { mode: "signup", status: "verify-email" },
    );
    expect(html).toContain(copy.status.verifyEmail);
    expect(html).toContain('role="status"');
    expect(html).toContain(`href="/${locale}/login"`);
    expect(html).toContain(`>${copy.goToSignIn}</a>`);
    expect(html).not.toContain(copy.signOut);
    expect(html).toContain(copy.tryDemo);
  });

  it("shows a generic signup rejection with a route back to sign in", async () => {
    const html = await renderLogin(
      locale,
      { state: "signed-out", configured: true, pendingEmail: false },
      { mode: "signup", status: "signup-error" },
    );
    expect(html).toContain(copy.status.signupError);
    expect(html).toContain('role="alert"');
    expect(html).toContain(`href="/${locale}/login"`);
    expect(html).toContain(`>${copy.goToSignIn}</a>`);
    expect(html).not.toContain(copy.status.verifyEmail);
  });

  it("requires a visible email confirmation without rendering the token", async () => {
    const html = await renderLogin(
      locale,
      {
        state: "signed-out",
        configured: true,
        pendingEmail: true,
      },
      {
        token_hash: "synthetic-email-token-marker",
        status: "provider-unavailable",
      },
    );
    expect(html).toContain(copy.confirmEmailTitle);
    expect(html).toContain(copy.confirmEmailDescription);
    expect(html).toContain(`>${copy.confirmEmail}</button>`);
    expect(html).toContain(copy.tryDemo);
    expect(html).not.toContain("synthetic-email-token-marker");
    expect(html).not.toContain("token_hash");
    expect(html).not.toContain('name="email"');
    expect(html).not.toContain('name="password"');
    expect(html).not.toMatch(/google/i);
    expect(html).not.toContain('role="alert"');
  });

  it("requires explicit test-use consent and displays sign out for the signed-in user", async () => {
    const html = await renderLogin(
      locale,
      {
        state: "signed-in",
        profileReady: true,
        hasAcceptedTestTerms: false,
      },
      { status: "terms-saved" },
    );
    const signedIn = renderToStaticMarkup(<>{copy.signedIn}</>);
    expect(html).toContain(signedIn);
    expect(html).toContain(copy.testTermsTitle);
    expect(html).toContain(copy.testTermsDescription);
    expect(html).toContain(copy.testTermsInstructions);
    expect(html).toContain(copy.testTermsConsent);
    expect(html).toContain(copy.acceptTestTerms);
    const consent = html.match(/<input\b[^>]*\bname="accepted"[^>]*>/)?.[0];
    expect(consent).toContain('type="checkbox"');
    expect(consent).toContain('value="yes"');
    expect(consent).toContain('required=""');
    expect(consent).toContain(
      'aria-describedby="auth-terms-note auth-terms-instructions"',
    );
    expect(consent).not.toContain(' checked=""');
    expect(html).not.toContain(copy.testTermsAccepted);
    expect(html).toContain(`>${copy.signOut}</button>`);
    expect(html).not.toContain(copy.tryDemo);
    expect(html).not.toContain('name="email"');
  });

  it("lets a consenting account choose between company setup and the separate demo", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const html = await renderLogin(locale, {
      state: "signed-in",
      profileReady: true,
      hasAcceptedTestTerms: true,
    });
    expect(html).toContain(messages[locale].onboarding.continueToCompany);
    expect(html).toContain(copy.startSignedInDemo);
    expect(html).toContain('aria-describedby="auth-signed-demo-note"');
    expect(html).toContain(copy.testTermsAccepted);
    expect(html).toContain('role="status"');
    expect(html).toContain(copy.signOut);
    expect(html).not.toContain('name="accepted"');
    expect(html).not.toContain(copy.tryDemo);
  });

  it("hides the guest demo on a hosted sign-in page", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const html = await renderLogin(locale, {
      state: "signed-out",
      configured: true,
      pendingEmail: false,
    });
    expect(html).toContain(copy.title);
    expect(html).toContain(copy.goToSignUp);
    expect(html).not.toContain('id="auth-demo-title"');
    expect(html).not.toContain('id="auth-signed-demo-note"');
    expect(html).not.toContain("demo@fintwin.example");
  });

  it("gives a targeted recovery message when sent from a different origin", async () => {
    const html = await renderLogin(
      locale,
      {
        state: "signed-in",
        profileReady: true,
        hasAcceptedTestTerms: false,
      },
      { status: "wrong-origin" },
    );
    expect(html).toContain(copy.status.wrongOrigin);
    expect(html).toContain('role="alert"');
    expect(html).not.toContain(copy.testTermsAccepted);
  });

  it("confirms sign-out and keeps password login and the demo available", async () => {
    const html = await renderLogin(
      locale,
      {
        state: "signed-out",
        configured: true,
        pendingEmail: false,
      },
      { status: "signed-out" },
    );
    expect(html).toContain('id="auth-feedback" role="status"');
    expect(html).toContain(copy.status.signedOut);
    expect(html).toContain('name="password"');
    expect(html).toContain(copy.tryDemo);
  });

  it("ignores a sign-out status in the URL while the user is signed in", async () => {
    const html = await renderLogin(
      locale,
      {
        state: "signed-in",
        profileReady: true,
        hasAcceptedTestTerms: true,
      },
      { status: "signed-out" },
    );
    expect(html).not.toContain(copy.status.signedOut);
    expect(html).toContain(copy.testTermsAccepted);
    expect(html).toContain(`>${copy.signOut}</button>`);
  });
});
