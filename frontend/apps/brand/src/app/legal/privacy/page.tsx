import { LegalPage } from '@/features/legal/legal-page';

export const metadata = { title: 'Privacy Policy' };

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      updated="2026-11-24"
      showNotice
      sections={[
        {
          heading: 'What we collect',
          body: [
            'For brand accounts we collect your company name, GSTIN, work email, phone number, team member details, campaign content and billing records.',
            'We record security events such as sign-ins and device information to protect your account.',
          ],
        },
        {
          heading: 'How we use it',
          body: [
            'We use your data to run campaigns, match creators, issue GST invoices, process payments, provide reports and keep the marketplace safe. We do not sell personal data.',
          ],
        },
        {
          heading: 'Where it is stored',
          body: ['All personal data is stored and processed in India. Backups remain in India-based disaster recovery regions.'],
        },
        {
          heading: 'Your rights under the DPDP Act, 2023',
          body: [
            'You can request access to, correction of, or erasure of your personal data, withdraw consent, and raise a grievance from Settings → Privacy & legal. We respond within the timelines required by law.',
          ],
        },
        {
          heading: 'Grievance officer',
          body: ['Our grievance officer’s name and email are listed at the top of this page. Please include your registered email so we can verify your request.'],
        },
      ]}
    />
  );
}
