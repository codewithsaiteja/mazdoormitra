'use client';
import React, { useState, useEffect } from 'react';
import { User, Languages, Cpu, CheckCircle2, ShieldCheck, AlertCircle, Volume2, ArrowRight } from 'lucide-react';
import BackButton from './BackButton.jsx';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';
import { getAllLanguagesCoverage, DIALECTS } from '@/i18n/index.js';
import speechProvider from '@/services/speech/speechProvider.js';

export default function SettingsPanel({ user = {}, onProfileUpdated, onOpenVoicePreferences, onBack }) {
  const { t, language, meta, setLanguage } = useTranslation();
  const [name, setName] = useState(user.name || '');
  const [trade, setTrade] = useState(user.trade || '');
  const [firmName, setFirmName] = useState(user.firmName || '');
  const [upiId, setUpiId] = useState(user.upiId || '');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [saveError, setSaveError] = useState('');
  const [speechHealth, setSpeechHealth] = useState(null);
  const [voiceTestMsg, setVoiceTestMsg] = useState('');

  useEffect(() => {
    setName(user.name || '');
    setTrade(user.trade || '');
    setFirmName(user.firmName || '');
    setUpiId(user.upiId || '');
  }, [user]);

  useEffect(() => {
    speechProvider.checkHealth(true).then(setSpeechHealth);
  }, []);

  const allCoverages = getAllLanguagesCoverage();

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    setSaveError('');
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, trade, firmName, upiId, language }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setSavedMsg(t('settings.savedSuccess'));
        onProfileUpdated?.(json.user);
      } else {
        setSaveError(json.error || t('settings.saveFailed'));
      }
    } catch (e) {
      setSaveError(t('common.networkError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="px-3 sm:px-5 py-4 sm:py-6 space-y-5 pb-24 md:pb-8">
      {onBack && (
        <div>
          <BackButton fallbackHref="/dashboard" onBack={onBack} label={t('back.toDashboard')} />
        </div>
      )}
      <h1 className="text-lg sm:text-xl font-bold text-[#18181B]">{t('settings.title')}</h1>

      {/* Profile Form */}
      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-6 shadow-sm space-y-4">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[#075B35] flex items-center gap-1.5">
          <User className="w-4 h-4" aria-hidden="true" />
          <span>{t('settings.profileSection')}</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label htmlFor="settings-name" className="block font-semibold text-[#18181B] mb-1">
              {t('auth.nameLabel')}
            </label>
            <input
              id="settings-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[44px] p-2.5 rounded-xl border border-stone-300 bg-[#FAFAF7] focus:bg-white text-sm"
            />
          </div>

          <div>
            <label htmlFor="settings-phone" className="block font-semibold text-[#18181B] mb-1">
              {t('auth.phoneLabel')}
            </label>
            <input
              id="settings-phone"
              type="text"
              value={user.phone || ''}
              disabled
              className="w-full min-h-[44px] p-2.5 rounded-xl border border-stone-200 bg-stone-100 text-[#52525B] text-sm"
            />
          </div>

          {user.role === 'WORKER' ? (
            <>
              <div>
                <label htmlFor="settings-trade" className="block font-semibold text-[#18181B] mb-1">
                  {t('auth.tradeLabel')}
                </label>
                <input
                  id="settings-trade"
                  type="text"
                  value={trade}
                  onChange={(e) => setTrade(e.target.value)}
                  className="w-full min-h-[44px] p-2.5 rounded-xl border border-stone-300 bg-[#FAFAF7] focus:bg-white text-sm"
                />
              </div>
              <div>
                <label htmlFor="settings-upi" className="block font-semibold text-[#18181B] mb-1">
                  {t('auth.upiLabel')}
                </label>
                <input
                  id="settings-upi"
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="name@upi"
                  className="w-full min-h-[44px] p-2.5 rounded-xl border border-stone-300 bg-[#FAFAF7] focus:bg-white text-sm"
                />
              </div>
            </>
          ) : (
            <div className="sm:col-span-2">
              <label htmlFor="settings-firm" className="block font-semibold text-[#18181B] mb-1">
                {t('auth.firmLabel')}
              </label>
              <input
                id="settings-firm"
                type="text"
                value={firmName}
                onChange={(e) => setFirmName(e.target.value)}
                className="w-full min-h-[44px] p-2.5 rounded-xl border border-stone-300 bg-[#FAFAF7] focus:bg-white text-sm"
              />
            </div>
          )}
        </div>

        {savedMsg && (
          <div role="status" className="bg-[#f1f8f4] border border-[#badcc8] text-[#063B25] p-3 rounded-xl text-xs flex items-center gap-1.5 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-[#075B35] shrink-0" aria-hidden="true" />
            <span>{savedMsg}</span>
          </div>
        )}

        {saveError && (
          <div role="alert" className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl text-xs flex items-center gap-1.5 font-semibold">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
            <span>{saveError}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="min-h-[44px] bg-[#075B35] hover:bg-[#063B25] text-white font-semibold text-xs px-5 py-2.5 rounded-xl shadow-sm disabled:opacity-50"
        >
          {t('settings.saveProfile')}
        </button>
      </form>

      {/* Voice Preferences Card */}
      <button
        type="button"
        onClick={() => onOpenVoicePreferences?.()}
        className="w-full bg-white hover:bg-[#f1f8f4] rounded-2xl border border-stone-200 hover:border-[#075B35] p-4 sm:p-5 shadow-sm flex items-center justify-between gap-3 text-start transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[#f1f8f4] border border-[#badcc8] text-[#075B35] flex items-center justify-center shrink-0">
            <Volume2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#18181B]">{t('voice.openVoicePrefs')}</p>
            <p className="text-xs text-[#52525B] truncate">{t('voice.openVoicePrefsDesc')}</p>
          </div>
        </div>
        <ArrowRight className="w-4 h-4 text-[#075B35] shrink-0 rtl:rotate-180" aria-hidden="true" />
      </button>

      {/* Speech & AI Provider Health */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-6 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-xs font-bold uppercase tracking-wider text-blue-800 flex items-center gap-1.5">
            <Cpu className="w-4 h-4 text-blue-700" aria-hidden="true" />
            <span>{t('settings.speechHealthSection')}</span>
          </h2>
          <button
            type="button"
            onClick={async () => {
              const h = await speechProvider.checkHealth(true);
              setSpeechHealth(h);
              const sample = t('voice.samplePhrase', { lang: meta?.nativeName || language });
              await speechProvider.speak(sample, language);
              setVoiceTestMsg(h.statusMessage || sample);
            }}
            className="min-h-[40px] text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white px-3.5 py-2 rounded-xl flex items-center gap-1.5"
          >
            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('settings.testVoiceBtn')}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <div
            className={`p-3 rounded-xl border ${
              speechHealth?.grokConfigured
                ? 'bg-[#f1f8f4] border-[#badcc8]'
                : 'bg-amber-50 border-amber-200'
            }`}
          >
            <span className="text-[#52525B] block text-[11px] font-semibold">{t('settings.grokTitle')}</span>
            <span className="font-bold text-[#18181B]">
              {speechHealth?.grokConfigured
                ? `${t('settings.configured')} (${speechHealth.grokChatModel || 'grok'})`
                : t('settings.notConfigured')}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-[#FAFAF7] border border-stone-200">
            <span className="text-[#52525B] block text-[11px]">{t('settings.sarvamTitle')}</span>
            <span className="font-bold text-[#18181B]">
              {speechHealth?.sarvamConfigured ? t('settings.configured') : t('settings.notConfigured')}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-[#FAFAF7] border border-stone-200">
            <span className="text-[#52525B] block text-[11px]">{t('settings.bhashiniTitle')}</span>
            <span className="font-bold text-[#18181B]">
              {speechHealth?.bhashiniConfigured ? t('settings.configured') : t('settings.notConfigured')}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-[#FAFAF7] border border-stone-200">
            <span className="text-[#52525B] block text-[11px]">{t('settings.aiModeTitle')}</span>
            <span className="font-bold text-[#18181B]">
              {speechHealth?.activeVoiceMode?.toUpperCase() || 'BROWSER'} ({speechHealth?.ollamaConfigured || 'auto'})
            </span>
          </div>
        </div>

        {voiceTestMsg && (
          <p className="text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-xl px-3 py-2">
            {voiceTestMsg}
          </p>
        )}
      </div>

      {/* 22 Scheduled Languages + English Matrix */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-6 shadow-sm space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#075B35] flex items-center gap-1.5">
            <Languages className="w-4 h-4" aria-hidden="true" />
            <span>{t('settings.languageSection')} {t('settings.languagesCount', { count: allCoverages.length })}</span>
          </h2>
          <span className="text-[11px] text-[#52525B]">
            {t('settings.dialectsLabel')}: {DIALECTS.map((d) => `${d.nativeName} (${d.name})`).join(', ')}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {allCoverages.map((lang) => {
            const isSelected = language === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => setLanguage(lang.code)}
                aria-pressed={isSelected}
                className={`min-h-[60px] p-3 rounded-xl border text-start transition-colors flex items-center justify-between gap-2 ${
                  isSelected
                    ? 'border-[#075B35] bg-[#f1f8f4] ring-1 ring-[#075B35]'
                    : 'border-stone-200 hover:border-[#075B35]/50 bg-white'
                }`}
              >
                <div className="min-w-0">
                  <p className="font-bold text-sm text-[#18181B] truncate">{lang.nativeName}</p>
                  <p className="text-[11px] text-[#52525B] truncate">
                    {lang.name} ({lang.bcp47}) {lang.dir === 'rtl' ? `• ${t('settings.rtlTag')}` : ''}
                  </p>
                </div>
                <div className="text-end shrink-0">
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md tabular-nums ${
                      lang.isReviewed
                        ? 'bg-emerald-50 text-[#075B35] border border-emerald-200'
                        : 'bg-amber-50 text-amber-900 border border-amber-200'
                    }`}
                  >
                    {lang.isReviewed ? (
                      <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="w-3 h-3" aria-hidden="true" />
                    )}
                    <span>{lang.coveragePercent}%</span>
                  </span>
                  <span className="block text-[10px] text-[#52525B] mt-0.5">
                    {lang.isReviewed ? t('settings.reviewedLabel') : t('settings.draftLabel')}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
