import React, { Suspense, lazy, useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AdsterraNativeBanner } from './components/AdsterraNativeBanner';
import { AdsterraSidebarBanner } from './components/AdsterraSidebarBanner';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExamView } from './components/ExamView';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { LeaderboardView } from './components/LeaderboardView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ReadingView } from './components/ReadingView';
import { SegmentsView } from './components/SegmentsView';
import { UserDashboardView } from './components/UserDashboardView';
import type { InfoModalType } from './components/InfoModal';

const AdminPanelView = lazy(() =>
  import('./components/AdminPanelView').then((m) => ({ default: m.AdminPanelView }))
);
const JobCircularsView = lazy(() =>
  import('./components/JobCircularsView').then((m) => ({ default: m.JobCircularsView }))
);
const InfoModal = lazy(() =>
  import('./components/InfoModal').then((m) => ({ default: m.InfoModal }))
);
const LoginModal = lazy(() =>
  import('./components/LoginModal').then((m) => ({ default: m.LoginModal }))
);

const AppShell: React.FC = () => {
  const { bn, route, navigate, registerBackHandler, siteSettings, toast, clearToast, isAdmin, clearAuthErrorHint } = useApp();
  const [loginModalState, setLoginModalState] = useState<{ open: boolean; mode: 'user' | 'admin' }>({
    open: false,
    mode: 'user',
  });
  const [infoModal, setInfoModal] = useState<InfoModalType>(null);

  useEffect(() => {
    if (!infoModal) return;
    return registerBackHandler('app-info-modal', () => {
      setInfoModal(null);
      return true;
    });
  }, [infoModal, registerBackHandler]);

  useEffect(() => {
    if (!loginModalState.open) return;
    return registerBackHandler('app-login-modal', () => {
      setLoginModalState((prev) => ({ ...prev, open: false }));
      return true;
    });
  }, [loginModalState.open, registerBackHandler]);

  const renderView = () => {
    switch (route) {
      case 'home':
        return <HomeView />;
      case 'segments':
        return <SegmentsView detailMode={false} />;
      case 'segment_detail':
        return <SegmentsView detailMode={true} />;
      case 'reading':
        return <ReadingView modeType="reading" />;
      case 'latest_questions':
        return <ReadingView modeType="latest_questions" />;
      case 'previous_year':
        return <ReadingView modeType="previous_year" />;
      case 'exam':
        return <ExamView liveOnly={false} />;
      case 'live_exams':
        return <ExamView liveOnly={true} />;
      case 'leaderboard':
        return (
          <LeaderboardView
            isLeaderboard={true}
            onOpenLogin={() => setLoginModalState({ open: true, mode: 'user' })}
          />
        );
      case 'results':
        return (
          <LeaderboardView
            isLeaderboard={false}
            onOpenLogin={() => setLoginModalState({ open: true, mode: 'user' })}
          />
        );
      case 'job_circulars':
        return <JobCircularsView />;
      case 'dashboard':
        return <UserDashboardView />;
      case 'admin':
        return <AdminPanelView />;
      default:
        return <HomeView />;
    }
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#062317] text-slate-100 flex flex-col pb-16 lg:pb-0">
      <Header
        onOpenLogin={(mode) => setLoginModalState({ open: true, mode })}
        onOpenInfoModal={(type) => setInfoModal(type)}
      />

      <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 py-6 sm:py-8">
        <Suspense fallback={<div className="min-h-[320px]" />}>
          {route === 'admin' && renderView()}
          <div className={route === 'admin' ? 'hidden' : 'flex flex-col xl:flex-row items-start gap-6'}>
            <div className="flex-1 min-w-0 w-full">
              {route !== 'admin' && renderView()}
              <AdsterraNativeBanner />
            </div>
            <AdsterraSidebarBanner />
          </div>
        </Suspense>
      </main>

      <footer className="border-t border-[#174a35]/80 bg-[#082b1c]/90 mt-8">
        <div className="max-w-[1360px] mx-auto px-4 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div>
            <strong className="text-slate-200">{siteSettings.siteName}</strong> ·{' '}
            {bn(siteSettings.taglineBn, siteSettings.taglineEn)}
          </div>
          <div className="flex items-center gap-4 flex-wrap">
            <button type="button" onClick={() => setInfoModal('about')} className="hover:text-white">
              {bn('সম্পর্কে', 'About')}
            </button>
            <button type="button" onClick={() => setInfoModal('contact')} className="hover:text-white">
              {bn('যোগাযোগ', 'Contact')}
            </button>
            <button type="button" onClick={() => setInfoModal('help')} className="hover:text-white">
              {bn('সহায়তা', 'Help')}
            </button>
            <button
              type="button"
              onClick={() => {
                clearAuthErrorHint();
                if (isAdmin) navigate('admin');
                else setLoginModalState({ open: true, mode: 'admin' });
              }}
              className="text-indigo-300 hover:text-indigo-200 font-semibold"
            >
              {isAdmin ? bn('অ্যাডমিন প্যানেল', 'Admin Panel') : bn('অ্যাডমিন লগইন', 'Admin Login')}
            </button>
          </div>
        </div>
      </footer>

      {loginModalState.open && (
        <Suspense fallback={null}>
          <LoginModal
            open={loginModalState.open}
            mode={loginModalState.mode}
            onClose={() => setLoginModalState((prev) => ({ ...prev, open: false }))}
            onSwitchMode={(nextMode) => {
              clearAuthErrorHint();
              setLoginModalState({ open: true, mode: nextMode });
            }}
          />
        </Suspense>
      )}

      {infoModal && (
        <Suspense fallback={null}>
          <InfoModal
            type={infoModal}
            onClose={() => setInfoModal(null)}
            onOpenLogin={() => setLoginModalState({ open: true, mode: 'user' })}
          />
        </Suspense>
      )}

      <OfflineIndicator />

      {toast && (
        <div
          role="status"
          onClick={clearToast}
          className={`fixed bottom-20 lg:bottom-6 right-4 z-50 max-w-sm px-4 py-3 rounded-xl shadow-2xl border text-xs font-bold cursor-pointer transition-all ${
            toast.type === 'success'
              ? 'bg-emerald-950/95 border-emerald-500/50 text-emerald-100'
              : toast.type === 'error'
                ? 'bg-rose-950/95 border-rose-500/50 text-rose-100'
                : 'bg-[#0b3624]/95 border-emerald-500/50 text-emerald-100'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
