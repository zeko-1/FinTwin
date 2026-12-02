"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type FormEvent,
} from "react";
import type { Membership } from "@/modules/schemas";

type MemberRole = Membership["role"];
type InvitationRole = Exclude<MemberRole, "owner">;
type Member = Pick<Membership, "userId" | "role">;
export type MemberFailure = {
  ok: false;
  error: "invalid" | "denied" | "unavailable" | "last_owner";
};
type MemberChange = { ok: true } | MemberFailure;

export type MemberManagement = {
  companyId: string;
  actorId: string;
  members: readonly Member[] | null;
  invitationRoles?: readonly InvitationRole[];
  createInvitationAction?: (
    role: InvitationRole,
  ) => Promise<{ ok: true; link: string } | MemberFailure>;
  changeRoleAction?: (
    userId: string,
    role: MemberRole,
  ) => Promise<MemberChange>;
  removeMemberAction?: (userId: string) => Promise<MemberChange>;
};

const roles = ["owner", "editor", "viewer"] as const;
const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soil";
const control = `min-h-11 max-w-full rounded-lg border border-soil/75 ps-3 pe-3 py-2 disabled:cursor-not-allowed disabled:opacity-60 ${focus}`;
const button = `${control} inline-flex items-center text-[length:var(--ft-type-body)] font-medium`;
const primary = `${button} bg-accent hover:bg-[#b7c9dc]`;
const muted = `${button} bg-[#ddcbba] hover:bg-[#e9dac8]`;
const danger = `${button} bg-[#e7c8b8] text-[#4d0e12] hover:bg-[#e8bcb0]`;
const input = `${control} min-w-0 bg-[#e1d2c3] text-base`;

function MemberRow({
  member,
  self,
  lastOwner,
  busy,
  changeRole,
  removeMember,
}: {
  member: Member;
  self: boolean;
  lastOwner: boolean;
  busy: boolean;
  changeRole?: (role: MemberRole) => Promise<void>;
  removeMember?: () => Promise<void>;
}) {
  const t = useTranslations("settings");
  const roleId = useId();
  const [role, setRole] = useState<MemberRole>(member.role);
  const disabled = busy || lastOwner;

  function saveRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || role === member.role) return;
    void changeRole?.(role);
  }

  return (
    <li className="ft-glass-inset space-y-2 rounded-xl border p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <p className="font-medium">
            {t(self ? "members.you" : "members.memberId")}
          </p>
          <bdi
            className="block break-all text-[length:var(--ft-type-caption)] text-soil"
            dir="ltr"
          >
            {member.userId}
          </bdi>
        </div>
        <span className="rounded-lg border border-soil/40 bg-[#e1d2c3] ps-2 pe-2 py-1 text-[length:var(--ft-type-caption)] font-semibold">
          {t(`roles.${member.role}`)}
        </span>
      </div>
      {lastOwner && (
        <p className="font-medium text-[#4d0e12]">{t("members.lastOwner")}</p>
      )}
      {changeRole && (
        <form
          method="post"
          onSubmit={saveRole}
          className="flex flex-wrap items-end gap-2"
        >
          <div className="grid min-w-0 gap-1">
            <label className="font-medium" htmlFor={roleId}>
              {t("members.newRole")}
            </label>
            <select
              id={roleId}
              value={role}
              className={input}
              disabled={disabled}
              onChange={(event) => {
                const selected = roles.find(
                  (value) => value === event.target.value,
                );
                if (selected) setRole(selected);
              }}
            >
              {roles.map((value) => (
                <option key={value} value={value}>
                  {t(`roles.${value}`)}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className={muted}
            disabled={disabled || role === member.role}
          >
            {t("members.saveRole")}
          </button>
        </form>
      )}
      {removeMember &&
        (lastOwner ? (
          <button type="button" className={danger} disabled>
            {t("members.remove")}
          </button>
        ) : (
          <details>
            <summary
              className={`min-h-11 cursor-pointer content-center font-semibold text-[#4d0e12] ${focus}`}
            >
              {t("members.remove")}
            </summary>
            <p className="mb-2">
              {t(self ? "members.removeSelfHint" : "members.removeHint")}
            </p>
            <button
              type="button"
              className={danger}
              disabled={disabled}
              onClick={() => void removeMember()}
            >
              {t("members.confirmRemove")}
            </button>
          </details>
        ))}
    </li>
  );
}

export function MembersPanel({
  management,
  canManage,
  disabled,
}: {
  management: MemberManagement;
  canManage: boolean;
  disabled: boolean;
}) {
  const t = useTranslations("settings");
  const router = useRouter();
  const [refreshing, refresh] = useTransition();
  const [pending, setPending] = useState<"inviting" | "saving" | null>(null);
  const [feedback, setFeedback] = useState<
    "roleSaved" | "memberRemoved" | null
  >(null);
  const [error, setError] = useState<MemberFailure["error"] | null>(null);
  const [link, setLink] = useState("");
  const [copyStatus, setCopyStatus] = useState<
    "copied" | "copyManually" | null
  >(null);
  const inviteField = useRef<HTMLInputElement>(null);
  const busy = disabled || refreshing || pending !== null;
  const {
    actorId,
    members,
    invitationRoles,
    createInvitationAction,
    changeRoleAction,
    removeMemberAction,
  } = management;
  const ownerCount = members?.filter(({ role }) => role === "owner").length;

  useEffect(() => {
    if (link) inviteField.current?.focus();
  }, [link]);

  async function createInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || !createInvitationAction || !invitationRoles || busy)
      return;
    const rawRole = new FormData(event.currentTarget).get("role");
    const role = invitationRoles.find((value) => value === rawRole);
    if (!role) return;
    setError(null);
    setFeedback(null);
    setCopyStatus(null);
    setLink("");
    setPending("inviting");
    try {
      const result = await createInvitationAction(role);
      if (result.ok) setLink(result.link);
      else setError(result.error);
    } catch {
      setError("unavailable");
    } finally {
      setPending(null);
    }
  }

  async function updateMember(
    action: () => Promise<MemberChange>,
    completed: "roleSaved" | "memberRemoved",
  ) {
    if (!canManage || busy) return;
    setError(null);
    setFeedback(null);
    setPending("saving");
    try {
      const result = await action();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setFeedback(completed);
      refresh(() => router.refresh());
    } catch {
      setError("unavailable");
    } finally {
      setPending(null);
    }
  }

  async function copyLink() {
    if (!canManage || !link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopyStatus("copied");
    } catch {
      inviteField.current?.focus();
      inviteField.current?.select();
      setCopyStatus("copyManually");
    }
  }

  return (
    <section
      className="ft-glass space-y-3 rounded-2xl border p-4 text-[length:var(--ft-type-body)] leading-relaxed sm:p-5"
      aria-labelledby="settings-members"
    >
      <h2
        id="settings-members"
        className="text-[length:var(--ft-type-section)] font-semibold leading-snug"
      >
        {t("members.title")}
      </h2>
      {error && (
        <p role="alert" className="font-semibold text-[#4d0e12]">
          {t(`members.errors.${error}`)}
        </p>
      )}
      <p role="status" className="empty:hidden">
        {pending
          ? t(`members.${pending}`)
          : feedback && t(`members.${feedback}`)}
      </p>
      {!members?.length ? (
        <p role="status">{t("members.unavailable")}</p>
      ) : (
        <>
          {!canManage && <p>{t("members.selfOnly")}</p>}
          <ul className="space-y-2">
            {members.map((member) => {
              const lastOwner =
                canManage && member.role === "owner" && ownerCount === 1;
              return (
                <MemberRow
                  key={`${member.userId}:${member.role}`}
                  member={member}
                  self={member.userId === actorId}
                  lastOwner={lastOwner}
                  busy={busy}
                  changeRole={
                    canManage && changeRoleAction
                      ? (role) =>
                          updateMember(
                            () => changeRoleAction(member.userId, role),
                            "roleSaved",
                          )
                      : undefined
                  }
                  removeMember={
                    canManage && removeMemberAction
                      ? () =>
                          updateMember(
                            () => removeMemberAction(member.userId),
                            "memberRemoved",
                          )
                      : undefined
                  }
                />
              );
            })}
          </ul>
          {canManage && createInvitationAction && !!invitationRoles?.length && (
            <div className="ft-glass-inset space-y-2 rounded-xl border p-3">
              <h3 className="text-[length:var(--ft-type-section)] font-semibold leading-snug">
                {t("members.inviteTitle")}
              </h3>
              <p>{t("members.inviteHint")}</p>
              <p>{t("members.promoteAfterJoin")}</p>
              <form
                method="post"
                onSubmit={createInvite}
                className="flex flex-wrap items-end gap-2"
              >
                <div className="grid min-w-0 gap-1">
                  <label className="font-medium" htmlFor="invited-member-role">
                    {t("members.inviteRole")}
                  </label>
                  <select
                    id="invited-member-role"
                    name="role"
                    required
                    defaultValue=""
                    className={input}
                    disabled={busy}
                  >
                    <option value="" disabled>
                      {t("members.chooseRole")}
                    </option>
                    {invitationRoles.map((role) => (
                      <option key={role} value={role}>
                        {t(`roles.${role}`)}
                      </option>
                    ))}
                  </select>
                </div>
                <button type="submit" className={primary} disabled={busy}>
                  {t("members.createInvite")}
                </button>
              </form>
              {link && (
                <div className="grid gap-2">
                  <label className="font-medium" htmlFor="new-invitation-link">
                    {t("members.inviteLink")}
                  </label>
                  <input
                    id="new-invitation-link"
                    dir="ltr"
                    ref={inviteField}
                    readOnly
                    value={link}
                    className={`${input} w-full`}
                  />
                  <button
                    type="button"
                    className={`${muted} w-fit`}
                    onClick={() => void copyLink()}
                  >
                    {t("members.copyInvite")}
                  </button>
                  <p role="status" className="empty:hidden">
                    {copyStatus && t(`members.${copyStatus}`)}
                  </p>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
