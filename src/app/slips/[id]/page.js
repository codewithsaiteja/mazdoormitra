'use client';
import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { FileDown } from 'lucide-react';
import WageCard from '@/components/WageCard.jsx';
import BackButton from '@/components/BackButton.jsx';
import ErrorBoundary from '@/components/ErrorBoundary.jsx';
import { BrandEmblem } from '@/components/BrandLogo.jsx';
import { generateDisputeProofPDF } from '@/services/pdfGenerator.js';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';

export default function SlipDetailPage() {
  const { id } = useParams();
  const router = useRouter();
  const { t, language } = useTranslation();
  const [slip, setSlip] = useState(null);
  const [userRole, setUserRole] = useState('WORKER');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([fetch('/api/auth/me').then((r) => r.json()).catch(() => null), fetch(`/api/worklogs/${id}`)])
      .then(async ([meJson, logRes]) => {
        if (meJson?.authenticated && meJson?.user?.role) {
          setUserRole(meJson.user.role);
        }
        if (logRes.status === 401) {
          router.replace('/login');
          return null;
        }
        return await logRes.json();
      })
      .then((json) => {
        if (!json) return;
        if (json.success && json.data) {
          setSlip(json.data);
        } else {
          setError(json.error || t('common.loadError'));
        }
      })
      .catch(() => setError(t('common.networkError')))
      .finally(() => setLoading(false));
  }, [id, router, t]);

  const fallbackHref = userRole === 'CONTRACTOR' ? '/dashboard?tab=contractor' : '/dashboard?tab=hisaab';
  const backLabel = userRole === 'CONTRACTOR' ? t('back.toContractorInbox') : t('back.toHisaab');

  return (
    <div className="min-h-screen bg-[#FAFAF7] p-3 sm:p-5">
      <div className="max-w-2xl mx-auto space-y-4">
        <header className="flex items-center justify-between gap-2 bg-white p-3 rounded-xl border border-stone-200 shadow-sm">
          <BackButton fallbackHref={fallbackHref} label={backLabel} />
          <BrandEmblem size={32} />
          {slip && (
            <button
              type="button"
              onClick={() =>
                generateDisputeProofPDF({
                  worker: { name: slip.workerName },
                  contractor: slip.contractorName,
                  workLogs: [slip],
                  payments: [],
                  lang: language,
                })
              }
              className="min-h-[40px] bg-[#075B35] hover:bg-[#063B25] text-white text-xs font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1.5"
            >
              <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden min-[375px]:inline">{t('hisaab.downloadPdf')}</span>
              <span className="min-[375px]:hidden">PDF</span>
            </button>
          )}
        </header>

        {loading && <p className="text-xs text-center text-[#52525B] py-8">{t('common.loading')}</p>}
        {error && (
          <div role="alert" className="bg-rose-50 border border-rose-200 text-rose-800 p-4 rounded-xl text-xs font-semibold">
            {error}
          </div>
        )}
        <ErrorBoundary>
          {slip && <WageCard log={slip} isContractorView={userRole === 'CONTRACTOR'} />}
        </ErrorBoundary>
      </div>
    </div>
  );
}
