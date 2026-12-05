import { LegalPage } from '@/features/legal/legal-page';

export const metadata = { title: 'Terms of Service' };

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      updated="2026-11-24"
      sections={[
        {
          heading: 'Using Velvet Pitch',
          body: [
            'Velvet Pitch connects brands with independent creators for paid and barter campaigns. By creating a brand account you confirm you are authorised to act for the business named in your signup and that the GSTIN you provided is accurate.',
          ],
        },
        {
          heading: 'Campaigns and approvals',
          body: [
            'You are responsible for campaign briefs, deliverables and guidelines. Briefs must not request misleading claims and must follow ASCI influencer advertising guidelines, including clear disclosure.',
            'Approvals you make, or delegate to Velvet Pitch, are binding commitments to the selected creators for the agreed deliverables.',
          ],
        },
        {
          heading: 'No off-platform contact',
          body: [
            'Creator contact details are never shared with brands. Attempts to move creators off-platform, including sharing phone numbers, emails, UPI IDs or messaging links in briefs or notes, are masked and may lead to suspension.',
          ],
        },
        {
          heading: 'Fees, invoices and payments',
          body: [
            'Velvet Pitch charges an agency fee of 12–14% on paid campaigns and 8–15% on the declared value for barter campaigns. GST tax invoices are issued for every payable amount and are due by the date shown on the invoice.',
            'Payments are processed by our regulated payment partners. Refunds and credit notes follow the discrepancy and penalty policy shown in your billing section.',
          ],
        },
        {
          heading: 'Content and reporting',
          body: [
            'Post metrics are collected through official platform APIs with creator consent and may differ slightly from figures shown inside each platform.',
          ],
        },
        {
          heading: 'Contact',
          body: ['For questions about these terms, write to legal@velvetpitch.in.'],
        },
      ]}
    />
  );
}
