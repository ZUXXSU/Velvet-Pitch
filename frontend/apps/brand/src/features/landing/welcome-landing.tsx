'use client';

import { http, useCatalog } from '@velvet/api-client';
import { CountUp, GlassCard, GlitterField, GradientShell, SegmentedPills, SparkleDivider, ThemeToggle, VelvetLogo, cn, formatPaise, pillButtonClass } from '@velvet/ui';
import { ScreensReel } from './screens-reel';
import { useAuth } from '@velvet/web-auth';
import { useQuery } from '@tanstack/react-query';
import {
  Apple,
  ArrowRight,
  AtSign,
  BadgeCheck,
  BarChart3,
  Coins,
  FileText,
  Gamepad2,
  Gem,
  Globe,
  Handshake,
  IdCard,
  LifeBuoy,
  LineChart,
  Mail,
  MapPin,
  Megaphone,
  MessageCircle,
  MessagesSquare,
  Phone,
  Play,
  Rocket,
  Send,
  ShieldCheck,
  Sparkles,
  Store,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { PricingView } from '@/features/growth/pricing-view';
import { routes } from '@/lib/routes';

type Link_ = string | null;

export interface SiteInfo {
  about: { name: string | null; tagline: string | null; description: string | null };
  apps: { iosUrl: Link_; androidUrl: Link_; webUrl: Link_ };
  legal: { privacyUrl: Link_; termsUrl: Link_; licenseUrl: Link_; agreementUrl: Link_; refundUrl: Link_; cookiesUrl: Link_ };
  socials: Record<'facebook' | 'instagram' | 'linkedin' | 'x' | 'youtube' | 'threads' | 'whatsapp' | 'telegram' | 'discord' | 'github', Link_>;
  contact: { email: Link_; phone: Link_; address: Link_; supportUrl: Link_ };
  maker: { name: string | null; role: string | null; portfolioUrl: Link_; note: string | null };
  stats: { creators: number | null; brands: number | null; campaigns: number | null; paidOutInr: number | null };
}

const fallback: SiteInfo = {
  about: {
    name: 'Velvet Pitch',
    tagline: 'Where brands and creators make it happen.',
    description:
      'Velvet Pitch connects brands with verified Indian creators. Post campaigns, review applications, chat securely, track live posts and pay out with GST invoices — all in one place.',
  },
  apps: { iosUrl: null, androidUrl: null, webUrl: null },
  legal: { privacyUrl: null, termsUrl: null, licenseUrl: null, agreementUrl: null, refundUrl: null, cookiesUrl: null },
  socials: { facebook: null, instagram: null, linkedin: null, x: null, youtube: null, threads: null, whatsapp: null, telegram: null, discord: null, github: null },
  contact: { email: null, phone: null, address: null, supportUrl: null },
  maker: { name: null, role: null, portfolioUrl: null, note: null },
  stats: { creators: null, brands: null, campaigns: null, paidOutInr: null },
};

function merge(d: Partial<SiteInfo> | undefined): SiteInfo {
  if (!d) return fallback;
  return {
    about: { ...fallback.about, ...Object.fromEntries(Object.entries(d.about ?? {}).filter(([, v]) => v)) },
    apps: { ...fallback.apps, ...d.apps },
    legal: { ...fallback.legal, ...d.legal },
    socials: { ...fallback.socials, ...d.socials },
    contact: { ...fallback.contact, ...d.contact },
    maker: { ...fallback.maker, ...d.maker },
    stats: { ...fallback.stats, ...d.stats },
  };
}

function useSiteInfo() {
  return useQuery({
    queryKey: ['public', 'site-info'],
    queryFn: () => http.get<SiteInfo>('/public/site-info'),
    staleTime: 5 * 60_000,
    retry: 1,
  });
}

function isExternal(url: string) {
  return !url.startsWith('/');
}

function SmartLink({ href, className, children, label }: { href: string; className?: string; children: ReactNode; label?: string }) {
  if (isExternal(href))
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={className} aria-label={label}>
        {children}
      </a>
    );
  return (
    <Link href={href} className={className} aria-label={label}>
      {children}
    </Link>
  );
}

function Section({ id, eyebrow, title, intro, children }: { id: string; eyebrow: string; title: ReactNode; intro?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="fade-up scroll-mt-20 py-12 sm:py-16">
      <div className="mx-auto mb-8 max-w-2xl text-center">
        <p className="text-label font-semibold uppercase tracking-wider text-accent-text">{eyebrow}</p>
        <h2 id={`${id}-title`} className="mt-2 font-display text-headline text-on-surface sm:text-display">
          {title}
        </h2>
        {intro ? <p className="mt-3 text-body text-on-surface-variant">{intro}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Feature({ icon, title, body }: { icon: ReactNode; title: string; body: string }) {
  return (
    <div className="card-solid flex min-w-0 gap-3 rounded-card p-4 transition-transform duration-300 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent/15 text-accent-text [&_svg]:size-5">{icon}</span>
      <div className="min-w-0">
        <h4 className="text-title font-semibold text-on-surface">{title}</h4>
        <p className="mt-1 text-body-sm text-on-surface-variant">{body}</p>
      </div>
    </div>
  );
}

const brandFeatures = [
  { icon: <Megaphone />, title: 'Post campaigns', body: 'Paid or barter briefs with budgets, slots, deliverables and deadlines.' },
  { icon: <Users />, title: 'Review applications', body: 'Shortlist creators by trust score, niche, reach and past delivery.' },
  { icon: <MessagesSquare />, title: 'Secure messaging', body: 'Chat with creators while contact details stay protected.' },
  { icon: <Store />, title: 'Brand pages', body: 'A public page that showcases your brand and open campaigns.' },
  { icon: <Rocket />, title: 'Boosts & sponsored', body: 'Promote campaigns to the right creators with boosts and sponsored slots.' },
  { icon: <FileText />, title: 'Payouts & invoices', body: 'Pay securely and receive GST tax invoices for every campaign.' },
];

const creatorFeatures = [
  { icon: <Sparkles />, title: 'Showcase', body: 'A polished profile and media kit that highlights your best work.' },
  { icon: <TrendingUp />, title: 'Trending & discovery', body: 'Get discovered through trending creators and campaign feeds.' },
  { icon: <Handshake />, title: 'Apply & collaborate', body: 'Apply to campaigns, chat with brands and deliver on time.' },
  { icon: <Gem />, title: 'Gems, credits & rewards', body: 'Earn rewards, collect gems and spend credits on premium actions.' },
  { icon: <Coins />, title: 'Referrals', body: 'Invite friends and brands and earn when they join.' },
  { icon: <Wallet />, title: 'KYC-verified payouts', body: 'Complete KYC once and get paid straight to your account.' },
];

const trust = [
  { icon: <ShieldCheck />, title: 'Trust & safety', body: 'Trust scores, reports and moderation keep every collaboration honest.' },
  { icon: <IdCard />, title: 'KYC & verification', body: 'Verified identities for creators and brands before money moves.' },
  { icon: <BadgeCheck />, title: 'Protected contacts', body: 'Creator phone numbers and emails are never shared with brands.' },
];

const analytics = [
  { icon: <LineChart />, title: 'Campaign ROI', body: 'Reach, engagement and cost per result across every live post.' },
  { icon: <BarChart3 />, title: 'Page analytics', body: 'Views, followers and conversions for brand and creator pages.' },
  { icon: <TrendingUp />, title: 'Creator analytics', body: 'Audience growth, engagement rate and delivery history over time.' },
  { icon: <Wallet />, title: 'Earnings', body: 'Payouts, pending amounts, rewards and invoices in one ledger.' },
];

function Badge({ href, icon, top, name }: { href: string; icon: ReactNode; top: string; name: string }) {
  return (
    <SmartLink
      href={href}
      label={`${top} ${name}`}
      className="inline-flex min-w-0 items-center gap-2.5 rounded-xl border border-outline/60 bg-surface-solid/80 px-4 py-2 text-on-surface backdrop-blur-xl transition-colors hover:border-accent [&_svg]:size-6"
    >
      {icon}
      <span className="flex flex-col leading-tight">
        <span className="text-caption text-on-surface-variant">{top}</span>
        <span className="text-label font-semibold">{name}</span>
      </span>
    </SmartLink>
  );
}

function Stat({ label, value, money }: { label: string; value: number | null; money?: boolean }) {
  if (value == null) return null;
  return (
    <div className="card-solid min-w-0 rounded-card p-5 text-center">
      <p className="truncate font-display text-headline text-on-surface">
        {money ? '₹' : ''}
        <CountUp value={value.toLocaleString('en-IN')} />
        {money ? '' : '+'}
      </p>
      <p className="mt-1 text-label text-on-surface-variant">{label}</p>
    </div>
  );
}

function Packs() {
  const catalog = useCatalog();
  const gems = (catalog.data?.packs ?? []).slice(0, 4);
  const credits = (catalog.data?.creditPacks ?? []).filter((p) => p.active).sort((a, b) => a.sort - b.sort).slice(0, 4);
  if (!gems.length && !credits.length) return null;
  return (
    <div className="mt-10 grid gap-6 lg:grid-cols-2">
      {gems.length ? (
        <GlassCard radius="xl" padding="lg">
          <h3 className="flex items-center gap-2 text-title font-semibold text-on-surface">
            <Gem className="size-5 text-accent-text" /> Gem packs
          </h3>
          <ul className="mt-4 grid grid-cols-2 gap-3">
            {gems.map((p) => (
              <li key={p.id} className="card-solid min-w-0 rounded-card p-3">
                <p className="truncate text-label font-semibold text-on-surface">{p.name}</p>
                <p className="text-body-sm text-on-surface-variant">
                  {p.gems + p.bonusGems} gems · {formatPaise(p.pricePaise)}
                </p>
              </li>
            ))}
          </ul>
        </GlassCard>
      ) : null}
      {credits.length ? (
        <GlassCard radius="xl" padding="lg">
          <h3 className="flex items-center gap-2 text-title font-semibold text-on-surface">
            <Coins className="size-5 text-accent-text" /> Credit packs
          </h3>
          <ul className="mt-4 grid grid-cols-2 gap-3">
            {credits.map((p) => (
              <li key={p.id} className="card-solid min-w-0 rounded-card p-3">
                <p className="truncate text-label font-semibold text-on-surface">{p.name}</p>
                <p className="text-body-sm text-on-surface-variant">
                  {p.credits} credits · {formatPaise(p.pricePaise)}
                </p>
              </li>
            ))}
          </ul>
        </GlassCard>
      ) : null}
    </div>
  );
}

const socialMeta: { key: keyof SiteInfo['socials']; label: string; icon: ReactNode }[] = [
  { key: 'facebook', label: 'Facebook', icon: <span className="text-label font-bold">f</span> },
  { key: 'instagram', label: 'Instagram', icon: <span className="text-caption font-bold">IG</span> },
  { key: 'linkedin', label: 'LinkedIn', icon: <span className="text-caption font-bold">in</span> },
  { key: 'x', label: 'X', icon: <span className="text-label font-bold">𝕏</span> },
  { key: 'youtube', label: 'YouTube', icon: <Play /> },
  { key: 'threads', label: 'Threads', icon: <AtSign /> },
  { key: 'whatsapp', label: 'WhatsApp', icon: <MessageCircle /> },
  { key: 'telegram', label: 'Telegram', icon: <Send /> },
  { key: 'discord', label: 'Discord', icon: <Gamepad2 /> },
  { key: 'github', label: 'GitHub', icon: <span className="text-caption font-bold">GH</span> },
];

const legalMeta: { key: keyof SiteInfo['legal']; label: string }[] = [
  { key: 'privacyUrl', label: 'Privacy' },
  { key: 'termsUrl', label: 'Terms' },
  { key: 'licenseUrl', label: 'Licence' },
  { key: 'agreementUrl', label: 'Agreement' },
  { key: 'refundUrl', label: 'Refunds' },
  { key: 'cookiesUrl', label: 'Cookies' },
];

const aboutParagraphs = [
  'Velvet Pitch is a full creator–brand collaboration platform. Brands post paid or barter campaigns, review applicants with trust scores and real audience data, chat securely, track live posts and pay through KYC-verified payouts with GST invoices. Creators build a showcase profile and media kit, discover campaigns and trending brands, apply with gems and credits, deliver content and get paid straight to their account.',
  'Under the hood it is a NestJS + Postgres backend, Next.js web apps for brands, creators and admins, and a Flutter mobile app with the same features as the web. An admin console covers approvals, KYC, trust & safety, moderation, payouts, discrepancies, monetization (plans, packs, coupons, boosts), privacy requests, audit logs and staff roles with MFA.',
  'The entire project is open source and free to copy, fork and reuse. Every screen, animation and flow on this site is part of that codebase.',
];

const brandJourney = [
  'Sign up, verify your business and set up your brand page and team.',
  'Post a paid or barter campaign with budget, slots, deliverables, niches and deadlines.',
  'Review applicants by trust score, reach, engagement and past delivery; shortlist and chat.',
  'Approve content, track live posts and see reach, engagement and cost per result.',
  'Pay creators through protected payouts and download GST invoices for every campaign.',
  'Grow with boosts, sponsored slots, branch pages, referrals and higher plans.',
];

const creatorJourney = [
  'Sign up, connect Instagram or YouTube and build your profile, portfolio and rate card.',
  'Discover campaigns, trending brands and hashtags tailored to your niche.',
  'Apply with gems and credits, chat with brands and agree deliverables.',
  'Submit content, go live and let tracking verify your views and engagement.',
  'Complete KYC once and receive payouts straight to your bank account.',
  'Earn rewards, streaks, achievements and referral bonuses, and climb the leaderboard.',
];

const makerSocials = [
  { label: 'Instagram', handle: '@__h4rdik__', href: 'https://instagram.com/__h4rdik__' },
  { label: 'GitHub', handle: 'ZUXXSU', href: 'https://github.com/ZUXXSU' },
  { label: 'Figma', handle: 'All screens', href: 'https://www.figma.com/design/nOieJmZpzrvaHFSxsBbjOK' },
];

const faq = [
  {
    q: 'Why is this website so girly?',
    a: 'Because it can be. I could build this whole website with a completely different UI in no time, but since it is open source and totally free to copy-paste, I prefer not to make it "professional". I chose to keep it this girly — so girly not even girls would prefer it — while making sure the UI and animations are done at their peak.',
  },
  {
    q: 'Why not just make it look professional?',
    a: 'Anyone can fork it and reskin it in an afternoon. The value is in the complete logic — campaigns, payouts, KYC, trust, admin and mobile — not the pink.',
  },
  {
    q: 'Is this website perfect?',
    a: 'No. There are still small things left, like minor UI touches here and there. I am bored at this point and dropping work on this project — just signing out.',
  },
  {
    q: 'Is it really free to copy?',
    a: 'Yes. The entire project is open source. Copy it, paste it, ship it, make it yours.',
  },
  {
    q: 'Will it get more updates?',
    a: 'Probably not. Everything that matters is done; take it from here.',
  },
  {
    q: 'I need something about this project. Who do I ask?',
    a: 'Just email me. Everything about this project for both creators and brands is on this page.',
  },
];

function Journey({ title, icon, steps }: { title: string; icon: ReactNode; steps: string[] }) {
  return (
    <GlassCard radius="xl" padding="lg">
      <h3 className="mb-4 flex items-center gap-2 text-title font-semibold text-on-surface [&_svg]:size-5 [&_svg]:text-accent-text">{icon} {title}</h3>
      <ol className="grid gap-3">
        {steps.map((s, i) => (
          <li key={s} className="flex min-w-0 gap-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent/15 text-label font-semibold text-accent-text">{i + 1}</span>
            <p className="min-w-0 pt-0.5 text-body-sm text-on-surface-variant">{s}</p>
          </li>
        ))}
      </ol>
    </GlassCard>
  );
}

function Footer({ info }: { info: SiteInfo }) {
  const legal = legalMeta.filter((l) => info.legal[l.key]);
  const socials = socialMeta.filter((s) => info.socials[s.key]);
  const { contact, maker } = info;
  return (
    <footer className="border-t border-outline/60 py-10">
      <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
        <div className="min-w-0 space-y-3">
          <VelvetLogo size={32} compact />
          <p className="text-body-sm text-on-surface-variant">{info.about.tagline}</p>
          {socials.length ? (
            <ul className="flex flex-wrap gap-2">
              {socials.map((s) => (
                <li key={s.key}>
                  <a
                    href={info.socials[s.key]!}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={s.label}
                    title={s.label}
                    className="grid size-9 place-items-center rounded-full border border-outline/60 bg-surface-solid/70 text-on-surface transition-colors hover:border-accent hover:text-accent-text [&_svg]:size-4"
                  >
                    {s.icon}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <nav aria-label="Product" className="space-y-2">
          <p className="text-label font-semibold text-on-surface">Product</p>
          <ul className="space-y-1.5 text-body-sm text-on-surface-variant">
            <li><Link className="hover:text-on-surface" href={routes.pricing}>Pricing</Link></li>
            <li><Link className="hover:text-on-surface" href={routes.signup}>Create account</Link></li>
            <li><Link className="hover:text-on-surface" href={routes.login}>Sign in</Link></li>
          </ul>
        </nav>
        {legal.length ? (
          <nav aria-label="Legal" className="space-y-2">
            <p className="text-label font-semibold text-on-surface">Legal</p>
            <ul className="space-y-1.5 text-body-sm text-on-surface-variant">
              {legal.map((l) => (
                <li key={l.key}>
                  <SmartLink className="hover:text-on-surface" href={info.legal[l.key]!}>
                    {l.label}
                  </SmartLink>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        {contact.email || contact.phone || contact.address || contact.supportUrl ? (
          <address className="min-w-0 space-y-2 not-italic">
            <p className="text-label font-semibold text-on-surface">Contact</p>
            <ul className="space-y-1.5 text-body-sm text-on-surface-variant [&_svg]:size-4 [&_svg]:shrink-0">
              {contact.email ? (
                <li><a className="flex items-center gap-2 break-all hover:text-on-surface" href={`mailto:${contact.email}`}><Mail />{contact.email}</a></li>
              ) : null}
              {contact.phone ? (
                <li><a className="flex items-center gap-2 hover:text-on-surface" href={`tel:${contact.phone.replace(/\s+/g, '')}`}><Phone />{contact.phone}</a></li>
              ) : null}
              {contact.address ? <li className="flex gap-2"><MapPin className="mt-0.5" />{contact.address}</li> : null}
              {contact.supportUrl ? (
                <li><SmartLink className="flex items-center gap-2 hover:text-on-surface" href={contact.supportUrl}><LifeBuoy />Help & support</SmartLink></li>
              ) : null}
            </ul>
          </address>
        ) : null}
      </div>
      <div className="mt-8 flex flex-col gap-2 border-t border-outline/40 pt-6 text-caption text-on-surface-variant sm:flex-row sm:items-center sm:justify-between">
        <p>© {new Date().getFullYear()} {info.about.name}</p>
        {maker.name ? (
          <p className="min-w-0">
            Built by{' '}
            {maker.portfolioUrl ? (
              <a href={maker.portfolioUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent-text hover:underline">
                {maker.name}
              </a>
            ) : (
              <span className="font-semibold text-on-surface">{maker.name}</span>
            )}
            {maker.role ? <span> · {maker.role}</span> : null}
            {maker.note ? <span className="block sm:inline"> · {maker.note}</span> : null}
          </p>
        ) : null}
      </div>
    </footer>
  );
}

export function WelcomeLanding() {
  const { user } = useAuth();
  const site = useSiteInfo();
  const info = merge(site.data);
  const [audience, setAudience] = useState<'creator' | 'brand'>(user?.kind === 'creator' ? 'creator' : 'brand');
  const { apps, stats } = info;
  const hasStats = Object.values(stats).some((v) => v != null);

  return (
    <GradientShell decorated>
      <div className="mx-auto w-full max-w-6xl overflow-x-clip px-4 sm:px-6 lg:px-8">
        <header className="flex items-center justify-between gap-3 py-5">
          <Link href={routes.home} aria-label={`${info.about.name} home`}>
            <VelvetLogo size={34} compact />
          </Link>
          <nav aria-label="Welcome" className="flex items-center gap-2">
            <Link href="#about" className="hidden px-2 text-label text-on-surface-variant hover:text-on-surface md:inline">About</Link>
            <Link href="#faq" className="hidden px-2 text-label text-on-surface-variant hover:text-on-surface md:inline">FAQ</Link>
            <Link href="#plans" className="hidden text-label text-on-surface-variant hover:text-on-surface sm:inline">Plans</Link>
            <Link href="#analytics" className="hidden px-2 text-label text-on-surface-variant hover:text-on-surface sm:inline">Analytics</Link>
            <ThemeToggle />
            {user ? null : (
              <Link href={routes.login} className={pillButtonClass({ size: 'sm', variant: 'ghost' })}>Sign in</Link>
            )}
          </nav>
        </header>

        <main id="main">
          <section className="relative isolate overflow-hidden rounded-card-xl px-5 py-14 text-center sm:px-10 sm:py-20">
            <ScreensReel />
            <GlitterField />
            <div className="fade-up mx-auto max-w-3xl">
              <p className="font-brand text-[48px] leading-none text-accent-text sm:text-[64px]">{info.about.name}</p>
              <h1 className="mt-4 font-display text-display text-on-surface">{info.about.tagline}</h1>
              <p className="mx-auto mt-4 max-w-2xl text-body text-on-surface-variant">{info.about.description}</p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                {user ? (
                  <Link href={routes.space} className={pillButtonClass({})}>
                    Go to dashboard <ArrowRight className="size-4" />
                  </Link>
                ) : (
                  <>
                    <Link href={routes.signup} className={pillButtonClass({})}>
                      Get started <ArrowRight className="size-4" />
                    </Link>
                    <Link href={routes.login} className={pillButtonClass({ variant: 'ghost' })}>Sign in</Link>
                  </>
                )}
              </div>
              {apps.iosUrl || apps.androidUrl || apps.webUrl ? (
                <div className="mt-8 flex flex-wrap justify-center gap-3">
                  {apps.iosUrl ? <Badge href={apps.iosUrl} icon={<Apple />} top="Download on the" name="App Store" /> : null}
                  {apps.androidUrl ? <Badge href={apps.androidUrl} icon={<Play />} top="Get it on" name="Google Play" /> : null}
                  {apps.webUrl ? <Badge href={apps.webUrl} icon={<Globe />} top="Open in" name="Web browser" /> : null}
                </div>
              ) : null}
            </div>
          </section>

          <SparkleDivider className="my-4" />

          <Section id="about" eyebrow="About the project" title={<>Everything about <span className="italic text-accent">{info.about.name}</span></>}>
            <GlassCard radius="xl" padding="lg">
              <div className="mx-auto max-w-3xl space-y-4 text-body text-on-surface-variant">
                {aboutParagraphs.map((p) => <p key={p}>{p}</p>)}
              </div>
            </GlassCard>
          </Section>

          <Section id="how" eyebrow="How it works" title={<>Built for <span className="italic text-accent">both sides</span></>} intro="One platform where brands find creators who deliver and creators grow a real business.">
            <div className="grid gap-6 lg:grid-cols-2">
              <GlassCard radius="xl" padding="lg">
                <h3 className="mb-4 flex items-center gap-2 text-title font-semibold text-on-surface"><Store className="size-5 text-accent-text" /> For brands</h3>
                <div className="grid gap-3">{brandFeatures.map((f) => <Feature key={f.title} {...f} />)}</div>
              </GlassCard>
              <GlassCard radius="xl" padding="lg">
                <h3 className="mb-4 flex items-center gap-2 text-title font-semibold text-on-surface"><Sparkles className="size-5 text-accent-text" /> For creators</h3>
                <div className="grid gap-3">{creatorFeatures.map((f) => <Feature key={f.title} {...f} />)}</div>
              </GlassCard>
            </div>
            <div className="mt-6 grid gap-3 md:grid-cols-3">{trust.map((f) => <Feature key={f.title} {...f} />)}</div>
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <Journey title="A brand's journey" icon={<Store />} steps={brandJourney} />
              <Journey title="A creator's journey" icon={<Sparkles />} steps={creatorJourney} />
            </div>
          </Section>

          <Section id="plans" eyebrow="Plans & subscriptions" title={<>Plans that make you <span className="italic text-accent">shine</span></>} intro="Start free and upgrade when you are ready. Every plan includes protected contacts and trust scores.">
            <div className="mb-6 flex justify-center">
              <SegmentedPills
                ariaLabel="Plans for"
                value={audience}
                onChange={setAudience}
                options={[
                  { value: 'brand', label: 'For brands' },
                  { value: 'creator', label: 'For creators' },
                ]}
              />
            </div>
            <PricingView key={audience} audience={audience} interactive={false} />
            <Packs />
            <div className="mt-8 text-center">
              <Link href={routes.pricing} className={pillButtonClass({ variant: 'ghost' })}>
                Compare all plans <ArrowRight className="size-4" />
              </Link>
            </div>
          </Section>

          <Section id="analytics" eyebrow="Analytics" title={<>Know what <span className="italic text-accent">works</span></>} intro="Detailed, real-time analytics for every campaign, page and payout.">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{analytics.map((f) => <Feature key={f.title} {...f} />)}</div>
            {hasStats ? (
              <div className={cn('mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4')}>
                <Stat label="Creators" value={stats.creators} />
                <Stat label="Brands" value={stats.brands} />
                <Stat label="Campaigns" value={stats.campaigns} />
                <Stat label="Paid out" value={stats.paidOutInr} money />
              </div>
            ) : null}
          </Section>

          <Section id="maker" eyebrow="The maker" title={<>Made by <span className="italic text-accent">Hardik Kolge</span></>} intro="A personal, open-source project. Free to copy, fork and reuse.">
            <GlassCard radius="xl" padding="lg">
              <div className="flex flex-wrap items-center justify-center gap-3">
                {makerSocials.map((s) => (
                  <a key={s.label} href={s.href} target="_blank" rel="noopener noreferrer" className={pillButtonClass({ variant: 'ghost' })}>
                    {s.label} · {s.handle}
                  </a>
                ))}
                {info.maker.portfolioUrl ? (
                  <a href={info.maker.portfolioUrl} target="_blank" rel="noopener noreferrer" className={pillButtonClass({})}>
                    Portfolio <ArrowRight className="size-4" />
                  </a>
                ) : null}
                {info.contact.email ? (
                  <a href={`mailto:${info.contact.email}`} className={pillButtonClass({ variant: 'ghost' })}>
                    <Mail className="size-4" /> Email me
                  </a>
                ) : null}
              </div>
            </GlassCard>
          </Section>

          <Section id="faq" eyebrow="FAQ" title={<>Questions you were <span className="italic text-accent">dying</span> to ask</>}>
            <div className="mx-auto grid max-w-3xl gap-3">
              {faq.map((f) => (
                <details key={f.q} className="card-solid group rounded-card p-4">
                  <summary className="cursor-pointer list-none text-title font-semibold text-on-surface marker:hidden">
                    <span className="flex items-center justify-between gap-3">
                      {f.q}
                      <ArrowRight className="size-4 shrink-0 text-accent-text transition-transform group-open:rotate-90 motion-reduce:transition-none" />
                    </span>
                  </summary>
                  <p className="mt-3 text-body-sm text-on-surface-variant">
                    {f.a}
                    {f.q.startsWith('I need') && info.contact.email ? (
                      <> <a className="font-semibold text-accent-text hover:underline" href={`mailto:${info.contact.email}`}>{info.contact.email}</a></>
                    ) : null}
                  </p>
                </details>
              ))}
            </div>
          </Section>
        </main>

        <Footer info={info} />
      </div>
    </GradientShell>
  );
}
