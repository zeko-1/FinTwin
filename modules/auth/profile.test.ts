import { createClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import {
  readOrCreateProfile,
  readProfile,
  recordAiNoticeAcceptance,
  recordTestTermsAcceptance,
  saveProfileLocale,
} from "./profile";

const userId = "12000000-0000-4000-8000-0000000000a1";
const origin = "https://profile-contract.invalid";
const acceptedAt = "2025-03-31T12:00:00.000Z";
const profileRow = {
  user_id: userId,
  locale: "en",
  terms_accepted_at: null,
  test_terms_accepted_at: null,
  ai_notice_accepted_at: null,
};

function clientWith(
  handler: (request: Request) => Response | Promise<Response>,
) {
  const fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.origin !== origin || url.pathname !== "/rest/v1/profiles")
      throw new Error("Unexpected mocked profile request.");
    return Promise.resolve(handler(request));
  });
  const client = createClient(origin, "sb_publishable_fixture_only", {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: { fetch },
  });
  return { client, fetch };
}

describe("verified-session profiles", () => {
  it("initializes only the verified ID and locale once and reads the saved language", async () => {
    let created = false;
    const { client, fetch } = clientWith(async (request) => {
      if (request.method === "POST") {
        const body: unknown = await request.json();
        expect(body).toStrictEqual({ user_id: userId, locale: "en" });
        created = true;
        return Response.json(profileRow, { status: 201 });
      }
      expect(request.method).toBe("GET");
      expect(new URL(request.url).searchParams.get("user_id")).toBe(
        `eq.${userId}`,
      );
      return Response.json(created ? [profileRow] : []);
    });
    await expect(
      readOrCreateProfile(client, userId.toUpperCase(), "en"),
    ).resolves.toStrictEqual({ userId, locale: "en" });
    await expect(
      readOrCreateProfile(client, userId, "ar"),
    ).resolves.toStrictEqual({ userId, locale: "en" });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("reads the existing profile after a concurrent initialization", async () => {
    let reads = 0;
    const { client, fetch } = clientWith((request) => {
      if (request.method === "POST")
        return Response.json(
          { code: "23505", message: "fixture duplicate error" },
          { status: 409 },
        );
      reads += 1;
      return Response.json(
        reads === 1 ? [] : [{ ...profileRow, terms_accepted_at: acceptedAt }],
      );
    });
    await expect(
      readOrCreateProfile(client, userId, "ar"),
    ).resolves.toStrictEqual({
      userId,
      locale: "en",
      termsAcceptedAt: acceptedAt,
    });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("updates only the locale for the verified user and retains acceptance fields", async () => {
    const { client, fetch } = clientWith(async (request) => {
      expect(request.method).toBe("PATCH");
      expect(new URL(request.url).searchParams.get("user_id")).toBe(
        `eq.${userId}`,
      );
      const body: unknown = await request.json();
      expect(body).toStrictEqual({ locale: "ar" });
      return Response.json([
        {
          ...profileRow,
          locale: "ar",
          terms_accepted_at: acceptedAt,
          test_terms_accepted_at: acceptedAt,
          ai_notice_accepted_at: acceptedAt,
        },
      ]);
    });
    await expect(
      saveProfileLocale(client, userId, "ar"),
    ).resolves.toStrictEqual({
      userId,
      locale: "ar",
      termsAcceptedAt: acceptedAt,
      testTermsAcceptedAt: acceptedAt,
      aiNoticeAcceptedAt: acceptedAt,
    });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it.each([
    [
      "test_terms_accepted_at",
      "testTermsAcceptedAt",
      recordTestTermsAcceptance,
    ],
    ["ai_notice_accepted_at", "aiNoticeAcceptedAt", recordAiNoticeAcceptance],
  ] as const)(
    "records %s once and returns the original timestamp on retry",
    async (column, field, recordAcceptance) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      try {
        let storedAt: string | null = null;
        const { client, fetch } = clientWith(async (request) => {
          const filter = new URL(request.url).searchParams;
          expect(filter.get("user_id")).toBe(`eq.${userId}`);
          if (request.method === "PATCH") {
            expect(filter.get(column)).toBe("is.null");
            const submitted = new Date().toISOString();
            const body: unknown = await request.json();
            expect(body).toStrictEqual({ [column]: submitted });
            if (storedAt !== null) return Response.json([]);
            storedAt = submitted;
          } else {
            expect(request.method).toBe("GET");
          }
          return Response.json([{ ...profileRow, [column]: storedAt }]);
        });
        vi.setSystemTime(new Date(acceptedAt));
        const recorded = await recordAcceptance(client, userId);
        expect(recorded).toStrictEqual({
          userId,
          locale: "en",
          [field]: acceptedAt,
        });
        vi.setSystemTime(new Date("2025-04-01T12:00:00.000Z"));
        await expect(recordAcceptance(client, userId)).resolves.toStrictEqual(
          recorded,
        );
        expect(fetch).toHaveBeenCalledTimes(3);
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it("checks consent without creating or mutating a missing profile", async () => {
    const { client, fetch } = clientWith((request) => {
      expect(request.method).toBe("GET");
      expect(new URL(request.url).searchParams.get("user_id")).toBe(
        `eq.${userId}`,
      );
      return Response.json([]);
    });
    await expect(readProfile(client, userId.toUpperCase())).resolves.toBeNull();
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("validates input before accessing profiles", async () => {
    const { client, fetch } = clientWith(() => Response.json([]));
    await expect(
      readOrCreateProfile(client, "not-a-uuid", "ar"),
    ).rejects.toThrow(/^profile_invalid_input$/u);
    await expect(
      saveProfileLocale(client, userId, "de" as "ar"),
    ).rejects.toThrow(/^profile_invalid_input$/u);
    await expect(
      recordTestTermsAcceptance(client, "not-a-uuid"),
    ).rejects.toThrow(/^profile_invalid_input$/u);
    await expect(readProfile(client, "not-a-uuid")).rejects.toThrow(
      /^profile_invalid_input$/u,
    );
    await expect(
      recordAiNoticeAcceptance(client, "not-a-uuid"),
    ).rejects.toThrow(/^profile_invalid_input$/u);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    { ...profileRow, user_id: "12000000-0000-4000-8000-0000000000a2" },
    { ...profileRow, terms_accepted_at: "invalid-date" },
    { ...profileRow, test_terms_accepted_at: "invalid-date" },
    { ...profileRow, ai_notice_accepted_at: "invalid-date" },
  ])("rejects an unexpected profile as a generic failure", async (row) => {
    const { client, fetch } = clientWith(() => Response.json([row]));
    await expect(readOrCreateProfile(client, userId, "ar")).rejects.toThrow(
      /^profile_unavailable$/u,
    );
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("reports a denial without provider error details", async () => {
    const { client } = clientWith(() =>
      Response.json(
        { code: "42501", message: "fixture provider details" },
        { status: 403 },
      ),
    );
    await expect(saveProfileLocale(client, userId, "en")).rejects.toThrow(
      /^profile_unavailable$/u,
    );
  });
});
