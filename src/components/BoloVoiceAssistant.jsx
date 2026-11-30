'use client';
import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  Send,
  Sparkles,
  AlertTriangle,
  WifiOff,
  RefreshCw,
  Building2,
  Edit3,
  Cpu,
  Volume2,
  Keyboard,
  Square,
  RotateCcw,
} from 'lucide-react';
import AudioWaveform from './AudioWaveform.jsx';
import SlipConfirmationCard from './SlipConfirmationCard.jsx';
import WeeklyWageBillCard from './WeeklyWageBillCard.jsx';
import BackButton from './BackButton.jsx';
import speechProvider from '@/services/speech/speechProvider.js';
import { getVoiceErrorMessage } from '@/services/voiceService.js';
import offlineSyncService from '@/services/offlineSync.js';
import { processWorkerVoiceMessage } from '@/services/aiAgent.js';
import { calculateNetDue } from '@/services/wageCalculator.js';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';

export default function BoloVoiceAssistant({
  user = {},
  contractors = [],
  ledgerSummary = {},
  onWorkLogCreated,
  onOpenUpiBill,
  onDownloadPdf,
  onBack,
}) {
  const { t, language, meta, formatCurrency } = useTranslation();

  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [typedInput, setTypedInput] = useState('');
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [isEditingTranscript, setIsEditingTranscript] = useState(false);
  const [selectedContractorId, setSelectedContractorId] = useState('');
  const [voiceError, setVoiceError] = useState(null);
  const [noiseAlert, setNoiseAlert] = useState(null);
  const [aiNotice, setAiNotice] = useState('');
  const [audioLevels, setAudioLevels] = useState(null);
  const [detectedLangLabel, setDetectedLangLabel] = useState(meta?.nativeName || language);
  const [speechHealth, setSpeechHealth] = useState(null);
  const [offlineQueueCount, setOfflineQueueCount] = useState(0);
  const [conversation, setConversation] = useState([]);
  const [draftCard, setDraftCard] = useState(null);
  const [weeklyBillCard, setWeeklyBillCard] = useState(null);
  const [sessionContext, setSessionContext] = useState({
    sessionId: `session_${Date.now()}`,
    stage: 'IDLE',
    draftLog: null,
  });

  const messagesEndRef = useRef(null);
  const transcriptRef = useRef('');
  const audioUrlRef = useRef(null);
  const lastAttemptRef = useRef(null);
  const pointerDownTimeRef = useRef(0);
  const wasRecordingBeforeDownRef = useRef(false);
  const sessionContextRef = useRef(sessionContext);

  useEffect(() => {
    setDetectedLangLabel(meta?.nativeName || language);
  }, [language, meta?.nativeName]);

  useEffect(() => {
    const unsubSpeak = speechProvider.subscribeSpeaking(setIsSpeaking);
    return () => {
      unsubSpeak();
      speechProvider.stopSpeaking();
    };
  }, []);

  useEffect(() => {
    sessionContextRef.current = sessionContext;
  }, [sessionContext]);

  useEffect(() => {
    setConversation((prev) => {
      const greetingMsg = {
        role: 'assistant',
        text: t('bolo.greeting', { name: user?.name || t('common.worker') }),
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isGreeting: true,
      };
      if (prev.length === 0) return [greetingMsg];
      if (prev.length === 1 && prev[0].isGreeting) return [greetingMsg];
      return prev;
    });
  }, [language, user?.name, t]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [conversation, draftCard, weeklyBillCard, transcript]);

  useEffect(() => {
    speechProvider.checkHealth().then((health) => {
      setSpeechHealth(health);
      if (health && !health.grokConfigured) {
        setAiNotice(t('bolo.aiUnavailableNotice'));
      }
    });
  }, [t]);

  useEffect(() => {
    offlineSyncService.getQueuedRecords().then((items) => setOfflineQueueCount(items.length));
    const unsub = offlineSyncService.subscribe((evt) => {
      if (evt.type === 'ITEM_QUEUED' || evt.type === 'QUEUE_CLEARED') {
        setOfflineQueueCount(evt.queueCount ?? 0);
      } else if (evt.type === 'SYNC_COMPLETE') {
        setOfflineQueueCount(evt.remainingCount ?? 0);
        setConversation((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: t('bolo.syncedMsg', { count: evt.syncedCount }),
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
        onWorkLogCreated?.();
      }
    });
    return () => unsub();
  }, [onWorkLogCreated, t]);

  const langAvailability = speechProvider.getLanguageAvailability(language, speechHealth);

  const startVoiceCapture = async () => {
    setVoiceError(null);
    setNoiseAlert(null);
    setTranscript('');
    transcriptRef.current = '';
    audioUrlRef.current = null;
    setIsEditingTranscript(false);
    setAudioLevels(null);
    setIsRecording(true);

    const started = await speechProvider.startRecording({
      lang: language,
      onAudioLevel: ({ bars }) => {
        setAudioLevels(bars);
      },
      onResult: ({ final, interim }) => {
        const latest = (final || interim || '').trim();
        transcriptRef.current = latest;
        setTranscript(latest);
      },
      onError: (err) => {
        const code = err?.code || 'SPEECH_ERROR';
        setVoiceError(getVoiceErrorMessage(code, t));
        setShowKeyboard(true);
      },
      onEnd: () => {
        setIsRecording(false);
        setAudioLevels(null);
      },
      onAudioAvailable: ({ url }) => {
        audioUrlRef.current = url;
      },
    });

    if (!started) {
      setIsRecording(false);
      setAudioLevels(null);
      setShowKeyboard(true);
      if (!voiceError) {
        setVoiceError(t('bolo.speechUnavailable'));
      }
    }
  };

  const stopVoiceCapture = async () => {
    const res = await speechProvider.stopRecording({
      lang: language,
      browserTranscript: transcriptRef.current || transcript,
    });
    setIsRecording(false);
    setAudioLevels(null);

    if (res.audioDataUrl) {
      audioUrlRef.current = res.audioDataUrl;
    }

    const captured = (res.transcript || transcriptRef.current || '').trim();
    if (captured) {
      setTypedInput(captured);
      setIsEditingTranscript(true);
      await processUserMessage(captured, {
        asrConfidence: res.confidence,
        noiseMetrics: res.noiseMetrics,
      });
    } else if (res.serverError) {
      setVoiceError(res.serverError);
      setShowKeyboard(true);
    }
  };

  const onMicDown = async (e) => {
    e?.preventDefault?.();
    wasRecordingBeforeDownRef.current = isRecording;
    pointerDownTimeRef.current = Date.now();
    if (!isRecording) {
      await startVoiceCapture();
    }
  };

  const onMicUp = async () => {
    const heldMs = Date.now() - pointerDownTimeRef.current;
    if (wasRecordingBeforeDownRef.current) {
      await stopVoiceCapture();
    } else if (heldMs > 380 && isRecording) {
      await stopVoiceCapture();
    }
  };

  const processUserMessage = async (text, voiceMeta = {}) => {
    if (!text || !text.trim()) return;
    const userText = text.trim();
    const currentCtx = sessionContextRef.current;
    const effectiveAudio = audioUrlRef.current || null;
    lastAttemptRef.current = { text: userText, voiceMeta };

    setVoiceError(null);
    setNoiseAlert(null);
    setWeeklyBillCard(null);
    setConversation((prev) => [
      ...prev,
      {
        role: 'user',
        text: userText,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);

    setTypedInput('');
    setIsEditingTranscript(false);
    setTranscript('');
    transcriptRef.current = '';
    setIsProcessing(true);

    const handleResult = async (result, isOfflineFallback = false) => {
      if (result.detectedBlendLabel) {
        setDetectedLangLabel(meta?.nativeName || result.detectedBlendLabel);
      }

      if (result.grokInfo && !result.grokInfo.configured) {
        setAiNotice(t('bolo.aiUnavailableNotice'));
      } else {
        setAiNotice('');
      }

      if (result.speakText) {
        speechProvider.speak(result.speakText, language);
      }

      if (result.action === 'NOISE_RETRY' || result.noiseAlert) {
        const pct = Math.round((result.confidence ?? 0.62) * 100);
        setNoiseAlert({
          confidencePct: pct,
          message: result.displayText || result.speakText,
        });
      }

      let assistantDisplay = result.displayText || result.speakText;

      if (isOfflineFallback && result.action === 'CREATE_WORK_LOG' && result.payload) {
        const targetContractor =
          contractors.find((c) => c.id === result.payload.contractorId) ||
          contractors.find((c) => c.id === selectedContractorId) ||
          contractors[0];

        if (!targetContractor) {
          assistantDisplay = t('bolo.offlineNoContractor');
        } else {
          await offlineSyncService.queueRecord({
            ...result.payload,
            contractorId: targetContractor.id,
            contractorName: targetContractor.name,
            audioUrl: effectiveAudio,
            language,
          });
          assistantDisplay = t('bolo.offlineQueuedMsg', { slipId: result.payload.slipId });
        }
      }

      setConversation((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: assistantDisplay,
          meta: result.providerUsed,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);

      setSessionContext((prev) => ({
        ...prev,
        stage: result.stage,
        draftLog: result.draftLog,
      }));

      if (result.cardData?.type === 'WEEKLY_BILL') {
        setDraftCard(null);
        setWeeklyBillCard(result.cardData);
      } else if (result.cardData && !result.noiseAlert) {
        setDraftCard(result.cardData);
      }

      if (result.action === 'CREATE_WORK_LOG') {
        setDraftCard(null);
        audioUrlRef.current = null;
        onWorkLogCreated?.(result.payload);
      } else if (result.action === 'DOWNLOAD_PDF') {
        onDownloadPdf?.();
      }
    };

    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        throw new Error('OFFLINE');
      }

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userText,
          lang: language,
          sessionContext: currentCtx,
          selectedContractorId: selectedContractorId || null,
          audioUrl: effectiveAudio,
          asrConfidence: voiceMeta.asrConfidence ?? null,
          noiseMetrics: voiceMeta.noiseMetrics ?? null,
          simulateNoise: Boolean(voiceMeta.simulateNoise),
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        if (res.status >= 400 && res.status < 500) {
          setVoiceError(json.error || t('common.loadError'));
          setShowKeyboard(true);
          return;
        }
        throw new Error(json.error || `HTTP ${res.status}`);
      }

      await handleResult(json.data, false);
    } catch (e) {
      const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
      if (isOnline && e.message && !e.message.startsWith('Failed to fetch') && e.message !== 'OFFLINE') {
        setVoiceError(e.message || t('common.networkError'));
        setShowKeyboard(true);
        return;
      }

      const selectedContractor = contractors.find((c) => c.id === selectedContractorId) || null;
      const localResult = await processWorkerVoiceMessage({
        message: userText,
        lang: language,
        strictLanguage: true,
        sessionContext: currentCtx,
        ledgerData: {
          totalBalance: ledgerSummary.totalOutstandingBalance ?? 0,
        },
        registeredContractors: contractors,
        selectedContractor,
        asrConfidence: voiceMeta.asrConfidence ?? null,
        noiseMetrics: voiceMeta.noiseMetrics ?? null,
        simulateNoise: Boolean(voiceMeta.simulateNoise),
      });
      await handleResult(localResult, true);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFieldEdit = async ({ dailyRateInr, overtimeInr, advanceInr }) => {
    const currentDraft = sessionContextRef.current.draftLog || draftCard;
    if (!currentDraft) return;
    const netDueInr = calculateNetDue({ dailyRateInr, overtimeInr, advanceInr });
    const updatedDraft = {
      ...currentDraft,
      dailyRateInr,
      overtimeInr,
      advanceInr,
      netDueInr,
    };
    setSessionContext((prev) => ({
      ...prev,
      stage: 'AWAITING_CONFIRMATION',
      draftLog: updatedDraft,
    }));
    setDraftCard(updatedDraft);
    const speakUpdate = t('bolo.updatedReadBack', {
      daily: dailyRateInr,
      ot: overtimeInr,
      advance: advanceInr,
      net: netDueInr,
    });
    speechProvider.speak(speakUpdate, language);
    setConversation((prev) => [
      ...prev,
      {
        role: 'assistant',
        text: speakUpdate,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (typedInput.trim()) {
      processUserMessage(typedInput.trim());
    }
  };

  const isHeroCaptureMode = !draftCard && !weeklyBillCard && conversation.length <= 1;

  return (
    <div className="px-3 sm:px-5 py-3 sm:py-5 space-y-3">
      {(onBack || isSpeaking) && (
        <div className="flex items-center justify-between gap-2 flex-wrap">
          {onBack ? (
            <BackButton fallbackHref="/dashboard" onBack={onBack} label={t('back.toDashboard')} />
          ) : (
            <span />
          )}
          {isSpeaking && (
            <button
              type="button"
              onClick={() => speechProvider.stopSpeaking()}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-800 text-xs font-bold shadow-xs"
            >
              <Square className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t('bolo.stopSpeaking')}</span>
            </button>
          )}
        </div>
      )}

      {/* Top Fintech Summary Bar */}
      <div className="bg-[#063B25] text-white rounded-xl border border-[#075B35] border-t-4 border-t-[#F28C28] px-4 py-3 shadow-sm flex items-center justify-between gap-2 flex-wrap">
        <div>
          <span className="text-[10px] text-emerald-200 font-semibold uppercase tracking-wider block">
            {t('bolo.pendingBanner')}
          </span>
          <span className="text-xl sm:text-2xl font-extrabold text-white tabular-nums">
            {formatCurrency(ledgerSummary.totalOutstandingBalance ?? 0)}
          </span>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] bg-white/10 border border-white/15 text-emerald-100 px-2.5 py-1 rounded-md font-semibold tabular-nums">
            {t('bolo.verifiedBadge', { count: ledgerSummary.counts?.verified ?? 0 })}
          </span>
          <span className="text-[11px] bg-[#F28C28] text-white px-2.5 py-1 rounded-md font-bold tabular-nums">
            {t('bolo.pendingBadge', { count: ledgerSummary.counts?.pending ?? 0 })}
          </span>
        </div>
      </div>

      {/* Language Detection, Speech Engine & Contractor Controls */}
      <div className="bg-white border border-stone-200 rounded-xl p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs shadow-sm">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-[#f1f8f4] text-[#075B35] border border-[#badcc8] px-2.5 py-1 rounded-md">
            <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{t('bolo.selectedLangLabel', { lang: detectedLangLabel })}</span>
          </span>

          <span
            className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-md border ${
              langAvailability.grokConfigured
                ? 'bg-[#075B35] text-white border-[#075B35]'
                : langAvailability.serverProviderAvailable
                  ? 'bg-emerald-50 text-[#075B35] border-emerald-200'
                  : 'bg-blue-50 text-blue-800 border-blue-200'
            }`}
          >
            <Cpu className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>
              {langAvailability.grokConfigured
                ? 'Grok Voice AI'
                : langAvailability.serverProviderAvailable
                  ? t('bolo.modeServerApi')
                  : t('bolo.modeBrowserFallback', { bcp47: langAvailability.bcp47 })}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 w-full sm:w-auto sm:min-w-[210px]">
          <Building2 className="w-4 h-4 text-[#075B35] shrink-0" aria-hidden="true" />
          <select
            value={selectedContractorId}
            onChange={(e) => setSelectedContractorId(e.target.value)}
            aria-label={t('bolo.selectContractor')}
            className="w-full min-h-[40px] bg-[#FAFAF7] border border-stone-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#18181B]"
          >
            <option value="">{t('bolo.autoDetectContractor')}</option>
            {contractors.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Offline Queue Banner */}
      {offlineQueueCount > 0 && (
        <div className="bg-amber-50 border border-amber-300 text-amber-950 px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold flex items-center gap-1.5">
            <WifiOff className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
            <span>{t('common.offlineSaved')} ({offlineQueueCount})</span>
          </span>
          <button
            type="button"
            onClick={() => offlineSyncService.syncQueuedRecords()}
            className="bg-amber-800 hover:bg-amber-900 text-white px-3 py-1.5 rounded-lg font-semibold text-xs flex items-center gap-1 min-h-[36px]"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('common.syncNow')}</span>
          </button>
        </div>
      )}

      {/* Construction Noise Alert (< 80% Confidence) */}
      {noiseAlert && (
        <div
          role="alert"
          className="bg-amber-50 border border-amber-400 text-amber-950 p-3 rounded-xl flex items-start justify-between gap-2 text-xs shadow-sm"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-bold text-amber-950">
                {t('bolo.noiseAlertTitle', { pct: noiseAlert.confidencePct })}
              </p>
              <p className="font-medium text-amber-900 mt-0.5">{noiseAlert.message}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setNoiseAlert(null)}
            aria-label={t('common.close')}
            className="text-amber-900 font-bold p-1 min-w-[32px] min-h-[32px]"
          >
            ✕
          </button>
        </div>
      )}

      {/* AI Unavailable Notice (Honest Local Mode Transparency) */}
      {aiNotice && (
        <div className="bg-blue-50 border border-blue-200 text-blue-900 px-3 py-2 rounded-xl text-[11px] font-medium flex items-center justify-between gap-2">
          <span>{aiNotice}</span>
          <button
            type="button"
            onClick={() => setAiNotice('')}
            aria-label={t('common.close')}
            className="text-blue-900 font-bold p-1 shrink-0"
          >
            ✕
          </button>
        </div>
      )}

      {/* Voice Availability / Error Notice */}
      {voiceError && (
        <div
          role="alert"
          className="bg-amber-50 border border-amber-300 text-amber-950 p-3 rounded-xl flex items-start justify-between gap-2 text-xs"
        >
          <div className="flex items-start gap-2 flex-1 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <span className="break-words">{voiceError}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {lastAttemptRef.current && (
              <button
                type="button"
                onClick={() =>
                  processUserMessage(lastAttemptRef.current.text, lastAttemptRef.current.voiceMeta)
                }
                disabled={isProcessing}
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#075B35] hover:bg-[#063B25] text-white text-[11px] font-semibold inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>{t('bolo.retryLast')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setVoiceError(null)}
              aria-label={t('common.close')}
              className="text-amber-900 font-bold p-1"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Conversation Stream & Active Cards */}
      {(!isHeroCaptureMode || isRecording) && (
        <div className="space-y-3">
          {conversation.map((msg, index) => {
            const isUser = msg.role === 'user';
            return (
              <div key={index} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[90%] sm:max-w-[82%] rounded-xl px-3.5 py-2.5 text-xs shadow-sm ${
                    isUser
                      ? 'bg-[#075B35] text-white'
                      : 'bg-white text-[#18181B] border border-stone-200'
                  }`}
                >
                  {!isUser && (
                    <div className="flex items-center justify-between gap-2 text-[#075B35] font-bold mb-1 text-[11px]">
                      <span className="flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-[#F28C28]" aria-hidden="true" />
                        <span>{t('brand.name')}</span>
                      </span>
                      {msg.meta && (
                        <span className="text-[10px] font-medium bg-[#f1f8f4] text-[#075B35] px-1.5 py-0.5 rounded">
                          {msg.meta}
                        </span>
                      )}
                    </div>
                  )}
                  <p className="leading-relaxed whitespace-pre-wrap text-[13px]">{msg.text}</p>
                  <div className={`text-[10px] mt-1 text-end ${isUser ? 'text-emerald-200' : 'text-[#52525B]'}`}>
                    {msg.time}
                  </div>
                </div>
              </div>
            );
          })}

          {isRecording && (
            <div className="flex flex-col items-end">
              <div className="max-w-[90%] rounded-xl p-3 text-xs bg-[#f1f8f4] border border-[#8bc3a3] text-[#063B25] shadow-sm">
                <span className="text-[10px] font-bold text-[#075B35] block mb-0.5">
                  {t('bolo.liveTranscript', { lang: detectedLangLabel })}
                </span>
                <p className="italic text-sm font-medium">{transcript || t('bolo.listening')}</p>
              </div>
            </div>
          )}

          {draftCard && (
            <SlipConfirmationCard
              draftData={draftCard}
              onConfirm={() => processUserMessage(t('common.confirm'))}
              onEditField={handleFieldEdit}
              isSubmitting={isProcessing}
            />
          )}

          {weeklyBillCard && (
            <WeeklyWageBillCard
              billData={weeklyBillCard}
              worker={user}
              onOpenUpiModal={onOpenUpiBill}
              onDownloadPdf={onDownloadPdf}
            />
          )}

          <div ref={messagesEndRef} />
        </div>
      )}

      {/* Voice Capture Console (Always Accessible, Never Cramped) */}
      <section
        aria-label={t('bolo.micPrompt')}
        className={`bg-white border border-stone-200 rounded-2xl px-4 py-4 shadow-sm flex flex-col items-center gap-3 ${
          isHeroCaptureMode ? 'min-h-[300px] sm:min-h-[340px] justify-between' : ''
        }`}
      >
        {isHeroCaptureMode && (
          <p className="text-center text-xs sm:text-sm font-medium text-[#52525B] max-w-md">
            {t('bolo.heroHint')}
          </p>
        )}

        <div className="w-full">
          <AudioWaveform isRecording={isRecording} isProcessing={isProcessing} levels={audioLevels} />
        </div>

        <button
          type="button"
          onPointerDown={onMicDown}
          onPointerUp={onMicUp}
          onPointerCancel={onMicUp}
          className={`relative rounded-full flex flex-col items-center justify-center shadow-md transition-transform select-none touch-none active:scale-95 ${
            isHeroCaptureMode ? 'w-36 h-36 sm:w-44 sm:h-44' : 'w-20 h-20'
          } ${
            isRecording
              ? 'bg-rose-600 text-white ring-4 ring-rose-200 animate-pulse'
              : 'bg-[#075B35] hover:bg-[#063B25] text-white ring-4 ring-[#dceee3] animate-mic-pulse'
          }`}
          aria-label={t('bolo.micPrompt')}
          title={t('bolo.micPrompt')}
        >
          {isRecording ? (
            <MicOff className={isHeroCaptureMode ? 'w-11 h-11' : 'w-7 h-7'} aria-hidden="true" />
          ) : (
            <Mic className={isHeroCaptureMode ? 'w-11 h-11' : 'w-7 h-7'} aria-hidden="true" />
          )}
          {isHeroCaptureMode && (
            <span className="mt-2 text-xs sm:text-sm font-bold tracking-wide">
              {isRecording ? t('bolo.releaseToSend') : t('bolo.holdToSpeak')}
            </span>
          )}
        </button>

        {/* Accessible Text Fallback Control */}
        <div className="w-full flex items-center justify-end gap-2 flex-wrap pt-1 border-t border-stone-100">
          <button
            type="button"
            onClick={() => setShowKeyboard((s) => !s)}
            className="min-h-[40px] text-xs font-semibold text-[#18181B] bg-stone-100 hover:bg-stone-200 border border-stone-200 px-3 py-1.5 rounded-lg flex items-center gap-1.5"
          >
            <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showKeyboard ? t('common.close') : t('bolo.typeFallbackBtn')}</span>
          </button>
        </div>

        {(showKeyboard || isEditingTranscript) && (
          <form onSubmit={handleSubmit} className="w-full flex items-center gap-2">
            {isEditingTranscript && <Edit3 className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />}
            <input
              type="text"
              value={typedInput}
              onChange={(e) => setTypedInput(e.target.value)}
              placeholder={t('bolo.inputPlaceholder')}
              aria-label={t('bolo.inputPlaceholder')}
              className="flex-1 min-h-[44px] text-xs sm:text-sm px-3.5 py-2 rounded-xl border border-stone-300 bg-[#FAFAF7] focus:bg-white text-[#18181B]"
            />
            <button
              type="submit"
              disabled={isProcessing || !typedInput.trim()}
              aria-label={t('bolo.sendTranscript')}
              className="min-w-[44px] min-h-[44px] rounded-xl bg-[#075B35] hover:bg-[#063B25] text-white flex items-center justify-center shadow-sm disabled:opacity-40"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
