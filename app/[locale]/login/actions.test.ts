import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  demoCookieName,
  demoCookieValue,
  emailCookieName,
  signedInDemoCookieName,
} from "@/modules/auth/flow-policy";
import {
  acceptTestTerms,
  changeLoginLocale,
  confirmEmail,
  continueToCompany,
  signInWithPassword,
  signOut,
  signUpWithPassword,
  startSignedInDemo,
  tryDemo,
} from "./actions";

const fake = vi.hoisted(() => {
  const jar = { get: vi.fn(), getAll: vi.fn(), set: vi.fn() };
  const client = {
    auth: {
      signInWithPassword: vi.fn(),
      signUp: vi.fn(),
      verifyOtp: vi.fn(),
      signOut: vi.fn(),
    },
  };
  return {
    jar,
    client,
    headers: vi.fn(),
    cookies: vi.fn(),
    redirect: vi.fn(),
    revalidatePath: vi.fn(),
    authStore: vi.fn(),
    acceptedCompanySession: vi.fn(),
    mayUseAuthOrigin: vi.fn(),
    forgetAuthCookies: vi.fn(),
    getVerifiedUser: vi.fn(),
    readOrCreateProfile: vi.fn(),
    recordTestTermsAcceptance: vi.fn(),
    saveProfileLocale: vi.fn(),
  };
});

vi.mock("next/headers", () => ({
  headers: fake.headers,
  cookies: fake.cookies,
}));
vi.mock("next/navigation", () => ({ redirect: fake.redirect }));
vi.mock("next/cache", () => ({ revalidatePath: fake.revalidatePath }));
vi.mock("@/modules/auth/next-server", () => ({
  authStore: fake.authStore,
  forgetAuthCookies: fake.forgetAuthCookies,
  mayUseAuthOrigin: fake.mayUseAuthOrigin,
}));
vi.mock("@/modules/auth/company-session", () => ({
  acceptedCompanySession: fake.acceptedCompanySession,
}));
vi.mock("@/modules/auth/identity", () => ({
  getVerifiedUser: fake.getVerifiedUser,
}));
vi.mock("@/modules/auth/profile", () => ({
  readOrCreateProfile: fake.readOrCreateProfile,
  recordTestTermsAcceptance: fake.recordTestTermsAcceptance,
  saveProfileLocale: fake.saveProfileLocale,
}));

const appOrigin = "https://app.example.invalid";
const providerOrigin = "https://provider.example.invalid";
const config = {
  appOrigin,
  supabaseUrl: providerOrigin,
  publicKey: "sb_publishable_fixture_only",
};
const user = { id: "12000000-0000-4000-8000-000000000001" };
const email = "login-fixture@example.invalid";
const password = " fixture secret ! ";

function field(name: string, ...values: string[]) {
  const form = new FormData();
  for (const value of values) form.append(name, value);
  return form;
}

function credentials() {
  const form = field("email", email);
  form.set("password", password);
  form.set("confirmPassword", password);
  return form;
}

async function goesTo(result: Promise<unknown>, destination: string) {
  await expect(result).rejects.toMatchObject({ destination });
}

describe("localized login actions", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("VERCEL_ENV", undefined);
    fake.headers.mockResolvedValue(new Headers({ origin: appOrigin }));
    fake.cookies.mockResolvedValue(fake.jar);
    fake.jar.getAll.mockReturnValue([]);
    fake.redirect.mockImplementation((destination: string) => {
      throw Object.assign(new Error("Test redirect"), { destination });
    });
    fake.authStore.mockResolvedValue({
      config,
      client: fake.client,
      jar: fake.jar,
    });
    fake.mayUseAuthOrigin.mockResolvedValue(true);
    fake.getVerifiedUser.mockResolvedValue(null);
  });

  afterEach(() => vi.unstubAllEnvs());

  it.each(["preview", "production", undefined])(
    "does not open a public demo or clear an existing session when hosted (%s)",
    async (stage) => {
      vi.stubEnv("VERCEL", "1");
      vi.stubEnv("VERCEL_ENV", stage);
      await goesTo(tryDemo("ar"), "/ar/login");
      expect(fake.authStore).not.toHaveBeenCalled();
      expect(fake.forgetAuthCookies).not.toHaveBeenCalled();
      expect(fake.jar.set).not.toHaveBeenCalled();
    },
  );

  it("opens the fictional workspace after verification without signing the user out", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    fake.acceptedCompanySession.mockResolvedValue({
      config,
      jar: fake.jar,
      profile: { userId: user.id },
    });
    await goesTo(startSignedInDemo("ar"), "/ar/data");
    expect(fake.acceptedCompanySession).toHaveBeenCalledExactlyOnceWith(
      "ar",
      true,
    );
    expect(fake.jar.set).toHaveBeenCalledWith(signedInDemoCookieName, user.id, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
    });
    expect(fake.jar.set).toHaveBeenCalledWith(
      demoCookieName,
      "",
      expect.objectContaining({ maxAge: 0 }),
    );
    expect(fake.forgetAuthCookies).not.toHaveBeenCalled();
    expect(fake.client.auth.signOut).not.toHaveBeenCalled();
  });

  it("exits account demo and preserves the Supabase session when opening the company", async () => {
    fake.acceptedCompanySession.mockResolvedValue({ config, jar: fake.jar });
    await goesTo(continueToCompany("en"), "/en/onboarding");
    expect(fake.acceptedCompanySession).toHaveBeenCalledExactlyOnceWith(
      "en",
      true,
    );
    expect(fake.jar.set).toHaveBeenCalledWith(signedInDemoCookieName, "", {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    expect(fake.forgetAuthCookies).not.toHaveBeenCalled();
    expect(fake.client.auth.signOut).not.toHaveBeenCalled();
  });

  it("requires a verified accepted account before either choice mutates browser state", async () => {
    fake.acceptedCompanySession
      .mockResolvedValueOnce(null)
      .mockRejectedValueOnce(new Error("fixture"));
    await goesTo(startSignedInDemo("ar"), "/ar/login?status=auth-error");
    await goesTo(continueToCompany("en"), "/en/login?status=auth-error");
    expect(fake.jar.set).not.toHaveBeenCalled();
    expect(fake.forgetAuthCookies).not.toHaveBeenCalled();
  });

  it("signs up without a session and uses the configured localized email confirmation callback", async () => {
    fake.client.auth.signUp.mockResolvedValue({
      data: { session: null },
      error: null,
    });
    const form = credentials();
    form.append("redirectTo", "https://untrusted.example.invalid/");

    await goesTo(
      signUpWithPassword("en", form),
      "/en/login?mode=signup&status=verify-email",
    );
    expect(fake.authStore).toHaveBeenCalledWith(true);
    expect(fake.mayUseAuthOrigin).toHaveBeenCalledWith(appOrigin);
    expect(fake.client.auth.signUp).toHaveBeenCalledExactlyOnceWith({
      email,
      password,
      options: { emailRedirectTo: `${appOrigin}/en/login` },
    });
    expect(fake.jar.set).not.toHaveBeenCalled();
    expect(fake.readOrCreateProfile).not.toHaveBeenCalled();
  });

  it("rejects invalid and duplicate form input before touching Auth", async () => {
    const malformedEmail = credentials();
    malformedEmail.set("email", "invalid-email");
    await goesTo(
      signInWithPassword("ar", malformedEmail),
      "/ar/login?status=invalid-email",
    );
    const duplicateEmail = credentials();
    duplicateEmail.append("email", email);
    await goesTo(
      signUpWithPassword("ar", duplicateEmail),
      "/ar/login?mode=signup&status=invalid-email",
    );
    const mismatch = credentials();
    mismatch.set("confirmPassword", "different fixture password");
    await goesTo(
      signUpWithPassword("ar", mismatch),
      "/ar/login?mode=signup&status=password-mismatch",
    );
    expect(fake.authStore).not.toHaveBeenCalled();
  });

  it("blocks sign-in and signup from an unapproved origin", async () => {
    fake.mayUseAuthOrigin.mockResolvedValue(false);
    await goesTo(
      signInWithPassword("ar", credentials()),
      "/ar/login?status=wrong-origin",
    );
    await goesTo(
      signUpWithPassword("en", credentials()),
      "/en/login?mode=signup&status=wrong-origin",
    );
    expect(fake.getVerifiedUser).not.toHaveBeenCalled();
    expect(fake.client.auth.signInWithPassword).not.toHaveBeenCalled();
    expect(fake.client.auth.signUp).not.toHaveBeenCalled();
  });

  it("signs in using the submitted password unchanged and clears demo and pending confirmation state", async () => {
    fake.client.auth.signInWithPassword.mockResolvedValue({
      data: { session: {} },
      error: null,
    });
    const form = credentials();
    form.append("next", "https://untrusted.example.invalid/");

    await goesTo(signInWithPassword("en", form), "/en/login");
    expect(fake.client.auth.signInWithPassword).toHaveBeenCalledExactlyOnceWith(
      { email, password },
    );
    expect(fake.jar.set).toHaveBeenCalledWith(
      demoCookieName,
      "",
      expect.objectContaining({ maxAge: 0, httpOnly: true, secure: true }),
    );
    expect(fake.jar.set).toHaveBeenCalledWith(
      signedInDemoCookieName,
      "",
      expect.objectContaining({ maxAge: 0, httpOnly: true, secure: true }),
    );
    expect(fake.jar.set).toHaveBeenCalledWith(
      emailCookieName,
      "",
      expect.objectContaining({ maxAge: 0 }),
    );
  });

  it("returns generic status without exposing credential or provider error details", async () => {
    const detail = {
      code: "email_not_confirmed",
      message: "fixture-only details",
    };
    fake.client.auth.signInWithPassword.mockResolvedValueOnce({
      error: detail,
    });
    fake.client.auth.signInWithPassword.mockRejectedValueOnce(
      new Error("private fixture error"),
    );
    fake.client.auth.signUp.mockResolvedValueOnce({
      error: { code: "unexpected_failure", message: "private fixture error" },
    });
    await goesTo(
      signInWithPassword("en", credentials()),
      "/en/login?status=invalid-credentials",
    );
    await goesTo(
      signInWithPassword("ar", credentials()),
      "/ar/login?status=auth-error",
    );
    await goesTo(
      signUpWithPassword("ar", credentials()),
      "/ar/login?mode=signup&status=signup-error",
    );
    expect(fake.jar.set).not.toHaveBeenCalled();
  });

  it("does not promise another email after a provider rejection for an existing account", async () => {
    fake.client.auth.signUp.mockResolvedValueOnce({
      error: { code: "user_already_exists" },
    });
    await goesTo(
      signUpWithPassword("en", credentials()),
      "/en/login?mode=signup&status=signup-error",
    );
  });

  it("opens the new account immediately when signup returns a session", async () => {
    fake.client.auth.signUp.mockResolvedValue({
      data: { session: {} },
      error: null,
    });

    await goesTo(signUpWithPassword("ar", credentials()), "/ar/login");
    expect(fake.jar.set).toHaveBeenCalledWith(
      demoCookieName,
      "",
      expect.objectContaining({ maxAge: 0, httpOnly: true }),
    );
    expect(fake.jar.set).toHaveBeenCalledWith(
      emailCookieName,
      "",
      expect.objectContaining({ maxAge: 0 }),
    );
  });

  it("does not start sign-in or create an account in an already signed-in session", async () => {
    fake.getVerifiedUser.mockResolvedValue(user);

    await goesTo(signInWithPassword("ar", credentials()), "/ar/login");
    await goesTo(signUpWithPassword("en", credentials()), "/en/login");
    expect(fake.client.auth.signInWithPassword).not.toHaveBeenCalled();
    expect(fake.client.auth.signUp).not.toHaveBeenCalled();
  });

  it("consumes the pending email cookie and redirects to a URL without token data", async () => {
    const token = "mock-email-confirmation-2025";
    fake.jar.get.mockReturnValue({ value: token });
    const expired = {
      maxAge: 0,
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
    };
    fake.client.auth.verifyOtp.mockImplementation(async () => {
      expect(fake.jar.set).toHaveBeenCalledExactlyOnceWith(
        emailCookieName,
        "",
        expired,
      );
      return {
        data: { session: { access_token: "fixture-session" } },
        error: null,
      };
    });

    await goesTo(confirmEmail("ar"), "/ar/login");
    expect(fake.jar.get).toHaveBeenCalledWith(emailCookieName);
    expect(fake.client.auth.verifyOtp).toHaveBeenCalledExactlyOnceWith({
      token_hash: token,
      type: "email",
    });
    expect(fake.jar.set).toHaveBeenLastCalledWith(demoCookieName, "", expired);
    expect(fake.jar.set).toHaveBeenCalledWith(
      signedInDemoCookieName,
      "",
      expired,
    );

    fake.jar.get.mockReturnValue({ value: "invalid" });
    await goesTo(confirmEmail("ar"), "/ar/login?status=auth-error");
    expect(fake.client.auth.verifyOtp).toHaveBeenCalledOnce();
  });

  it("records test terms only for the verified user after explicit acceptance", async () => {
    await goesTo(
      acceptTestTerms("en", field("accepted", "yes")),
      "/en/login?status=auth-error",
    );
    fake.getVerifiedUser.mockResolvedValue(user);
    await goesTo(
      acceptTestTerms("en", field("accepted")),
      "/en/login?status=invalid-terms",
    );
    await goesTo(
      acceptTestTerms("en", field("accepted", "yes", "yes")),
      "/en/login?status=invalid-terms",
    );
    expect(fake.readOrCreateProfile).not.toHaveBeenCalled();
    expect(fake.recordTestTermsAcceptance).not.toHaveBeenCalled();
    expect(fake.revalidatePath).not.toHaveBeenCalled();

    await goesTo(acceptTestTerms("en", field("accepted", "yes")), "/en/login");
    expect(fake.readOrCreateProfile).toHaveBeenCalledExactlyOnceWith(
      fake.client,
      user.id,
      "en",
    );
    expect(fake.recordTestTermsAcceptance).toHaveBeenCalledExactlyOnceWith(
      fake.client,
      user.id,
    );
    expect(fake.revalidatePath).toHaveBeenCalledExactlyOnceWith("/en/login");
    expect(fake.recordTestTermsAcceptance).toHaveBeenCalledBefore(
      fake.revalidatePath,
    );
  });

  it("never saves or refreshes consent when the request uses the wrong origin", async () => {
    fake.mayUseAuthOrigin.mockResolvedValue(false);

    await goesTo(
      acceptTestTerms("ar", field("accepted", "yes")),
      "/ar/login?status=wrong-origin",
    );
    expect(fake.getVerifiedUser).not.toHaveBeenCalled();
    expect(fake.recordTestTermsAcceptance).not.toHaveBeenCalled();
    expect(fake.revalidatePath).not.toHaveBeenCalled();
  });

  it("does not refresh consent when the profile update fails", async () => {
    fake.getVerifiedUser.mockResolvedValue(user);
    fake.recordTestTermsAcceptance.mockRejectedValue(
      new Error("Fixture profile failure"),
    );

    await goesTo(
      acceptTestTerms("ar", field("accepted", "yes")),
      "/ar/login?status=profile-error",
    );
    expect(fake.revalidatePath).not.toHaveBeenCalled();
  });

  it("persists login locale for a verified session and switches the localized page when signed out", async () => {
    await goesTo(changeLoginLocale("ar", "signup"), "/ar/login?mode=signup");
    expect(fake.saveProfileLocale).not.toHaveBeenCalled();

    fake.getVerifiedUser.mockResolvedValue(user);
    await goesTo(changeLoginLocale("en"), "/en/login");
    expect(fake.readOrCreateProfile).toHaveBeenCalledExactlyOnceWith(
      fake.client,
      user.id,
      "en",
    );
    expect(fake.saveProfileLocale).toHaveBeenCalledExactlyOnceWith(
      fake.client,
      user.id,
      "en",
    );
  });

  it("clears local credentials after sign-out fails and enters the fictional demo without Auth", async () => {
    fake.jar.getAll.mockReturnValueOnce([
      { name: "fintwin-session.0", value: "fixture" },
    ]);
    fake.client.auth.signOut.mockRejectedValue(
      new Error("fixture provider unavailable"),
    );

    await goesTo(signOut("en"), "/en/login?status=signed-out");
    expect(fake.client.auth.signOut).toHaveBeenCalledExactlyOnceWith({
      scope: "local",
    });
    expect(fake.forgetAuthCookies).toHaveBeenCalledOnce();
    expect(fake.revalidatePath).toHaveBeenCalledExactlyOnceWith("/en/login");
    expect(fake.forgetAuthCookies).toHaveBeenCalledBefore(fake.revalidatePath);

    fake.authStore.mockResolvedValue(null);
    await goesTo(tryDemo("ar"), "/ar/dashboard");
    expect(fake.client.auth.signOut).toHaveBeenCalledOnce();
    expect(fake.revalidatePath).toHaveBeenCalledOnce();
    expect(fake.jar.set).toHaveBeenCalledExactlyOnceWith(
      demoCookieName,
      demoCookieValue,
      {
        path: "/",
        httpOnly: true,
        secure: true,
        sameSite: "lax",
      },
    );
  });

  it("opens the demo without waiting for the auth provider when there is no account session", async () => {
    fake.jar.getAll.mockReturnValue([
      { name: "fintwin-session", value: "" },
      { name: "fintwin-session-code-verifier.0", value: "fixture" },
    ]);
    fake.authStore.mockImplementation(() => new Promise(() => {}));

    await goesTo(tryDemo("en"), "/en/dashboard");

    expect(fake.authStore).not.toHaveBeenCalled();
    expect(fake.forgetAuthCookies).toHaveBeenCalledOnce();
    expect(fake.jar.set).toHaveBeenCalledWith(
      demoCookieName,
      demoCookieValue,
      expect.objectContaining({ httpOnly: true, sameSite: "lax" }),
    );
  });
});
