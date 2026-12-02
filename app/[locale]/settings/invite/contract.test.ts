import { describe, expect, it } from "vitest";
import { invitationTokenFromFragment, inviteHref } from "./contract";

const token = "0123456789abcdef".repeat(4);

describe("company invitation links", () => {
  it.each(["ar", "en"] as const)(
    "exposes the token only in the %s URL fragment",
    (locale) => {
      const href = new URL(
        inviteHref("https://fin.example.invalid", locale, token),
      );
      expect(href.origin + href.pathname + href.search).toBe(
        `https://fin.example.invalid/${locale}/settings/invite`,
      );
      expect(href.hash).toBe(`#${token}`);
      expect(invitationTokenFromFragment(href.hash)).toBe(token);
    },
  );

  it.each([
    "",
    token,
    `#${token.toUpperCase()}`,
    `#${token} `,
    `#${token}\n`,
    `#token=${token}`,
    `#${token}%20`,
    "#xyz",
  ])("ignores a missing or malformed fragment", (fragment) => {
    expect(invitationTokenFromFragment(fragment)).toBeNull();
  });

  it("rejects invalid tokens at link creation", () => {
    expect(() =>
      inviteHref("https://fin.example.invalid", "ar", "invalid"),
    ).toThrow();
  });
});
