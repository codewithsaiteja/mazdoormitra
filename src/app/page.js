'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Mic, BookOpenText, ShieldCheck, WifiOff, ArrowRight } from 'lucide-react';
import { BrandFullLogo, BrandEmblem } from '@/components/BrandLogo.jsx';
import LanguageSelector from '@/components/LanguageSelector.jsx';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';

export default function LandingPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    fetch('/api/auth/me')
      .then((res) => {
        if (res.ok) {
          router.replace('/dashboard');
        } else {
          setCheckingAuth(false);
        }
      })
      .catch(() => setCheckingAuth(false));
  }, [router]);

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAFAF7] p-6 space-y-4">
        <BrandFullLogo width={160} height={160} />
        <div className="w-8 h-8 border-4 border-[#075B35] border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-semibold text-[#075B35]">{t('common.loading')}</p>
      </div>
    );
  }

  const features = [
    {
      icon: Mic,
      title: t('landing.featureVoiceTitle'),
      desc: t('landing.featureVoiceDesc'),
      accent: 'bg-[#075B35] text-white',
    },
    {
      icon: BookOpenText,
      title: t('landing.featureHisaabTitle'),
      desc: t('landing.featureHisaabDesc'),
      accent: 'bg-[#F28C28] text-white',
    },
    {
      icon: ShieldCheck,
      title: t('landing.featureProtectionTitle'),
      desc: t('landing.featureProtectionDesc'),
      accent: 'bg-blue-700 text-white',
    },
    {
      icon: WifiOff,
      title: t('landing.featureOfflineTitle'),
      desc: t('landing.featureOfflineDesc'),
      accent: 'bg-[#063B25] text-white',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAF7] text-[#18181B]">
      {/* Top Fintech Navbar */}
      <header className="bg-white border-b border-stone-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BrandEmblem size={32} className="shrink-0" />
            <span className="font-bold text-sm sm:text-lg text-[#063B25] tracking-tight truncate">
              {t('brand.name')}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <LanguageSelector compact />
            <Link
              href="/login"
              className="min-h-[40px] flex items-center text-xs font-semibold text-[#075B35] hover:bg-[#f1f8f4] px-3 py-2 rounded-lg border border-[#badcc8] transition-colors"
            >
              {t('landing.loginBtn')}
            </Link>
            <Link
              href="/register"
              className="hidden sm:flex min-h-[40px] items-center text-xs font-semibold text-white bg-[#075B35] hover:bg-[#063B25] px-4 py-2 rounded-lg shadow-sm transition-colors"
            >
              {t('landing.getStarted')}
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl mx-auto w-full px-3 sm:px-6 py-6 sm:py-12 space-y-8 sm:space-y-12">
        <section className="bg-white rounded-2xl border border-stone-200 border-t-4 border-t-[#075B35] shadow-sm p-5 sm:p-10 flex flex-col md:flex-row items-center gap-6 sm:gap-10">
          <div className="shrink-0 flex justify-center">
            <BrandFullLogo width={200} height={200} className="w-36 h-36 sm:w-52 sm:h-52" />
          </div>

          <div className="flex-1 space-y-4 text-center md:text-start min-w-0">
            <span className="inline-block text-[11px] font-bold tracking-wider uppercase text-[#b45512] bg-[#fff8ef] px-3 py-1 rounded-md border border-[#fed7a8]">
              {t('brand.tagline')}
            </span>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[#063B25] leading-tight">
              {t('landing.heroTitle')}
            </h1>
            <p className="text-sm sm:text-base text-[#52525B] leading-relaxed max-w-2xl">
              {t('landing.heroDesc')}
            </p>

            <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 justify-center md:justify-start">
              <Link
                href="/register"
                className="min-h-[48px] bg-[#075B35] hover:bg-[#063B25] text-white font-semibold text-sm px-6 py-3 rounded-xl shadow-sm flex items-center justify-center gap-2 transition-colors"
              >
                <span>{t('landing.getStarted')}</span>
                <ArrowRight className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
              </Link>
              <Link
                href="/login"
                className="min-h-[48px] bg-white hover:bg-[#f1f8f4] text-[#075B35] border border-[#075B35] font-semibold text-sm px-6 py-3 rounded-xl flex items-center justify-center transition-colors"
              >
                {t('landing.loginBtn')}
              </Link>
            </div>
          </div>
        </section>

        {/* Core Feature Grid */}
        <section aria-label="Platform Capabilities" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {features.map((f, idx) => {
            const Icon = f.icon;
            return (
              <div
                key={idx}
                className="bg-white rounded-xl border border-stone-200 p-5 shadow-sm flex items-start gap-4"
              >
                <div className={`w-11 h-11 rounded-xl shrink-0 flex items-center justify-center ${f.accent}`}>
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-bold text-base text-[#18181B]">{f.title}</h2>
                  <p className="text-xs sm:text-sm text-[#52525B] mt-1 leading-relaxed">{f.desc}</p>
                </div>
              </div>
            );
          })}
        </section>
      </main>

      <footer className="border-t border-stone-200 bg-white py-4 text-center text-xs text-[#52525B] px-4">
        {t('brand.name')} • {t('brand.subtitle')}
      </footer>
    </div>
  );
}
