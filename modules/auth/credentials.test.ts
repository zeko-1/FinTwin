import { describe, expect, it } from "vitest";
import { parseSignInCredentials, parseSignUpCredentials } from "./credentials";

const email = "fixture@example.invalid";

function credentials(password: string, confirmation?: string) {
  const form = new FormData();
  form.set("email", email);
  form.set("password", password);
  if (confirmation !== undefined) form.set("confirmPassword", confirmation);
  return form;
}

describe("email credentials", () => {
  it("accepts an existing short sign-in password and preserves spaces", () => {
    const password = " a ";
    expect(parseSignInCredentials(credentials(password))).toEqual({
      success: true,
      email,
      password,
    });
    expect(parseSignInCredentials(credentials(""))).toStrictEqual({
      success: false,
      status: "invalid-password",
    });
    expect(parseSignInCredentials(credentials("a".repeat(1024))).success).toBe(
      true,
    );
    expect(parseSignInCredentials(credentials("a".repeat(1025)))).toStrictEqual(
      { success: false, status: "invalid-password" },
    );
  });

  it("requires exactly one text email and password field", () => {
    const duplicateEmail = credentials("fixture");
    duplicateEmail.append("email", email);
    expect(parseSignInCredentials(duplicateEmail)).toStrictEqual({
      success: false,
      status: "invalid-email",
    });

    const malformedEmail = credentials("fixture");
    malformedEmail.set("email", "not-an-address");
    expect(parseSignUpCredentials(malformedEmail)).toStrictEqual({
      success: false,
      status: "invalid-email",
    });

    const duplicatePassword = credentials("test fixture", "test fixture");
    duplicatePassword.append("password", "test fixture");
    expect(parseSignUpCredentials(duplicatePassword)).toStrictEqual({
      success: false,
      status: "invalid-password",
    });

    const file = credentials("ignored");
    file.set("password", new Blob(["fixture"]), "fixture.txt");
    expect(parseSignInCredentials(file)).toStrictEqual({
      success: false,
      status: "invalid-password",
    });
  });

  it("counts characters as code points and enforces the exact UTF-8 byte limit", () => {
    for (const n of [7, 19]) {
      const password = "🧪".repeat(n);
      expect(
        parseSignUpCredentials(credentials(password, password)),
      ).toStrictEqual({ success: false, status: "invalid-password" });
    }
    for (const password of ["🧪".repeat(8), "🧪".repeat(18), "a".repeat(72)]) {
      expect(parseSignUpCredentials(credentials(password, password))).toEqual({
        success: true,
        email,
        password,
      });
    }
  });

  it("requires exactly one matching confirmation without normalizing characters or spaces", () => {
    const password = " Fintwin-é ";
    for (const confirmation of [
      undefined,
      password.trim(),
      password.normalize("NFD"),
    ])
      expect(
        parseSignUpCredentials(credentials(password, confirmation)),
      ).toStrictEqual({ success: false, status: "password-mismatch" });

    const duplicateConfirmation = credentials(password, password);
    duplicateConfirmation.append("confirmPassword", password);
    expect(parseSignUpCredentials(duplicateConfirmation)).toStrictEqual({
      success: false,
      status: "password-mismatch",
    });
    expect(
      parseSignUpCredentials(credentials(password, password)),
    ).toStrictEqual({ success: true, email, password });
  });
});
