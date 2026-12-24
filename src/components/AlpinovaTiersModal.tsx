import React, { useEffect, useState } from 'react';
import { Check, Crown, ShieldCheck, X } from 'lucide-react';

interface AlpinovaTiersModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type BillingCycle = 'monthly' | 'annual';
type CurrencyMode = 'inr' | 'usd';

interface TierDefinition {
  id: 'free' | 'premium' | 'pro' | 'ultra';
  name: string;
  tagline: string;
  audience: string;
  monthlyUsd: string;
  monthlyInr: string;
  annualUsd: string;
  annualInr: string;
  annualNote?: string;
  accentText: string;
  surfaceClass: string;
  borderClass: string;
  statusLabel: string;
  perks: string[];
}

const TIERS: TierDefinition[] = [
  {
    id: 'free',
    name: 'Alpinova Free',
    tagline: 'Forever free core learning',
    audience: 'Students and learners who want robust, accessible education without financial barriers.',
    monthlyUsd: '$0',
    monthlyInr: '₹0',
    annualUsd: '$0',
    annualInr: '₹0',
    accentText: 'text-slate-700',
    surfaceClass: 'bg-white',
    borderClass: 'border-slate-200',
    statusLabel: 'Current Plan · Free Forever',
    perks: [
      '100% free access to all core study library climbs, topics, and daily exercises',
      'Full offline mode — download climb packs on Android TV and mobile devices',
      'Standard daily AI study explanations and basic quiz grading',
      'Non-intrusive, clean community sponsor banner',
      'Multi-device login with standard cloud sync',
      'Default Ollie the Owl outfit, streak tracker, and local progress saving',
    ],
  },
  {
    id: 'premium',
    name: 'Alpinova Premium',
    tagline: 'Uninterrupted, ad-free sanctuary',
    audience: 'Dedicated learners wanting a calm, distraction-free study environment.',
    monthlyUsd: '$3.99',
    monthlyInr: '₹349',
    annualUsd: '$29.99',
    annualInr: '₹2,499',
    annualNote: 'Save ~40% yearly',
    accentText: 'text-emerald-700',
    surfaceClass: 'bg-white',
    borderClass: 'border-emerald-200',
    statusLabel: 'Coming Soon',
    perks: [
      'Zero ads across all web, mobile, and Android TV interfaces',
      '3x standard daily AI tutoring and explanation limits',
      '3 exclusive supporter badges and seasonal owl accessories for Ollie',
      'Includes full offline mode and complete core curriculum',
    ],
  },
  {
    id: 'pro',
    name: 'Alpinova Pro',
    tagline: 'Unlimited AI tutoring & audio',
    audience: 'Power learners who want unlimited AI tutoring, instant doubt clarification, and rich audio.',
    monthlyUsd: '$7.99',
    monthlyInr: '₹699',
    annualUsd: '$69.99',
    annualInr: '₹5,499',
    annualNote: 'Save ~35% yearly',
    accentText: 'text-sky-700',
    surfaceClass: 'bg-white',
    borderClass: 'border-sky-200',
    statusLabel: 'Coming Soon',
    perks: [
      'Unlimited daily AI usage with zero caps on explanations and study tutoring',
      'Priority fast-lane AI for instant explanations, interactive chat, and live doubt clarifications',
      'HD audio narration with premium text-to-speech voices for all climb slides',
      'Detailed weekly learning analytics, mastery heatmaps, and retention graphs',
      'Includes ad-free experience, full offline mode, and supporter badges',
    ],
  },
  {
    id: 'ultra',
    name: 'Alpinova Ultra',
    tagline: 'Real-time sync & VIP cosmetics',
    audience: 'Ultimate supporters and educators seeking peak features and cross-device power.',
    monthlyUsd: '$14.99',
    monthlyInr: '₹1,299',
    annualUsd: '$129.99',
    annualInr: '₹9,999',
    annualNote: 'Save ~36% yearly',
    accentText: 'text-amber-700',
    surfaceClass: 'bg-amber-50/40',
    borderClass: 'border-amber-300',
    statusLabel: 'Coming Soon',
    perks: [
      'All Pro perks included: unlimited AI, priority fast-lane access, and HD audio',
      'Instant real-time multi-device cloud sync across Web, Android APK, and Android TV via live listeners',
      'Exclusive Master Scholar avatar frames, gold owl feather themes, and VIP styling',
      'Early access to experimental AI tutoring features, interactive simulations, and priority support',
    ],
  },
];

interface ComparisonRow {
  feature: string;
  free: string;
  premium: string;
  pro: string;
  ultra: string;
}

const COMPARISON_ROWS: ComparisonRow[] = [
  {
    feature: 'Core curriculum & climbs',
    free: 'Full access',
    premium: 'Full access',
    pro: 'Full access',
    ultra: 'Full access',
  },
  {
    feature: 'Offline mode downloads',
    free: 'Included',
    premium: 'Included',
    pro: 'Included',
    ultra: 'Included',
  },
  {
    feature: 'Curriculum lesson uploads',
    free: 'Admin only',
    premium: 'Admin only',
    pro: 'Admin only',
    ultra: 'Admin only',
  },
  {
    feature: 'Ads',
    free: 'Clean sponsor banner',
    premium: 'Ad-free',
    pro: 'Ad-free',
    ultra: 'Ad-free',
  },
  {
    feature: 'Daily AI usage & tutoring',
    free: 'Standard quota',
    premium: '3x standard',
    pro: 'Unlimited',
    ultra: 'Unlimited',
  },
  {
    feature: 'Priority fast-lane AI chat',
    free: '—',
    premium: '—',
    pro: 'Included',
    ultra: 'Included',
  },
  {
    feature: 'HD voice narration',
    free: '—',
    premium: '—',
    pro: 'Included',
    ultra: 'Included',
  },
  {
    feature: 'Learning analytics & heatmaps',
    free: 'Basic streaks',
    premium: 'Basic streaks',
    pro: 'Full insights',
    ultra: 'Full insights',
  },
  {
    feature: 'Multi-device cloud sync',
    free: 'Standard sync',
    premium: 'Standard sync',
    pro: 'Standard sync',
    ultra: 'Instant real-time',
  },
  {
    feature: 'Ollie cosmetics & badges',
    free: 'Default outfit',
    premium: '3 badges + seasonal',
    pro: 'Supporter set',
    ultra: 'Master Scholar + Gold',
  },
  {
    feature: 'Early access & VIP support',
    free: '—',
    premium: '—',
    pro: '—',
    ultra: 'Included',
  },
];

export const AlpinovaTiersModal: React.FC<AlpinovaTiersModalProps> = ({ isOpen, onClose }) => {
  const [billing, setBilling] = useState<BillingCycle>('monthly');
  const [currency, setCurrency] = useState<CurrencyMode>('inr');

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="alpinova-tiers-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-6xl max-h-[92vh] bg-slate-50 rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-7 py-4 sm:py-5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-amber-300 flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="alpinova-tiers-title"
                className="font-display text-lg sm:text-xl font-bold text-slate-900 leading-tight"
              >
                Alpinova Tiers
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                Coming Soon · Planned fair, non-pay-to-win memberships
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {/* Billing Cycle Switch */}
            <div
              className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
              role="group"
              aria-label="Billing cycle"
            >
              <button
                type="button"
                onClick={() => setBilling('monthly')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                  billing === 'monthly'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBilling('annual')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                  billing === 'annual'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Yearly
              </button>
            </div>

            {/* Currency Switch */}
            <div
              className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
              role="group"
              aria-label="Currency display"
            >
              <button
                type="button"
                onClick={() => setCurrency('inr')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                  currency === 'inr'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                INR (₹)
              </button>
              <button
                type="button"
                onClick={() => setCurrency('usd')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                  currency === 'usd'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                USD ($)
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Alpinova Tiers"
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-7 overflow-y-auto space-y-8">
          {/* Fair Learning Intro */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-5 border-b border-slate-200">
            <div className="max-w-2xl space-y-1">
              <p className="text-sm sm:text-base font-medium text-slate-900 text-balance">
                Core education and offline mode stay free for every learner.
              </p>
              <p className="text-xs sm:text-sm text-slate-600">
                Paid tiers support AI compute and server costs with ad-free study, higher or unlimited AI tutoring quotas, priority doubt clarification, HD audio, instant sync, and Ollie cosmetics — never pay-to-win grades or locked lessons.
              </p>
            </div>
            <p className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
              Preview only · Billing not active yet
            </p>
          </div>

          {/* 4-Tier Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
            {TIERS.map((tier) => {
              const primaryPrice =
                billing === 'monthly'
                  ? currency === 'inr'
                    ? tier.monthlyInr
                    : tier.monthlyUsd
                  : currency === 'inr'
                    ? tier.annualInr
                    : tier.annualUsd;

              const secondaryPrice =
                billing === 'monthly'
                  ? currency === 'inr'
                    ? tier.monthlyUsd
                    : tier.monthlyInr
                  : currency === 'inr'
                    ? tier.annualUsd
                    : tier.annualInr;

              const unit = tier.id === 'free' ? '/ forever' : billing === 'monthly' ? '/ mo' : '/ yr';

              return (
                <section
                  key={tier.id}
                  className={`flex flex-col rounded-2xl border p-5 ${tier.surfaceClass} ${tier.borderClass}`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-lg font-bold text-slate-900">{tier.name}</h3>
                    </div>
                    <p className={`text-xs font-semibold ${tier.accentText}`}>{tier.tagline}</p>
                  </div>

                  {/* Pricing */}
                  <div className="mt-4 pb-4 border-b border-slate-200/80 space-y-1">
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                        {tier.id !== 'free' && currency === 'inr' ? `~${primaryPrice}` : primaryPrice}
                      </span>
                      <span className="text-xs text-slate-500 whitespace-nowrap">{unit}</span>
                    </div>
                    <p className="font-mono text-xs text-slate-500 tabular-nums">
                      {tier.id === 'free'
                        ? '$0 / ₹0 forever'
                        : `${currency === 'inr' ? secondaryPrice : `~${secondaryPrice}`} ${unit}`}
                      {billing === 'annual' && tier.annualNote ? ` · ${tier.annualNote}` : ''}
                    </p>
                  </div>

                  <p className="mt-3 text-xs text-slate-600 leading-relaxed">{tier.audience}</p>

                  {/* Perks */}
                  <ul className="mt-4 space-y-2.5 flex-1">
                    {tier.perks.map((perk) => (
                      <li key={perk} className="flex items-start gap-2 text-xs text-slate-700 leading-snug">
                        <Check
                          className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                            tier.id === 'free' ? 'text-slate-500' : tier.accentText
                          }`}
                        />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>

                  {/* Quiet Coming Soon Footer */}
                  <div className="mt-5 pt-3 border-t border-slate-200/70">
                    <p className="text-xs font-semibold text-slate-500">{tier.statusLabel}</p>
                  </div>
                </section>
              );
            })}
          </div>

          {/* Side-by-Side Comparison Table */}
          <div className="space-y-3">
            <h3 className="font-display text-base font-bold text-slate-900">
              Tier Comparison
            </h3>
            <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
              <table className="w-full min-w-[640px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70">
                    <th className="py-3 px-4 text-xs font-semibold text-slate-600">Feature</th>
                    <th className="py-3 px-4 text-xs font-semibold text-slate-900">Free</th>
                    <th className="py-3 px-4 text-xs font-semibold text-emerald-700">Premium</th>
                    <th className="py-3 px-4 text-xs font-semibold text-sky-700">Pro</th>
                    <th className="py-3 px-4 text-xs font-semibold text-amber-700">Ultra</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.feature} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-2.5 px-4 font-medium text-slate-800">{row.feature}</td>
                      <td className="py-2.5 px-4 text-slate-600">{row.free}</td>
                      <td className="py-2.5 px-4 text-slate-700">{row.premium}</td>
                      <td className="py-2.5 px-4 text-slate-700">{row.pro}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{row.ultra}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Admin-Only Content Policy Note */}
          <div className="flex items-start gap-3 p-4 rounded-2xl bg-white border border-slate-200 text-xs text-slate-600 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
            <div className="space-y-1">
              <p className="font-semibold text-slate-900">
                Curated Curriculum Policy &amp; Multi-Device Sync
              </p>
              <p>
                Official study chapters and lessons can only be uploaded, edited, and published by the Alpinova administrator. Students on Free, Premium, Pro, and Ultra tiers cannot upload global lessons — everyone learns from the same verified curriculum. Free, Premium, and Pro accounts support multi-device login with standard cloud sync, while Ultra adds instant real-time sync via live Firestore listeners across Web, Android APK, and Android TV.
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-7 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <p className="text-xs text-slate-500">
            Pricing in INR (₹) is approximate and subject to change before launch.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
