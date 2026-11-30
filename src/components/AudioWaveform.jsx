'use client';
import React, { useEffect, useState } from 'react';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';

export default function AudioWaveform({ isRecording = false, isProcessing = false, levels = null }) {
  const { t } = useTranslation();
  const [bars, setBars] = useState([15, 30, 45, 60, 40, 25, 50, 70, 35, 20, 55, 65, 30, 15]);

  useEffect(() => {
    if (!isRecording) return;
    if (Array.isArray(levels) && levels.length > 0) {
      setBars(levels);
      return;
    }
    const interval = setInterval(() => {
      setBars((prev) => prev.map(() => Math.floor(Math.random() * 58) + 14));
    }, 120);
    return () => clearInterval(interval);
  }, [isRecording, levels]);

  if (!isRecording && !isProcessing) {
    return (
      <div className="flex items-center justify-center gap-1.5 h-8 py-1">
        <span className="text-[11px] font-semibold text-forest-800 bg-forest-50 px-3 py-0.5 rounded-full border border-forest-200">
          {t('bolo.micPrompt')}
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-2">
      <div className="flex items-center justify-center gap-1 h-12 w-full max-w-xs px-4">
        {bars.map((height, i) => (
          <div
            key={i}
            className={`w-1.5 rounded-full transition-all duration-75 ${
              isRecording
                ? 'bg-gradient-to-t from-emerald-700 via-emerald-500 to-orange-500'
                : 'bg-amber-400 animate-pulse'
            }`}
            style={{
              height: isProcessing ? '22px' : `${height}px`,
              opacity: isProcessing ? 0.65 : 1,
            }}
          />
        ))}
      </div>
      <p className="text-xs font-bold mt-1 tracking-wide text-forest-900 animate-pulse">
        {isProcessing ? t('bolo.processing') : t('bolo.listening')}
      </p>
    </div>
  );
}
