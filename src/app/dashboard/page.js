'use client';
import React, { Suspense, useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Header from '@/components/Header.jsx';
import NavigationBar from '@/components/NavigationBar.jsx';
import WorkerDashboard from '@/components/WorkerDashboard.jsx';
import BoloVoiceAssistant from '@/components/BoloVoiceAssistant.jsx';
import HisaabLedger from '@/components/HisaabLedger.jsx';
import ContractorInbox from '@/components/ContractorInbox.jsx';
import NotificationsPanel from '@/components/NotificationsPanel.jsx';
import SettingsPanel from '@/components/SettingsPanel.jsx';
import VoicePreferencesPanel from '@/components/VoicePreferencesPanel.jsx';
import UpiPaymentModal from '@/components/UpiPaymentModal.jsx';
import ErrorBoundary from '@/components/ErrorBoundary.jsx';
import { BrandFullLogo } from '@/components/BrandLogo.jsx';
import { generateDisputeProofPDF } from '@/services/pdfGenerator.js';
import speechProvider from '@/services/speech/speechProvider.js';
import { hydrateVoicePreferencesFromUser } from '@/services/voice/voicePreferences.js';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';
import { AlertCircle, RefreshCw, CheckCircle2, Volume2 } from 'lucide-react';

const ALLOWED_TABS = new Set([
  'home',
  'bolo',
  'hisaab',
  'contractor',
  'notifications',
  'settings',
]);

function DashboardWorkspace() {
  const { t, language, setLanguage } = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();

  const urlTab = searchParams.get('tab');
  const urlView = searchParams.get('view');

  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState(urlTab && ALLOWED_TABS.has(urlTab) ? urlTab : 'home');
  const [activeView, setActiveView] = useState(urlView || null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [hisaabStatusFilter, setHisaabStatusFilter] = useState('ALL');
  const [contractorInitialTab, setContractorInitialTab] = useState('PENDING');
  const [workLogs, setWorkLogs] = useState([]);
  const [payments, setPayments] = useState([]);
  const [advances, setAdvances] = useState([]);
  const [summary, setSummary] = useState({});
  const [contractorGroups, setContractorGroups] = useState({});
  const [contractors, setContractors] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [channels, setChannels] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [verifiedBanner, setVerifiedBanner] = useState('');

  const prevStatusMapRef = useRef(new Map());
  const bannerTimerRef = useRef(null);
  const languageRef = useRef(language);
  const tRef = useRef(t);

  useEffect(() => {
    languageRef.current = language;
    tRef.current = t;
  }, [language, t]);

  const [upiModalState, setUpiModalState] = useState({
    isOpen: false,
    contractorId: null,
    contractorName: '',
    amount: 0,
    slipCount: 0,
  });

  // Sync state with Browser Back/Forward URL search parameters
  useEffect(() => {
    const nextTab = urlTab && ALLOWED_TABS.has(urlTab) ? urlTab : 'home';
    setActiveTab(nextTab);
    setActiveView(urlView || null);
  }, [urlTab, urlView]);

  // Auto-collapse sidebar on tablet (768px-1023px) and expand on desktop (>=1024px)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncSidebarForViewport = () => {
      if (window.innerWidth >= 768 && window.innerWidth < 1024) {
        setSidebarCollapsed(true);
      } else if (window.innerWidth >= 1024) {
        setSidebarCollapsed(false);
      }
    };
    syncSidebarForViewport();
    window.addEventListener('resize', syncSidebarForViewport);
    return () => window.removeEventListener('resize', syncSidebarForViewport);
  }, []);

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
      speechProvider.stopSpeaking();
    };
  }, []);

  const triggerSpokenVerifiedAlert = useCallback((alertText) => {
    setVerifiedBanner(alertText);
    speechProvider.speak(alertText, languageRef.current);
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = setTimeout(() => setVerifiedBanner(''), 7000);
  }, []);

  const loadWorkspace = useCallback(async () => {
    setLoadError('');
    try {
      const meRes = await fetch('/api/auth/me');
      if (meRes.status === 401) {
        router.replace('/login');
        return;
      }
      const meJson = await meRes.json();
      if (!meJson.authenticated || !meJson.user) {
        router.replace('/login');
        return;
      }

      const authedUser = meJson.user;
      setUser(authedUser);

      const preferredLang = authedUser.languagePreference?.language || authedUser.language;
      if (preferredLang && typeof window !== 'undefined' && !localStorage.getItem('mm_language')) {
        await setLanguage(preferredLang, false);
      }
      if (typeof window !== 'undefined' && !localStorage.getItem('mm_voice_prefs')) {
        hydrateVoicePreferencesFromUser(authedUser);
      }

      const [ledgerRes, logsRes, notifRes, contractorsRes] = await Promise.all([
        fetch('/api/ledger'),
        fetch('/api/worklogs'),
        fetch('/api/notifications'),
        fetch('/api/contractors'),
      ]);

      if (!ledgerRes.ok || !logsRes.ok) {
        throw new Error('Failed to fetch account ledger');
      }

      const [ledgerJson, logsJson, notifJson, contractorsJson] = await Promise.all([
        ledgerRes.json(),
        logsRes.json(),
        notifRes.json(),
        contractorsRes.json(),
      ]);

      if (ledgerJson.success) {
        setSummary(ledgerJson.summary || {});
        setContractorGroups(ledgerJson.contractorGroups || {});
        setPayments(ledgerJson.payments || []);
        setAdvances(ledgerJson.advances || []);
      }

      if (logsJson.success) {
        const nextLogs = logsJson.data || [];
        if (authedUser.role === 'WORKER' && prevStatusMapRef.current.size > 0) {
          for (const log of nextLogs) {
            const prevStatus = prevStatusMapRef.current.get(log.id);
            if (prevStatus === 'PENDING' && log.status === 'VERIFIED') {
              const shortContractor = String(log.contractorName || tRef.current('common.contractor')).split(' ')[0];
              triggerSpokenVerifiedAlert(
                tRef.current('dashboard.verifiedSpokenAlert', {
                  contractor: shortContractor,
                  amount: log.netDueInr ?? 0,
                })
              );
              break;
            }
          }
        }
        const nextMap = new Map();
        for (const l of nextLogs) nextMap.set(l.id, l.status);
        prevStatusMapRef.current = nextMap;
        setWorkLogs(nextLogs);
      }

      if (notifJson.success) {
        setNotifications(notifJson.data || []);
        setChannels(notifJson.channels || {});
      }
      if (contractorsJson.success) setContractors(contractorsJson.data || []);
    } catch (e) {
      setLoadError(tRef.current('common.loadError'));
    } finally {
      setIsLoading(false);
    }
  }, [router, setLanguage, triggerSpokenVerifiedAlert]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    let channel = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel('mazdoormitra_sync');
      channel.onmessage = () => loadWorkspace();
    }

    const hasPending = workLogs.some((l) => l.status === 'PENDING');
    const poll =
      user?.role === 'WORKER' && hasPending
        ? setInterval(() => {
            if (typeof navigator === 'undefined' || navigator.onLine) {
              loadWorkspace();
            }
          }, 5000)
        : null;

    return () => {
      if (channel) channel.close();
      if (poll) clearInterval(poll);
    };
  }, [workLogs, user?.role, loadWorkspace]);

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/login');
  };

  const handleMarkNotificationRead = async (id) => {
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status: 'READ' }),
      });
      if (res.ok) loadWorkspace();
    } catch (e) {
      setLoadError(t('common.networkError'));
    }
  };

  const handleDownloadPdf = () => {
    generateDisputeProofPDF({
      worker: user,
      contractor: t('hisaab.allContractors'),
      workLogs,
      payments,
      summary,
      lang: language,
    });
  };

  const navigateDashboardRoute = (nextTab, nextView = null) => {
    const resolvedTab = ALLOWED_TABS.has(nextTab) ? nextTab : 'home';
    setActiveTab(resolvedTab);
    setActiveView(nextView);

    if (typeof window !== 'undefined') {
      window.__mmHasInAppHistory = true;
      window.scrollTo({ top: 0, behavior: 'auto' });
    }

    const params = new URLSearchParams();
    if (resolvedTab !== 'home') params.set('tab', resolvedTab);
    if (nextView) params.set('view', nextView);
    const qs = params.toString();
    router.push(qs ? `/dashboard?${qs}` : '/dashboard');
  };

  const handleTabChange = (nextTab) => {
    navigateDashboardRoute(nextTab, null);
  };

  const handleNavigateWithFilter = (tab, statusFilter = 'ALL') => {
    if (tab === 'hisaab') {
      setHisaabStatusFilter(statusFilter);
      if (typeof window !== 'undefined') {
        try {
          const saved = JSON.parse(sessionStorage.getItem('mm_hisaab_filters') || '{}');
          sessionStorage.setItem(
            'mm_hisaab_filters',
            JSON.stringify({ ...saved, filterStatus: statusFilter })
          );
        } catch (e) {}
      }
    } else if (tab === 'contractor') {
      setContractorInitialTab(statusFilter === 'PENDING' ? 'PENDING' : 'ALL_HISTORY');
    }
    navigateDashboardRoute(tab, null);
  };

  const openUpiBillModal = (billOptions = null) => {
    const fallbackGroup = Object.values(contractorGroups)[0];
    setUpiModalState({
      isOpen: true,
      contractorId: billOptions?.contractorId || fallbackGroup?.contractorId || '',
      contractorName: billOptions?.contractorName || fallbackGroup?.contractorName || '',
      amount: billOptions?.amount ?? fallbackGroup?.outstandingBalance ?? summary.totalOutstandingBalance ?? 0,
      slipCount: billOptions?.slipCount ?? fallbackGroup?.logs?.length ?? workLogs.length,
    });
  };

  if (isLoading || !user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAFAF7] p-6 space-y-4">
        <BrandFullLogo width={160} height={160} />
        <div className="w-8 h-8 border-4 border-[#075B35] border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-semibold text-[#075B35]">{t('common.loading')}</p>
      </div>
    );
  }

  const pendingCount = workLogs.filter((l) => l.status === 'PENDING').length;
  const unreadNotifCount = notifications.filter((n) => n.status !== 'READ').length;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAF7] text-[#18181B]">
      <Header
        user={user}
        unreadNotifications={unreadNotifCount}
        onOpenNotifications={() => handleTabChange('notifications')}
        onOpenSettings={() => handleTabChange('settings')}
        onLogout={handleLogout}
      />

      <div className="flex-1 flex">
        <NavigationBar
          activeTab={activeTab}
          onTabChange={handleTabChange}
          role={user.role}
          user={user}
          pendingVerificationCount={pendingCount}
          unreadNotifications={unreadNotifCount}
          isCollapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        />

        <main
          className={`flex-1 min-w-0 w-full pb-20 md:pb-8 transition-[margin] duration-200 ${
            sidebarCollapsed ? 'md:ms-[72px]' : 'md:ms-64'
          }`}
        >
          <div className="max-w-5xl mx-auto">
            {verifiedBanner && (
              <div className="px-3 sm:px-5 pt-4">
                <div
                  role="status"
                  className="bg-[#075B35] text-white px-4 py-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-between gap-2 shadow-sm border border-emerald-700"
                >
                  <span className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-200 shrink-0" aria-hidden="true" />
                    <span>{verifiedBanner}</span>
                  </span>
                  <Volume2 className="w-4 h-4 text-emerald-200 shrink-0" aria-hidden="true" />
                </div>
              </div>
            )}

            {loadError && (
              <div className="px-3 sm:px-5 pt-4">
                <div
                  role="alert"
                  className="bg-rose-50 border border-rose-200 text-rose-900 p-3.5 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold"
                >
                  <span className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
                    <span>{loadError}</span>
                  </span>
                  <button
                    type="button"
                    onClick={loadWorkspace}
                    className="bg-rose-700 hover:bg-rose-800 text-white px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 shrink-0 min-h-[36px]"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('common.refresh')}</span>
                  </button>
                </div>
              </div>
            )}

            <ErrorBoundary resetKey={`${activeTab}-${activeView || ''}`} onReset={loadWorkspace}>
              {activeTab === 'home' && (
                <WorkerDashboard
                  user={user}
                  summary={summary}
                  workLogs={workLogs}
                  onNavigateTab={handleTabChange}
                  onNavigateWithFilter={handleNavigateWithFilter}
                  onOpenUpiModal={() => openUpiBillModal()}
                />
              )}

              {activeTab === 'bolo' && user.role === 'WORKER' && (
                <BoloVoiceAssistant
                  user={user}
                  contractors={contractors}
                  ledgerSummary={summary}
                  onWorkLogCreated={loadWorkspace}
                  onOpenUpiBill={openUpiBillModal}
                  onDownloadPdf={handleDownloadPdf}
                  onBack={() => handleTabChange('home')}
                />
              )}

              {activeTab === 'hisaab' && user.role === 'WORKER' && (
                <HisaabLedger
                  workLogs={workLogs}
                  payments={payments}
                  advances={advances}
                  summary={summary}
                  contractorGroups={contractorGroups}
                  worker={user}
                  initialStatusFilter={hisaabStatusFilter}
                  onOpenUpiModal={openUpiBillModal}
                  onRefresh={loadWorkspace}
                  onBack={() => handleTabChange('home')}
                />
              )}

              {activeTab === 'contractor' && user.role === 'CONTRACTOR' && (
                <ContractorInbox
                  user={user}
                  workLogs={workLogs}
                  initialTab={contractorInitialTab}
                  onRefresh={loadWorkspace}
                  onBack={() => handleTabChange('home')}
                />
              )}

              {activeTab === 'notifications' && (
                <NotificationsPanel
                  notifications={notifications}
                  channels={channels}
                  onMarkRead={handleMarkNotificationRead}
                  onBack={() => handleTabChange('home')}
                />
              )}

              {activeTab === 'settings' && activeView !== 'voice' && (
                <SettingsPanel
                  user={user}
                  onProfileUpdated={(updated) => setUser(updated)}
                  onOpenVoicePreferences={() => navigateDashboardRoute('settings', 'voice')}
                  onBack={() => handleTabChange('home')}
                />
              )}

              {activeTab === 'settings' && activeView === 'voice' && (
                <VoicePreferencesPanel
                  user={user}
                  onBackToSettings={() => navigateDashboardRoute('settings', null)}
                  onSaved={loadWorkspace}
                />
              )}
            </ErrorBoundary>
          </div>
        </main>
      </div>

      <UpiPaymentModal
        isOpen={upiModalState.isOpen}
        onClose={() => setUpiModalState((prev) => ({ ...prev, isOpen: false }))}
        workerId={user.id}
        contractorId={upiModalState.contractorId}
        contractorName={upiModalState.contractorName}
        workerName={user.name}
        workerUpi={user.upiId}
        amount={upiModalState.amount}
        slipCount={upiModalState.slipCount}
        onRecordPaymentSuccess={loadWorkspace}
      />
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAFAF7] p-6 space-y-4">
          <BrandFullLogo width={160} height={160} />
          <div className="w-8 h-8 border-4 border-[#075B35] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <DashboardWorkspace />
    </Suspense>
  );
}
