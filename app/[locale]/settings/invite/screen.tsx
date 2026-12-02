"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { acceptCompanyInvitation } from "./actions";
import { invitationTokenFromFragment } from "./contract";

type Props = {
  ready: boolean;
  loginHref: string;
  dataHref: string;
  accept: (
    token: string,
    confirmation: boolean,
  ) => ReturnType<typeof acceptCompanyInvitation>;
};

const button =
  "inline-flex min-h-11 items-center justify-center rounded-lg border border-soil/75 ps-4 pe-4 py-2 text-[length:var(--ft-type-body)] font-medium disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soil";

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
    <main className="site-width py-8 ps-5 pe-5 sm:py-12 sm:ps-8 sm:pe-8">
      <section
        aria-labelledby="invite-title"
        className="ft-glass grid max-w-2xl gap-3 rounded-2xl border p-5 text-[length:var(--ft-type-body)] leading-relaxed sm:p-7"
      >
        <h1
          id="invite-title"
          className="text-[length:var(--ft-type-title)] font-semibold leading-snug"
        >
          {t("title")}
        </h1>
        {outcome === "accepted" ? (
          <p role="status" className="ft-glass-inset rounded-xl border p-3">
            {t("accepted")}
          </p>
        ) : token === undefined ? (
          <p role="status">{t("reading")}</p>
        ) : !token ? (
          <p role="alert" className="font-medium text-[#4d0e12]">
            {t("invalid")}
          </p>
        ) : !ready || outcome === "auth_required" ? (
          <>
            <p className="leading-relaxed text-soil">{t("signInHint")}</p>
            <div className="flex flex-wrap gap-2">
              <a
                href={loginHref}
                target="_blank"
                rel="noopener noreferrer"
                className={`${button} bg-accent hover:bg-[#b7c9dc]`}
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
                className={`${button} bg-[#ddcbba] hover:bg-[#e9dac8]`}
              >
                {t(checking ? "checking" : "recheck")}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="leading-relaxed text-soil">{t("confirmHint")}</p>
            {outcome === "unavailable" && (
              <p role="alert" className="font-medium text-[#4d0e12]">
                {t("unavailable")}
              </p>
            )}
            <button
              type="button"
              disabled={outcome === "accepting" || checking}
              onClick={() => void acceptInvite()}
              className={`${button} w-fit bg-accent hover:bg-[#b7c9dc]`}
            >
              {t(outcome === "accepting" ? "accepting" : "accept")}
            </button>
          </>
        )}
      </section>
    </main>
  );
}
