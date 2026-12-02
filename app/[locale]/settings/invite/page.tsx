import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import {
  getMessages,
  getTranslations,
  setRequestLocale,
} from "next-intl/server";
import { routing } from "@/app/locales";
import { authPaths } from "@/modules/auth/config";
import { getLoginState } from "@/modules/auth/next-server";
import { acceptCompanyInvitation } from "./actions";
import { InviteScreen } from "./screen";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "invite" });
  return { title: t("title"), referrer: "no-referrer" };
}

export default async function InvitePage({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const [account, messages] = await Promise.all([
    getLoginState(locale),
    getMessages(),
  ]);
  const ready =
    account.state === "signed-in" &&
    account.profileReady &&
    account.hasAcceptedTestTerms;
  const { login, data } = authPaths(locale);
  return (
    <NextIntlClientProvider
      locale={locale}
      messages={{ invite: messages.invite }}
    >
      <InviteScreen
        ready={ready}
        loginHref={login}
        dataHref={data}
        accept={acceptCompanyInvitation.bind(null, locale)}
      />
    </NextIntlClientProvider>
  );
}
