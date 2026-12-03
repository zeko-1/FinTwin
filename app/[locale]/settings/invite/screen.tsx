"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { acceptCompanyInvitation } from "./actions";
import { invitationTokenFromFragment } from "./contract";
import "../account-pages.css";

type Props = {
  ready: boolean;
  loginHref: string;
  dataHref: string;
  accept: (
    token: string,
    confirmation: boolean,
  ) => ReturnType<typeof acceptCompanyInvitation>;
};

const button = "ft-account-button";

function clearFragment() {
  if (!window.location.hash) return;
  window.history.replaceState(
    window.history.state,
    "",
    window.location.pathname,
  );
  // replaceState does not emit hashchange. Keep the localized invite link in sync.
  window.dispatchEvent(new Event("hashchange"));
}

export function InviteScreen({ ready, loginHref, dataHref, accept }: Props) {
  const t = useTranslations("invite");
  const router = useRouter();
  const [token, setToken] = useState<string | null>();
  const [outcome, setOutcome] = useState<
    "idle" | "accepting" | "auth_required" | "unavailable" | "accepted"
  >("idle");
  const [checking, startChecking] = useTransition();
  const submitting = useRef(false);

  useEffect(() => {
    const read = () => {
      const candidate = invitationTokenFromFragment(window.location.hash);
      if (!candidate) clearFragment();
      setToken(candidate);
      setOutcome("idle");
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  async function acceptInvite() {
    if (!token || !ready || submitting.current) return;
    submitting.current = true;
    setOutcome("accepting");
    try {
      const result = await accept(token, true);
      if (result.ok) {
        clearFragment();
        setToken(null);
        setOutcome("accepted");
        router.replace(dataHref);
      } else if (result.error === "invalid") {
        clearFragment();
        setToken(null);
        setOutcome("idle");
      } else {
        setOutcome(result.error);
      }
    } catch {
      setOutcome("unavailable");
    } finally {
      submitting.current = false;
    }
  }

  return (
    <main className="site-width ft-account-page">
      <section
        aria-labelledby="invite-title"
        className="ft-stage ft-account-panel"
      >
        <h1
          id="invite-title"
          className="ft-glass-inset ft-account-heading text-[length:var(--ft-type-title)] font-semibold leading-snug"
        >
          {t("title")}
        </h1>
        {outcome === "accepted" ? (
          <p role="status" className="ft-account-note">
            {t("accepted")}
          </p>
        ) : token === undefined ? (
          <p role="status">{t("reading")}</p>
        ) : !token ? (
          <p role="alert" className="ft-account-note ft-account-error">
            {t("invalid")}
          </p>
        ) : !ready || outcome === "auth_required" ? (
          <>
            <p className="ft-account-muted leading-relaxed">
              {t("signInHint")}
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href={loginHref}
                target="_blank"
                rel="noopener noreferrer"
                className={`${button} ft-account-primary`}
              >
                {t("openSignIn")}
              </a>
              <button
                type="button"
                disabled={checking}
                onClick={() =>
                  startChecking(() => {
                    setOutcome("idle");
                    router.refresh();
                  })
                }
                className={button}
              >
                {t(checking ? "checking" : "recheck")}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="ft-account-muted leading-relaxed">
              {t("confirmHint")}
            </p>
            {outcome === "unavailable" && (
              <p role="alert" className="ft-account-note ft-account-error">
                {t("unavailable")}
              </p>
            )}
            <button
              type="button"
              disabled={outcome === "accepting" || checking}
              onClick={() => void acceptInvite()}
              className={`${button} ft-account-primary justify-self-start`}
            >
              {t(outcome === "accepting" ? "accepting" : "accept")}
            </button>
          </>
        )}
      </section>
    </main>
  );
}
