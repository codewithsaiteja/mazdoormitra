'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { User, Phone, Lock, Briefcase, Building2, AlertCircle, ArrowRight } from 'lucide-react';
import { BrandFullLogo } from '@/components/BrandLogo.jsx';
import LanguageSelector from '@/components/LanguageSelector.jsx';
import BackButton from '@/components/BackButton.jsx';
import { LANGUAGES } from '@/i18n/config.js';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';

export default function RegisterPage() {
  const { t, language, setLanguage } = useTranslation();
  const router = useRouter();

  const [role, setRole] = useState('WORKER');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [trade, setTrade] = useState('');
  const [firmName, setFirmName] = useState('');
  const [worksiteName, setWorksiteName] = useState('');
  const [upiId, setUpiId] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!name.trim() || !phone.trim() || password.length < 6) {
      setError(t('auth.missingFields'));
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          password,
          role,
          language,
          trade: role === 'WORKER' ? trade.trim() : null,
          firmName: role === 'CONTRACTOR' ? firmName.trim() : null,
          worksiteName: role === 'CONTRACTOR' ? worksiteName.trim() : null,
          upiId: role === 'WORKER' ? upiId.trim() : null,
        }),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        setError(json.error || t('auth.missingFields'));
        return;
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
      <div className="w-full max-w-lg mb-4 flex items-center justify-between gap-2">
        <BackButton fallbackHref="/" label={t('back.toHome')} />
        <LanguageSelector compact />
      </div>

      <div className="w-full max-w-lg bg-white rounded-2xl border border-stone-200 border-t-4 border-t-[#075B35] shadow-sm p-5 sm:p-8 space-y-5">
        <div className="flex flex-col items-center text-center space-y-2">
          <BrandFullLogo width={120} height={120} />
          <h1 className="text-xl font-bold text-[#063B25]">{t('auth.registerTitle')}</h1>
          <p className="text-xs text-[#52525B]">{t('auth.registerSubtitle')}</p>
        </div>

        {error && (
          <div role="alert" className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl text-xs flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Role Switcher */}
          <div>
            <span className="block text-xs font-semibold text-[#18181B] mb-1.5">{t('auth.roleLabel')}</span>
            <div className="grid grid-cols-1 min-[375px]:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRole('WORKER')}
                aria-pressed={role === 'WORKER'}
                className={`min-h-[52px] p-3 rounded-xl border text-start text-xs font-semibold transition-colors flex items-center gap-2 ${
                  role === 'WORKER'
                    ? 'border-[#075B35] bg-[#f1f8f4] text-[#063B25] ring-1 ring-[#075B35]'
                    : 'border-stone-200 text-[#52525B] hover:bg-stone-50'
                }`}
              >
                <Briefcase className="w-4 h-4 text-[#075B35] shrink-0" aria-hidden="true" />
                <span>{t('auth.roleWorker')}</span>
              </button>

              <button
                type="button"
                onClick={() => setRole('CONTRACTOR')}
                aria-pressed={role === 'CONTRACTOR'}
                className={`min-h-[52px] p-3 rounded-xl border text-start text-xs font-semibold transition-colors flex items-center gap-2 ${
                  role === 'CONTRACTOR'
                    ? 'border-[#075B35] bg-[#f1f8f4] text-[#063B25] ring-1 ring-[#075B35]'
                    : 'border-stone-200 text-[#52525B] hover:bg-stone-50'
                }`}
              >
                <Building2 className="w-4 h-4 text-[#F28C28] shrink-0" aria-hidden="true" />
                <span>{t('auth.roleContractor')}</span>
              </button>
            </div>
          </div>

          {/* Language Selection */}
          <div>
            <label htmlFor="reg-lang" className="block text-xs font-semibold text-[#18181B] mb-1">
              {t('auth.languageLabel')}
            </label>
            <select
              id="reg-lang"
              value={language}
              onChange={(e) => setLanguage(e.target.value, false)}
              className="w-full min-h-[44px] p-2.5 text-sm rounded-xl border border-stone-300 bg-white font-semibold"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeName} ({l.name})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label htmlFor="reg-name" className="block text-xs font-semibold text-[#18181B] mb-1">
                {t('auth.nameLabel')}
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#52525B] absolute start-3 top-3.5" aria-hidden="true" />
                <input
                  id="reg-name"
                  type="text"
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('auth.namePlaceholder')}
                  className="w-full min-h-[44px] ps-9 pe-3 py-2.5 text-sm rounded-xl border border-stone-300 bg-[#FAFAF7] focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-phone" className="block text-xs font-semibold text-[#18181B] mb-1">
                {t('auth.phoneLabel')}
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-[#52525B] absolute start-3 top-3.5" aria-hidden="true" />
                <input
                  id="reg-phone"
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
          </div>

          {role === 'WORKER' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label htmlFor="reg-trade" className="block text-xs font-semibold text-[#18181B] mb-1">
                  {t('auth.tradeLabel')}
                </label>
                <input
                  id="reg-trade"
                  type="text"
                  value={trade}
                  onChange={(e) => setTrade(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2.5 text-sm rounded-xl border border-stone-300 bg-[#FAFAF7] focus:bg-white"
                />
              </div>
              <div>
                <label htmlFor="reg-upi" className="block text-xs font-semibold text-[#18181B] mb-1">
                  {t('auth.upiLabel')}
                </label>
                <input
                  id="reg-upi"
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="name@upi"
                  className="w-full min-h-[44px] px-3 py-2.5 text-sm rounded-xl border border-stone-300 bg-[#FAFAF7] focus:bg-white"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label htmlFor="reg-firm" className="block text-xs font-semibold text-[#18181B] mb-1">
                  {t('auth.firmLabel')}
                </label>
                <input
                  id="reg-firm"
                  type="text"
                  value={firmName}
                  onChange={(e) => setFirmName(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2.5 text-sm rounded-xl border border-stone-300 bg-[#FAFAF7] focus:bg-white"
                />
              </div>
              <div>
                <label htmlFor="reg-site" className="block text-xs font-semibold text-[#18181B] mb-1">
                  {t('contractor.worksiteNamePlaceholder')}
                </label>
                <input
                  id="reg-site"
                  type="text"
                  value={worksiteName}
                  onChange={(e) => setWorksiteName(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2.5 text-sm rounded-xl border border-stone-300 bg-[#FAFAF7] focus:bg-white"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="reg-password" className="block text-xs font-semibold text-[#18181B] mb-1">
              {t('auth.passwordLabel')}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#52525B] absolute start-3 top-3.5" aria-hidden="true" />
              <input
                id="reg-password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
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
            <span>{submitting ? t('common.loading') : t('auth.registerButton')}</span>
            <ArrowRight className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
          </button>
        </form>

        <p className="text-center text-xs text-[#52525B] pt-2">
          {t('auth.hasAccount')}{' '}
          <Link href="/login" className="text-[#075B35] font-bold hover:underline">
            {t('auth.loginButton')}
          </Link>
        </p>
      </div>
    </div>
  );
}
