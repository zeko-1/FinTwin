import { createRequire } from "node:module";
import { NextIntlClientProvider } from "next-intl";
import type { ComponentProps, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { AppLocale } from "@/app/locales";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import type { MemberManagement } from "./members-panel";
import { SettingsScreen } from "./settings-screen";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const require = createRequire(import.meta.url);
const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (node: ReactNode) => string;
};
const actorId = "42e30b31-bec7-41fe-987a-840c5f4f51d9";
const otherId = "280182c8-a8ee-4fbf-a300-be2cbdebf17f";
const companyId = "497911cc-047f-4602-996d-9aeac877d7b1";

function view(
  locale: AppLocale,
  {
    role,
    members,
    workspaceSelection,
  }: {
    role: "owner" | "editor" | "viewer";
    members: MemberManagement["members"];
    workspaceSelection?: ComponentProps<
      typeof SettingsScreen
    >["workspaceSelection"];
  },
) {
  const messages = locale === "ar" ? ar : en;
  const callbacks = {
    createInvitationAction: vi.fn(
      async () => ({ ok: true, link: "https://example.test/invite" }) as const,
    ),
    changeRoleAction: vi.fn(async () => ({ ok: true }) as const),
    removeMemberAction: vi.fn(async () => ({ ok: true }) as const),
  };
  const html = renderToStaticMarkup(
    <NextIntlClientProvider
      timeZone="UTC"
      locale={locale}
      messages={{ settings: messages.settings }}
    >
      <SettingsScreen
        locale={locale}
        company={{ name: "Fictional company", role }}
        memberManagement={{
          companyId,
          actorId,
          members,
          invitationRoles: ["editor", "viewer"],
          ...callbacks,
        }}
        workspaceSelection={workspaceSelection}
      />
    </NextIntlClientProvider>,
  );
  for (const callback of Object.values(callbacks))
    expect(callback).not.toHaveBeenCalled();
  return { html, copy: messages.settings };
}

describe.each(["ar", "en"] as const)("Settings membership (%s)", (locale) => {
  it("shows the owner the roster and protects the last owner from demotion and removal", () => {
    const { html, copy } = view(locale, {
      role: "owner",
      members: [
        { userId: actorId, role: "owner" },
        { userId: otherId, role: "viewer" },
      ],
    });
    const rows = html.match(/<li\b[\s\S]*?<\/li>/gu) ?? [];
    const owner = rows.find((row) => row.includes(actorId));
    const viewer = rows.find((row) => row.includes(otherId));
    expect(owner).toContain(copy.members.you);
    expect(owner).toContain(copy.members.lastOwner);
    expect(owner).toMatch(/<select\b[^>]*disabled/u);
    expect(owner).not.toContain(copy.members.confirmRemove);
    expect(viewer).toContain(copy.members.confirmRemove);
    expect(viewer).toContain('value="owner"');
    const invite = html.match(
      /<select\b[^>]*name="role"[^>]*>[\s\S]*?<\/select>/u,
    )?.[0];
    expect(invite).toContain('value="viewer"');
    expect(invite).toContain('value="editor"');
    expect(invite).not.toContain('value="owner"');
    expect(html).toContain(copy.members.promoteAfterJoin);
    expect(html).not.toContain('id="new-invitation-link"');
  });

  it.each(["viewer", "editor"] as const)(
    "shows only read-only membership controls to a %s",
    (role) => {
      const { html, copy } = view(locale, {
        role,
        members: [{ userId: actorId, role }],
      });
      expect(html).toContain(copy.members.selfOnly);
      expect(html).toContain(actorId);
      expect(html).not.toContain(copy.members.createInvite);
      expect(html).not.toContain(copy.members.saveRole);
      expect(html).not.toContain(copy.members.confirmRemove);
    },
  );

  it("does not offer management when the roster is unavailable", () => {
    const { html, copy } = view(locale, { role: "owner", members: null });
    expect(html).toContain(copy.members.unavailable);
    expect(html).not.toContain(copy.members.createInvite);
  });

  it("shows the current workspace alongside the other authorized options", () => {
    const selectAction = vi.fn(async () => ({ ok: true }) as const);
    const { html, copy } = view(locale, {
      role: "viewer",
      members: [{ userId: actorId, role: "viewer" }],
      workspaceSelection: {
        currentId: companyId,
        companies: [
          { id: companyId, name: "Current test company" },
          { id: otherId, name: "Another test company" },
        ],
        selectAction,
      },
    });
    expect(html).toContain(copy.workspace.choose);
    const selected = html.match(/<option\b[^>]*\bselected=""[^>]*>/u)?.[0];
    expect(selected).toContain(`value="${companyId}"`);
    expect(html).toContain("Another test company");
    expect(selectAction).not.toHaveBeenCalled();
  });
});
