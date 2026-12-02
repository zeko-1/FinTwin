import { createClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { listCompanyMembers } from "./members";
import type { Membership } from "@/modules/schemas";

const origin = "https://member-contract.invalid";
const actor = "12000000-0000-4000-8000-0000000000a1";
const peer = "12000000-0000-4000-8000-0000000000a2";
const tenant = "12000000-0000-4000-8000-0000000000b1";
const foreignTenant = "12000000-0000-4000-8000-0000000000b2";
const roleScope = (role: Membership["role"]) => ({
  companyId: tenant,
  userId: actor,
  role,
});
const row = (userId: string, role: string, companyId = tenant) => ({
  company_id: companyId,
  user_id: userId,
  role,
});

function clientWith(handle: (url: URL) => Response) {
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    expect(request.method).toBe("GET");
    expect(url.origin).toBe(origin);
    expect(url.pathname).toBe("/rest/v1/memberships");
    return handle(url);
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
        id: actor.toUpperCase(),
        aud: "authenticated",
        created_at: "2025-03-31T12:00:00.000Z",
        app_metadata: {},
        user_metadata: {},
      },
    },
    error: null,
  });
  return { client, fetch, getUser };
}

describe("tenant roster", () => {
  it("queries exactly the owner's company and returns role and member IDs only", async () => {
    const { client, fetch, getUser } = clientWith((url) => {
      expect(url.searchParams.get("company_id")).toBe(`eq.${tenant}`);
      expect(url.searchParams.get("select")).toBe("company_id,user_id,role");
      expect(url.searchParams.has("user_id")).toBe(false);
      return Response.json([row(actor, "owner"), row(peer, "editor")]);
    });
    await expect(
      listCompanyMembers(client, {
        ...roleScope("owner"),
        companyId: tenant.toUpperCase(),
      }),
    ).resolves.toEqual([
      { userId: actor, role: "owner" },
      { userId: peer, role: "editor" },
    ]);
    expect(getUser).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledOnce();
  });

  it.each(["editor", "viewer"] as const)(
    "queries only the actor's row for %s",
    async (role) => {
      const { client } = clientWith((url) => {
        expect(url.searchParams.get("company_id")).toBe(`eq.${tenant}`);
        expect(url.searchParams.get("user_id")).toBe(`eq.${actor}`);
        return Response.json([row(actor, role)]);
      });
      await expect(
        listCompanyMembers(client, roleScope(role)),
      ).resolves.toEqual([{ userId: actor, role }]);
    },
  );

  it("does not query a malformed scope, different actor or invalid session", async () => {
    const { client, fetch, getUser } = clientWith(() => Response.json([]));
    await expect(
      listCompanyMembers(client, {
        ...roleScope("owner"),
        companyId: "invalid",
      }),
    ).rejects.toThrow("company_members_invalid_input");
    await expect(
      listCompanyMembers(client, { ...roleScope("owner"), userId: peer }),
    ).rejects.toThrow("company_members_auth_required");
    getUser.mockRejectedValue(new Error("fixture auth error"));
    await expect(
      listCompanyMembers(client, roleScope("owner")),
    ).rejects.toThrow("company_members_auth_required");
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(
    [
      [row(actor, "owner"), row(peer, "editor", foreignTenant)],
      [row(actor, "owner"), row(peer, "invalid")],
      [row(actor, "owner"), row(actor, "owner")],
      [row(peer, "owner")],
      [row(actor, "viewer")],
    ].map((members) => ({ members })),
  )(
    "rejects malformed, foreign or stale-owner rows %#",
    async ({ members }) => {
      const { client } = clientWith(() => Response.json(members));
      await expect(
        listCompanyMembers(client, roleScope("owner")),
      ).rejects.toThrow(/^company_members_unavailable$/u);
    },
  );

  it("rejects a scope whose actor was promoted and never returns peers to a non-owner scope", async () => {
    const { client } = clientWith(() =>
      Response.json([row(actor, "owner"), row(peer, "viewer")]),
    );
    await expect(
      listCompanyMembers(client, roleScope("editor")),
    ).rejects.toThrow(/^company_members_unavailable$/u);
  });

  it("returns a fixed failure without provider details", async () => {
    const { client } = clientWith(() =>
      Response.json(
        { code: "42501", message: "fixture-only internals" },
        { status: 403 },
      ),
    );
    await expect(
      listCompanyMembers(client, roleScope("owner")),
    ).rejects.toThrow(/^company_members_unavailable$/u);
  });
});
