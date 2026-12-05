import type { PrismaService } from '../../src/infra/prisma/prisma.service.js';

type SeedClient = Pick<PrismaService, 'privacyNoticeVersion' | 'consentPurpose' | 'retentionPolicy'>;

const NOTICE_V1_EN = `# Velvet Pitch Privacy Notice (v1)

Velvet Pitch ("Velvet Pitch", "we") connects creators and brands for managed influencer campaigns. This notice explains, in plain language, what personal data we process and why, as required by the Digital Personal Data Protection Act, 2023 and the DPDP Rules, 2025.

## 1. What we collect
- **Account data:** name, email, mobile/WhatsApp number, login and device information.
- **Creator profile:** handle, category, city, languages, audience statistics, portfolio, rate card.
- **Social insights (only if you connect an account):** follower counts, post reach, views and engagement from Instagram / YouTube.
- **KYC and payouts:** PAN (encrypted, shown masked), last 4 digits of Aadhaar via DigiLocker / offline e-KYC (we never store your full Aadhaar number), bank account (encrypted, last 4 shown), GSTIN.
- **Usage data:** pages viewed and app events (only with analytics consent).

## 2. Why we use it (one consent per purpose)
| Purpose | Basis |
|---|---|
| Account & service delivery (\`account\`) | Contract — needed to run your account |
| KYC, payouts, TDS/GST invoicing (\`kyc_payouts\`) | Legal obligation (Income-tax Act, GST) |
| Social insights (\`social_insights\`) | Your consent |
| Product analytics (\`analytics\`) | Your consent |
| Marketing messages on email / WhatsApp (\`marketing\`) | Your consent |

**Brands never see your email, phone or WhatsApp number.** Contact details are visible only to authorised Velvet Pitch staff, with a recorded reason.

## 3. Withdrawing consent
You can withdraw any optional consent at any time in **Settings → Privacy**, as easily as you gave it. We stop that processing promptly and delete data held only for that purpose.

## 4. Your rights
You can ask for: a summary of your data and who it was shared with (**access**), **correction**, **erasure**, or raise a **grievance**, from **Settings → Privacy → Requests**. We respond within 90 days (our target is 30 days).

## 5. How long we keep data
We erase data when its purpose is served. Inactive accounts are erased after 3 years, with a 48-hour warning first. Financial records (invoices, payouts, TDS) are kept for 8 years as required by law. Security logs are kept for at least 1 year.

## 6. Children
If you are under 18, we need verifiable consent from your parent or guardian before you can apply to campaigns or receive payouts. We do not run targeted advertising or behavioural tracking on children.

## 7. Security and breaches
Data is hosted in India, encrypted at rest and in transit. If a breach affects you we will tell you without delay, and report it to the Data Protection Board and CERT-In.

## 8. Contact and complaints
Grievance Officer: privacy@velvetpitch.in. If you are not satisfied with our response you may complain to the Data Protection Board of India.
`;

const NOTICE_V1_HI = `# होरस कोलैब गोपनीयता सूचना (v1)

होरस कोलैब ("होरस", "हम") क्रिएटर्स और ब्रांड्स को प्रबंधित इन्फ्लुएंसर अभियानों के लिए जोड़ता है। यह सूचना डिजिटल व्यक्तिगत डेटा संरक्षण अधिनियम, 2023 और DPDP नियम, 2025 के अनुसार सरल भाषा में बताती है कि हम कौन-सा व्यक्तिगत डेटा क्यों प्रोसेस करते हैं।

## 1. हम क्या एकत्र करते हैं
- **खाता डेटा:** नाम, ईमेल, मोबाइल/व्हाट्सऐप नंबर, लॉगिन और डिवाइस जानकारी।
- **क्रिएटर प्रोफ़ाइल:** हैंडल, श्रेणी, शहर, भाषाएँ, दर्शक आँकड़े, पोर्टफ़ोलियो, रेट कार्ड।
- **सोशल इनसाइट्स (केवल खाता जोड़ने पर):** इंस्टाग्राम / यूट्यूब से फ़ॉलोअर, रीच, व्यूज़ और एंगेजमेंट।
- **KYC और भुगतान:** PAN (एन्क्रिप्टेड, छिपा हुआ दिखाया जाता है), DigiLocker / ऑफ़लाइन e-KYC से आधार के अंतिम 4 अंक (हम पूरा आधार नंबर कभी संग्रहीत नहीं करते), बैंक खाता (एन्क्रिप्टेड), GSTIN।
- **उपयोग डेटा:** ऐप गतिविधि (केवल एनालिटिक्स सहमति के साथ)।

## 2. हम इसका उपयोग क्यों करते हैं (हर उद्देश्य के लिए अलग सहमति)
| उद्देश्य | आधार |
|---|---|
| खाता और सेवा (\`account\`) | अनुबंध — आपका खाता चलाने के लिए आवश्यक |
| KYC, भुगतान, TDS/GST इनवॉइस (\`kyc_payouts\`) | कानूनी दायित्व (आयकर अधिनियम, GST) |
| सोशल इनसाइट्स (\`social_insights\`) | आपकी सहमति |
| उत्पाद एनालिटिक्स (\`analytics\`) | आपकी सहमति |
| ईमेल / व्हाट्सऐप पर मार्केटिंग (\`marketing\`) | आपकी सहमति |

**ब्रांड्स आपका ईमेल, फ़ोन या व्हाट्सऐप नंबर कभी नहीं देखते।** संपर्क विवरण केवल अधिकृत होरस कर्मचारी, दर्ज कारण के साथ, देख सकते हैं।

## 3. सहमति वापस लेना
आप **सेटिंग्स → गोपनीयता** में किसी भी वैकल्पिक सहमति को कभी भी उतनी ही आसानी से वापस ले सकते हैं जितनी आसानी से आपने दी थी। हम वह प्रोसेसिंग तुरंत रोक देते हैं।

## 4. आपके अधिकार
आप **सेटिंग्स → गोपनीयता → अनुरोध** से अपने डेटा का सारांश (**एक्सेस**), **सुधार**, **मिटाने** का अनुरोध या **शिकायत** कर सकते हैं। हम 90 दिनों के भीतर उत्तर देते हैं (हमारा लक्ष्य 30 दिन है)।

## 5. डेटा कितने समय तक रखा जाता है
उद्देश्य पूरा होने पर डेटा मिटा दिया जाता है। 3 वर्ष तक निष्क्रिय खाते 48 घंटे की पूर्व सूचना के बाद मिटा दिए जाते हैं। वित्तीय रिकॉर्ड कानून के अनुसार 8 वर्ष तक रखे जाते हैं। सुरक्षा लॉग कम से कम 1 वर्ष रखे जाते हैं।

## 6. बच्चे
यदि आपकी आयु 18 वर्ष से कम है, तो अभियानों में आवेदन करने या भुगतान पाने से पहले हमें आपके माता-पिता या अभिभावक की सत्यापन योग्य सहमति चाहिए। हम बच्चों पर लक्षित विज्ञापन या व्यवहार ट्रैकिंग नहीं करते।

## 7. सुरक्षा और उल्लंघन
डेटा भारत में होस्ट किया जाता है और एन्क्रिप्टेड रहता है। यदि कोई उल्लंघन आपको प्रभावित करता है तो हम आपको तुरंत सूचित करेंगे और डेटा संरक्षण बोर्ड तथा CERT-In को रिपोर्ट करेंगे।

## 8. संपर्क और शिकायत
शिकायत अधिकारी: privacy@velvetpitch.in। उत्तर से संतुष्ट न होने पर आप भारत के डेटा संरक्षण बोर्ड में शिकायत कर सकते हैं।
`;

export const CONSENT_PURPOSES = [
  {
    key: 'account',
    label: 'Account & service delivery',
    description: 'Create and run your Velvet Pitch account, match you with campaigns and send service messages.',
    legalBasis: 'contract',
    required: true,
  },
  {
    key: 'kyc_payouts',
    label: 'KYC, payouts & tax invoicing',
    description: 'Verify identity and bank account, pay you, deduct TDS and issue GST invoices.',
    legalBasis: 'legal_obligation',
    required: true,
  },
  {
    key: 'social_insights',
    label: 'Social insights',
    description: 'Read follower, reach and engagement metrics from your connected Instagram / YouTube accounts.',
    legalBasis: 'consent',
    required: false,
  },
  {
    key: 'analytics',
    label: 'Product analytics',
    description: 'Measure how the app is used so we can improve it. Never used for children.',
    legalBasis: 'consent',
    required: false,
  },
  {
    key: 'marketing',
    label: 'Marketing messages',
    description: 'Send you offers, tips and new-feature updates on email and WhatsApp.',
    legalBasis: 'consent',
    required: false,
  },
] as const;

export const RETENTION_POLICIES = [
  {
    key: 'inactive_account',
    entity: 'user',
    fieldGroup: 'account',
    basis: 'purpose_served_3y_inactivity',
    ttlDays: 3 * 365,
    action: 'erase' as const,
    notifyUser: true,
    description: 'Erase accounts inactive for 3 years after a 48 h warning (Rule 8 / 3rd Schedule pattern).',
  },
  {
    key: 'otp_challenges',
    entity: 'otp_challenge',
    fieldGroup: 'auth',
    basis: 'purpose_served',
    ttlDays: 1,
    action: 'delete' as const,
    notifyUser: false,
    description: 'Purge expired OTP challenges.',
  },
  {
    key: 'sessions',
    entity: 'session',
    fieldGroup: 'auth',
    basis: 'purpose_served',
    ttlDays: 30,
    action: 'delete' as const,
    notifyUser: false,
    description: 'Purge revoked / expired sessions and refresh tokens 30 days after expiry.',
  },
  {
    key: 'kyc_raw_documents',
    entity: 'kyc_document',
    fieldGroup: 'kyc_files',
    basis: 'purpose_served',
    ttlDays: 30,
    action: 'delete' as const,
    notifyUser: false,
    description: 'Delete raw KYC scans 30 days after verification; keep masked last-4 + vendor reference.',
  },
  {
    key: 'consent_withdrawn_data',
    entity: 'consent',
    fieldGroup: 'purpose_data',
    basis: 'consent_withdrawn',
    ttlDays: 0,
    action: 'erase' as const,
    notifyUser: false,
    description: 'Erase data held only for a purpose whose consent was withdrawn.',
  },
  {
    key: 'dsr_exports',
    entity: 'dsr_export',
    fieldGroup: 'exports',
    basis: 'purpose_served',
    ttlDays: 7,
    action: 'delete' as const,
    notifyUser: false,
    description: 'Delete DSR access-export bundles from the private bucket after 7 days.',
  },
  {
    key: 'finance_records',
    entity: 'finance',
    fieldGroup: 'invoices_payouts',
    basis: 'legal_obligation_companies_act_s128_gst',
    ttlDays: 8 * 365,
    action: 'anonymise' as const,
    notifyUser: false,
    description: 'Invoices, payouts, TDS: keep 8 years (legal hold), then anonymise.',
  },
  {
    key: 'security_logs',
    entity: 'audit_log',
    fieldGroup: 'logs',
    basis: 'legal_obligation_dpdp_r6_certin',
    ttlDays: 365,
    action: 'delete' as const,
    notifyUser: false,
    description: 'Audit / processing / retention logs: minimum 1 year (never swept earlier).',
  },
] as const;

export async function seedPrivacy(prisma: SeedClient): Promise<void> {
  const publishedAt = new Date('2026-11-24T00:00:00.000Z');
  const notices = [
    { locale: 'en', title: 'Velvet Pitch Privacy Notice', bodyMd: NOTICE_V1_EN },
    { locale: 'hi', title: 'होरस कोलैब गोपनीयता सूचना', bodyMd: NOTICE_V1_HI },
  ];
  for (const n of notices) {
    await prisma.privacyNoticeVersion.upsert({
      where: { version_locale: { version: '1', locale: n.locale } },
      update: { title: n.title, bodyMd: n.bodyMd, isCurrent: true },
      create: { version: '1', locale: n.locale, title: n.title, bodyMd: n.bodyMd, isCurrent: true, publishedAt },
    });
  }

  for (const [position, p] of CONSENT_PURPOSES.entries()) {
    const data = { label: p.label, description: p.description, legalBasis: p.legalBasis, required: p.required, active: true, position };
    await prisma.consentPurpose.upsert({ where: { key: p.key }, update: data, create: { key: p.key, ...data } });
  }

  for (const r of RETENTION_POLICIES) {
    const data = { basis: r.basis, ttlDays: r.ttlDays, action: r.action, notifyUser: r.notifyUser, description: `[${r.key}] ${r.description}`, active: true };
    await prisma.retentionPolicy.upsert({
      where: { entity_fieldGroup: { entity: r.entity, fieldGroup: r.fieldGroup } },
      update: data,
      create: { entity: r.entity, fieldGroup: r.fieldGroup, ...data },
    });
  }
}
