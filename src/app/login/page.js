'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Lock, Phone, AlertCircle, ArrowRight } from 'lucide-react';
import { BrandFullLogo } from '@/components/BrandLogo.jsx';
import LanguageSelector from '@/components/LanguageSelector.jsx';
import BackButton from '@/components/BackButton.jsx';
import { hydrateVoicePreferencesFromUser } from '@/services/voice/voicePreferences.js';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';

export default function LoginPage() {
  const { t, setLanguage } = useTranslation();
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!phone.trim() || !password) {
      setError(t('auth.missingFields'));
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phone.trim(), password }),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        setError(json.error || t('auth.invalidCredentials'));
        return;
      }

      if (json.user?.language) {
        await setLanguage(json.user.language, false);
      }
      if (json.user) {
        hydrateVoicePreferencesFromUser(json.user);
      }

      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setError(t('common.networkError'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAF7] flex flex-col justify-center items-center p-3 sm:p-4 py-8">
      <div className="w-full max-w-md mb-4 flex items-center justify-between gap-2">
        <BackButton fallbackHref="/" label={t('back.toHome')} />
        <LanguageSelector compact />
      </div>

      <div className="w-full max-w-md bg-white rounded-2xl border border-stone-200 border-t-4 border-t-[#075B35] shadow-sm p-5 sm:p-8 space-y-5">
        <div className="flex flex-col items-center text-center space-y-2">
          <BrandFullLogo width={120} height={120} />
          <h1 className="text-xl font-bold text-[#063B25]">{t('auth.loginTitle')}</h1>
          <p className="text-xs text-[#52525B]">{t('auth.loginSubtitle')}</p>
        </div>

        {error && (
          <div role="alert" className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl text-xs flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-phone" className="block text-xs font-semibold text-[#18181B] mb-1">
              {t('auth.phoneLabel')}
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-[#52525B] absolute start-3 top-3.5" aria-hidden="true" />
              <input
                id="login-phone"
                type="tel"
                required
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t('auth.phonePlaceholder')}
                className="w-full min-h-[44px] ps-9 pe-3 py-2.5 text-sm rounded-xl border border-stone-300 bg-[#FAFAF7] focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold text-[#18181B] mb-1">
              {t('auth.passwordLabel')}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#52525B] absolute start-3 top-3.5" aria-hidden="true" />
              <input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('auth.passwordPlaceholder')}
                className="w-full min-h-[44px] ps-9 pe-3 py-2.5 text-sm rounded-xl border border-stone-300 bg-[#FAFAF7] focus:bg-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] bg-[#075B35] hover:bg-[#063B25] text-white font-semibold py-3 rounded-xl shadow-sm flex items-center justify-center gap-2 text-sm transition-colors disabled:opacity-50"
          >
            <span>{submitting ? t('common.loading') : t('auth.loginButton')}</span>
            <ArrowRight className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
          </button>
        </form>

        <p className="text-center text-xs text-[#52525B] pt-1">
          {t('auth.noAccount')}{' '}
          <Link href="/register" className="text-[#075B35] font-bold hover:underline">
            {t('auth.registerButton')}
          </Link>
        </p>
      </div>
    </div>
  );
}
