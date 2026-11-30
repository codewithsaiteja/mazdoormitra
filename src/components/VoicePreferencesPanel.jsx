'use client';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Volume2,
  Square,
  Save,
  CheckCircle2,
  AlertCircle,
  Sliders,
  UserCheck,
  Sparkles,
} from 'lucide-react';
import BackButton from './BackButton.jsx';
import LanguageSelector from './LanguageSelector.jsx';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';
import {
  getVoicePreferences,
  saveVoicePreferences,
  DEFAULT_VOICE_PREFERENCES,
} from '@/services/voice/voicePreferences.js';
import speechSynthesisService from '@/services/voice/speechSynthesisService.js';

export default function VoicePreferencesPanel({ user, onBackToSettings, onSaved }) {
  const { t, language, meta } = useTranslation();
  const initialPrefs = useMemo(() => getVoicePreferences(), []);

  const [voiceGender, setVoiceGender] = useState(
    user?.languagePreference?.voiceGender || initialPrefs.voiceGender || DEFAULT_VOICE_PREFERENCES.voiceGender
  );
  const [speechRate, setSpeechRate] = useState(
    user?.languagePreference?.speechRate ?? initialPrefs.speechRate ?? DEFAULT_VOICE_PREFERENCES.speechRate
  );
  const [speechPitch, setSpeechPitch] = useState(
    user?.languagePreference?.speechPitch ?? initialPrefs.speechPitch ?? DEFAULT_VOICE_PREFERENCES.speechPitch
  );
  const [voicesVersion, setVoicesVersion] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    speechSynthesisService.loadVoices(1200).then(() => {
      setVoicesVersion((v) => v + 1);
    });
    const unsubVoices = speechSynthesisService.subscribeVoicesChanged(() => {
      setVoicesVersion((v) => v + 1);
    });
    const unsubSpeak = speechSynthesisService.subscribeState((speaking) => {
      setIsSpeaking(speaking);
    });
    return () => {
      unsubVoices();
      unsubSpeak();
      speechSynthesisService.stop();
    };
  }, []);

  const availability = useMemo(() => {
    void voicesVersion;
    return speechSynthesisService.inspectVoiceAvailability(language, voiceGender);
  }, [language, voiceGender, voicesVersion]);

  const handleTestVoice = async () => {
    const sample = t('voice.samplePhrase', { lang: meta.nativeName || meta.name });
    await speechSynthesisService.speak(sample, {
      lang: language,
      voiceGender,
      speechRate,
      speechPitch,
      useExternalAdapter: false,
    });
  };

  const handleStopVoice = () => {
    speechSynthesisService.stop();
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setStatusMsg(null);
    const res = await saveVoicePreferences({ voiceGender, speechRate, speechPitch }, language);
    setIsSaving(false);

    if (res.ok) {
      setIsDirty(false);
      setStatusMsg({ type: 'success', text: t('voice.savedMsg') });
      onSaved?.();
    } else {
      setStatusMsg({ type: 'error', text: t('voice.saveError') });
    }
  };

  const renderAvailabilityNotice = () => {
    if (!availability.supported) {
      return (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
          {t('voice.statusUnsupported')}
        </p>
      );
    }

    const voiceName = availability.voice?.name || '-';
    if (availability.fallbackReason === 'NO_NATIVE_LANG_VOICE') {
      return (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
          {t('voice.statusNoLangVoice', { lang: `${meta.nativeName} (${meta.bcp47})`, voiceName })}
        </p>
      );
    }

    if (availability.fallbackReason === 'NO_EXPLICIT_GENDER_VOICE') {
      const reqLabel = voiceGender === 'female' ? t('voice.genderFemale') : t('voice.genderMale');
      return (
        <p className="text-xs text-blue-900 bg-blue-50 border border-blue-200 rounded-xl px-3 py-2">
          {t('voice.statusNoGenderFallback', {
            lang: `${meta.nativeName} (${meta.bcp47})`,
            requested: reqLabel,
            voiceName,
          })}
        </p>
      );
    }

    const genderLabel =
      availability.matchedGender === 'female'
        ? t('voice.genderFemale')
        : availability.matchedGender === 'male'
        ? t('voice.genderMale')
        : t('voice.genderAuto');

    return (
      <p className="text-xs text-[#063B25] bg-[#f1f8f4] border border-[#badcc8] rounded-xl px-3 py-2">
        {t('voice.statusGenderMatched', {
          gender: genderLabel,
          voiceName,
          lang: `${meta.nativeName} (${meta.bcp47})`,
        })}
      </p>
    );
  };

  return (
    <div className="px-3 sm:px-5 py-4 sm:py-6 space-y-5 max-w-3xl mx-auto">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <BackButton
          fallbackHref="/dashboard?tab=settings"
          onBack={onBackToSettings}
          label={t('back.toSettings')}
          isDirty={isDirty}
        />
        <span className="text-xs font-semibold text-[#075B35] bg-[#f1f8f4] border border-[#badcc8] px-3 py-1.5 rounded-lg">
          {meta.nativeName} ({meta.bcp47})
        </span>
      </div>

      <div>
        <h1 className="text-lg sm:text-xl font-bold text-[#18181B] flex items-center gap-2">
          <Volume2 className="w-5 h-5 text-[#075B35]" aria-hidden="true" />
          <span>{t('voice.sectionTitle')}</span>
        </h1>
        <p className="text-xs sm:text-sm text-[#52525B] mt-0.5">{t('voice.sectionSubtitle')}</p>
      </div>

      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-6 shadow-sm space-y-5">
        {/* Global Language Link */}
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-[#18181B]">
            {t('settings.languageSection')}
          </label>
          <LanguageSelector compact={false} className="w-full" />
        </div>

        {/* Gender Radio Cards */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-[#18181B]">
            {t('voice.genderLabel')}
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {[
              { id: 'auto', label: t('voice.genderAuto'), icon: Sparkles },
              { id: 'female', label: t('voice.genderFemale'), icon: UserCheck },
              { id: 'male', label: t('voice.genderMale'), icon: UserCheck },
            ].map((opt) => {
              const Icon = opt.icon;
              const selected = voiceGender === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setVoiceGender(opt.id);
                    setIsDirty(true);
                  }}
                  aria-pressed={selected}
                  className={`min-h-[52px] px-3.5 py-2.5 rounded-xl border text-start flex items-center gap-2.5 transition-colors ${
                    selected
                      ? 'bg-[#075B35] text-white border-[#075B35] shadow-xs'
                      : 'bg-[#FAFAF7] text-[#18181B] border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${selected ? 'text-emerald-200' : 'text-[#075B35]'}`}
                    aria-hidden="true"
                  />
                  <span className="text-xs sm:text-sm font-bold">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Speed & Pitch Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-[#FAFAF7] p-3.5 rounded-xl border border-stone-200 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[#18181B]">
              <label htmlFor="voice-speed-range" className="flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-[#075B35]" aria-hidden="true" />
                <span>{t('voice.speedLabel')}</span>
              </label>
              <span className="font-mono text-[#075B35] font-bold">{Number(speechRate).toFixed(2)}x</span>
            </div>
            <input
              id="voice-speed-range"
              type="range"
              min="0.7"
              max="1.35"
              step="0.05"
              value={speechRate}
              onChange={(e) => {
                setSpeechRate(Number(e.target.value));
                setIsDirty(true);
              }}
              className="w-full accent-[#075B35]"
            />
            <div className="flex items-center justify-between gap-1 pt-1">
              {[
                { label: t('voice.speedSlow'), val: 0.8 },
                { label: t('voice.speedNormal'), val: 1.0 },
                { label: t('voice.speedFast'), val: 1.2 },
              ].map((preset) => (
                <button
                  key={preset.val}
                  type="button"
                  onClick={() => {
                    setSpeechRate(preset.val);
                    setIsDirty(true);
                  }}
                  className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 text-[#18181B]"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-[#FAFAF7] p-3.5 rounded-xl border border-stone-200 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[#18181B]">
              <label htmlFor="voice-pitch-range" className="flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-[#075B35]" aria-hidden="true" />
                <span>{t('voice.pitchLabel')}</span>
              </label>
              <span className="font-mono text-[#075B35] font-bold">{Number(speechPitch).toFixed(2)}</span>
            </div>
            <input
              id="voice-pitch-range"
              type="range"
              min="0.75"
              max="1.25"
              step="0.05"
              value={speechPitch}
              onChange={(e) => {
                setSpeechPitch(Number(e.target.value));
                setIsDirty(true);
              }}
              className="w-full accent-[#075B35]"
            />
            <div className="flex items-center justify-between gap-1 pt-1">
              {[
                { label: t('voice.pitchLow'), val: 0.85 },
                { label: t('voice.pitchBalanced'), val: 1.0 },
                { label: t('voice.pitchHigh'), val: 1.15 },
              ].map((preset) => (
                <button
                  key={preset.val}
                  type="button"
                  onClick={() => {
                    setSpeechPitch(preset.val);
                    setIsDirty(true);
                  }}
                  className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 text-[#18181B]"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Honest Device Voice Availability Status */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#52525B]">
            <span>{t('voice.activeVoiceLabel')}</span>
            <span>
              {t('voice.availableVoicesCount', {
                count: availability.availableForLangCount || 0,
                lang: meta.nativeName,
              })}
            </span>
          </div>
          {renderAvailabilityNotice()}
        </div>

        {/* Preview & Save Buttons */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleTestVoice}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white hover:bg-[#f1f8f4] border border-[#075B35] text-[#075B35] font-semibold text-xs sm:text-sm flex items-center gap-2 transition-colors"
          >
            <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('voice.testVoiceBtn')}</span>
          </button>

          {isSpeaking && (
            <button
              type="button"
              onClick={handleStopVoice}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-800 font-semibold text-xs sm:text-sm flex items-center gap-2 transition-colors"
            >
              <Square className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t('voice.stopVoiceBtn')}</span>
            </button>
          )}

          <button
            type="submit"
            disabled={isSaving}
            className="ms-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-[#075B35] hover:bg-[#063B25] text-white font-semibold text-xs sm:text-sm flex items-center gap-2 shadow-sm disabled:opacity-60 transition-colors"
          >
            <Save className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{isSaving ? t('voice.savingBtn') : t('voice.saveBtn')}</span>
          </button>
        </div>

        {statusMsg && (
          <div
            role="status"
            className={`text-xs font-semibold px-3.5 py-2.5 rounded-xl border flex items-center gap-2 ${
              statusMsg.type === 'success'
                ? 'bg-[#f1f8f4] border-[#badcc8] text-[#063B25]'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {statusMsg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#075B35]" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" aria-hidden="true" />
            )}
            <span>{statusMsg.text}</span>
          </div>
        )}
      </form>
    </div>
  );
}
