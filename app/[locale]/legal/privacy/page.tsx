import { LegalDraft, legalMetadata, type LegalPageProps } from "../legal-draft";

export function generateMetadata(props: LegalPageProps) {
  return legalMetadata(props, "privacy");
}

export default function PrivacyPage({ params }: LegalPageProps) {
  return <LegalDraft params={params} document="privacy" />;
}
