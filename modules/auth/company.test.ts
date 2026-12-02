import { createClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { companyNameSchema, createCompany, listCompanies } from "./company";

const userId = "12000000-0000-4000-8000-0000000000a1";
const companyId = "12000000-0000-4000-8000-0000000000b1";
const anotherId = "12000000-0000-4000-8000-0000000000b2";
const origin = "https://company-contract.invalid";
const timestamp = "2025-03-31T12:00:00+00:00";
const membershipRow = {
  company_id: companyId,
  user_id: userId,
  role: "owner",
  companies: {
    id: companyId,
    name: "شركة تجريبية",
    created_by: userId,
    created_at: timestamp,
  },
};

function clientWith(
  handler: (request: Request) => Response | Promise<Response>,
) {
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    expect(new URL(request.url).origin).toBe(origin);
    return handler(request);
  });
  const client = createClient(origin, "sb_publishable_fixture_only", {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: { fetch },
  });
  const getUser = vi.spyOn(client.auth, "getUser").mockResolvedValue({
    data: {
      user: {
        id: userId.toUpperCase(),
        aud: "authenticated",
        created_at: timestamp,
        user_metadata: {},
        app_metadata: {},
      },
    },
    error: null,
  });
  return { client, fetch, getUser };
}

describe("company onboarding identity", () => {
  it("queries only the verified user's memberships and maps the embedded company", async () => {
    const { client, fetch, getUser } = clientWith((request) => {
      const url = new URL(request.url);
      expect(request.method).toBe("GET");
      expect(url.pathname).toBe("/rest/v1/memberships");
      expect(url.searchParams.get("select")).toBe(
        "company_id,user_id,role,companies!inner(id,name,created_by,created_at)",
      );
      expect(url.searchParams.get("user_id")).toBe(`eq.${userId}`);
      expect(url.searchParams.has("company_id")).toBe(false);
      return Response.json([membershipRow]);
    });
    await expect(listCompanies(client)).resolves.toStrictEqual([
      {
        company: {
          id: companyId,
          name: membershipRow.companies.name,
          createdBy: userId,
          createdAt: timestamp,
        },
        membership: { companyId, userId, role: "owner" },
      },
    ]);
    expect(getUser).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("checks an exact tenant UUID and lets RLS return no memberships", async () => {
    const { client, fetch } = clientWith((request) => {
      const params = new URL(request.url).searchParams;
      expect(params.get("user_id")).toBe(`eq.${userId}`);
      expect(params.get("company_id")).toBe(`eq.${anotherId}`);
      return Response.json([]);
    });
    await expect(
      listCompanies(client, anotherId.toUpperCase()),
    ).resolves.toEqual([]);
    await expect(listCompanies(client, "demo-company")).rejects.toThrow(
      "company_invalid_input",
    );
    expect(fetch).toHaveBeenCalledOnce();
  });

  it.each([
    { ...membershipRow, user_id: anotherId },
    { ...membershipRow, company_id: anotherId },
    { ...membershipRow, role: "superuser" },
    { ...membershipRow, companies: null },
  ])("rejects foreign or malformed membership responses %#", async (row) => {
    const { client } = clientWith(() => Response.json([row]));
    await expect(listCompanies(client, companyId)).rejects.toThrow(
      "company_unavailable",
    );
  });

  it("does not return a valid company when it differs from the requested tenant", async () => {
    const { client } = clientWith(() => Response.json([membershipRow]));
    await expect(listCompanies(client, anotherId)).rejects.toThrow(
      "company_unavailable",
    );
  });

  it("calls the atomic company RPC with just the trimmed name", async () => {
    const { client, fetch, getUser } = clientWith(async (request) => {
      expect(request.method).toBe("POST");
      expect(new URL(request.url).pathname).toBe("/rest/v1/rpc/create_company");
      expect(await request.json()).toEqual({
        name: membershipRow.companies.name,
      });
      return Response.json(companyId.toUpperCase());
    });
    await expect(
      createCompany(client, `  ${membershipRow.companies.name}\n`),
    ).resolves.toBe(companyId);
    expect(getUser).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("rejects invalid company names before a request", async () => {
    const { client, fetch } = clientWith(() => Response.json(companyId));
    for (const name of [" ", "x".repeat(121), "bad\0name", "bad\uD800", 25]) {
      await expect(createCompany(client, name)).rejects.toThrow(
        "company_invalid_input",
      );
    }
    expect(companyNameSchema.parse(" شركة 🚀 ")).toBe("شركة 🚀");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("never lists or creates when Auth cannot verify a user", async () => {
    const { client, fetch, getUser } = clientWith(() => Response.json([]));
    getUser.mockRejectedValue(new Error("fixture authentication failure"));
    await expect(listCompanies(client)).rejects.toThrow(
      "company_auth_required",
    );
    await expect(createCompany(client, "Test company")).rejects.toThrow(
      "company_auth_required",
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does not expose provider errors or accept a malformed new ID", async () => {
    const malformed = clientWith(() => Response.json({ id: companyId }));
    const rejected = clientWith(() =>
      Response.json(
        { code: "42501", message: "fixture provider details" },
        { status: 403 },
      ),
    );
    for (const { client } of [malformed, rejected]) {
      await expect(createCompany(client, "Test company")).rejects.toThrow(
        /^company_unavailable$/u,
      );
    }
    await expect(listCompanies(rejected.client)).rejects.toThrow(
      /^company_unavailable$/u,
    );
  });
});
