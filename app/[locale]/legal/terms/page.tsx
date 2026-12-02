import { LegalDraft, legalMetadata, type LegalPageProps } from "../legal-draft";

export function generateMetadata(props: LegalPageProps) {
  return legalMetadata(props, "terms");
}

export default function TermsPage({ params }: LegalPageProps) {
  return <LegalDraft params={params} document="terms" />;
}
