import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Globe,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  MoreVertical,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AppRoute } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  onOpenLogin: (mode: 'user' | 'admin') => void;
  onOpenInfoModal: (type: 'about' | 'contact' | 'help' | 'account') => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenLogin, onOpenInfoModal }) => {
  const {
    bn,
    lang,
    toggleLanguage,
    route,
    canGoBack,
    goBack,
    navigate,
    user,
    isAdmin,
    profile,
    userAttempts,
    siteSettings,
    signOutUser,
  } = useApp();

  const [profileOpen, setProfileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
        setMenuOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  const primaryNav: Array<{ id: AppRoute; label: string }> = [
    { id: 'home', label: bn('হোম', 'Home') },
    { id: 'segments', label: bn('সকল পরীক্ষা', 'All Exams') },
    { id: 'live_exams', label: bn('লাইভ এক্সাম', 'Live Exams') },
    { id: 'reading', label: bn('রিডিং মোড', 'Reading Mode') },
    { id: 'exam', label: bn('এক্সাম মোড', 'Exam Mode') },
  ];

  const secondaryNav: Array<{ id: AppRoute; label: string }> = [
    { id: 'home', label: bn('হোম', 'Home') },
    { id: 'segments', label: bn('সকল পরীক্ষা', 'All Exams') },
    { id: 'live_exams', label: bn('লাইভ এক্সাম', 'Live Exams') },
    { id: 'latest_questions', label: bn('সাম্প্রতিক প্রশ্ন', 'Latest Questions') },
    { id: 'previous_year', label: bn('বিগত বছরের প্রশ্ন', 'Previous Year') },
    { id: 'reading', label: bn('রিডিং মোড', 'Reading Mode') },
    { id: 'exam', label: bn('এক্সাম মোড', 'Exam Mode') },
    { id: 'results', label: bn('ফলাফল', 'Results') },
    { id: 'leaderboard', label: bn('লিডারবোর্ড', 'Leaderboard') },
    { id: 'dashboard', label: bn('আমার অ্যাকাউন্ট', 'My Account') },
  ];

  const handleNav = (id: AppRoute) => {
    setProfileOpen(false);
    setMenuOpen(false);
    setMobileDrawerOpen(false);
    navigate(id);
  };

  return (
    <>
      <header
        ref={headerRef}
        className="sticky top-0 z-40 bg-[#062317]/95 backdrop-blur-md border-b border-[#174a35]/80"
      >
        <div className="max-w-[1360px] mx-auto px-4 h-[62px] flex items-center justify-between gap-4">
          {/* Zone 1: Brand (+ Back Button when away from Home) */}
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            {canGoBack && (
              <button
                type="button"
                aria-label={bn('ফিরে যান', 'Go Back')}
                onClick={goBack}
                className="w-8 h-8 rounded-full bg-[#082b1c] border border-[#1e5c42]/70 text-slate-200 hover:border-indigo-500 hover:text-white flex items-center justify-center transition-colors shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => handleNav('home')}
              className="text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 hover:text-indigo-200 transition-colors"
            >
              {siteSettings.siteName}
            </button>
          </div>

          {/* Zone 2: 5 Concise Single-Line Nav Links */}
          <nav aria-label="Main Navigation" className="hidden lg:flex items-center gap-6">
            {primaryNav.map((item) => {
              const active = route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`py-2 text-sm font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                    active
                      ? 'text-white border-indigo-500'
                      : 'text-slate-300 border-transparent hover:text-white hover:border-[#267052]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Install App + User Auth / Profile + Menu */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setProfileOpen((v) => !v);
                }}
                className="h-9 px-3 rounded-full bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/40 text-indigo-100 text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
              >
                {user?.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={profile.name}
                    referrerPolicy="no-referrer"
                    className="w-5 h-5 rounded-full object-cover"
                  />
                ) : (
                  <UserIcon className="w-4 h-4 text-indigo-300" />
                )}
                <span className="hidden sm:inline max-w-[120px] truncate">
                  {user ? profile.name : bn('লগইন / অ্যাকাউন্ট', 'Login / Account')}
                </span>
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-11 w-72 bg-[#0b3624] border border-[#1e5c42]/80 rounded-2xl p-3.5 shadow-2xl z-50 space-y-3">
                  <div>
                    <div className="text-[11px] font-bold text-emerald-400">
                      {user
                        ? isAdmin
                          ? bn('অ্যাডমিন ও শিক্ষার্থী অ্যাকাউন্ট (Verified)', 'Verified Admin & Student')
                          : bn('Google ভেরিফাইড শিক্ষার্থী অ্যাকাউন্ট', 'Verified Google Student')
                        : bn('অতিথি শিক্ষার্থী মোড', 'Guest Student Mode')}
                    </div>
                    <div className="text-sm font-bold text-white mt-0.5 truncate">{profile.name}</div>
                    {user?.email && <div className="text-xs text-slate-400 truncate">{user.email}</div>}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-center">
                    <div className="bg-[#062317] rounded-lg p-2">
                      <div className="text-[11px] text-slate-400">{bn('পঠিত', 'Read')}</div>
                      <div className="text-sm font-bold tabular-nums">{profile.studiedIds.length}</div>
                    </div>
                    <div className="bg-[#062317] rounded-lg p-2">
                      <div className="text-[11px] text-slate-400">{bn('সংরক্ষিত', 'Saved')}</div>
                      <div className="text-sm font-bold text-amber-300 tabular-nums">{profile.bookmarkedIds.length}</div>
                    </div>
                    <div className="bg-[#062317] rounded-lg p-2">
                      <div className="text-[11px] text-slate-400">{bn('পরীক্ষা', 'Exams')}</div>
                      <div className="text-sm font-bold text-emerald-400 tabular-nums">{userAttempts.length}</div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    {!user && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          onOpenLogin('user');
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>{bn('Google দিয়ে লগইন করুন', 'Sign in with Google')}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleNav('dashboard')}
                      className="w-full py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                    >
                      <LayoutDashboard className="w-3.5 h-3.5" />
                      <span>{bn('ইউজার প্রোফাইল ও অ্যাক্টিভিটি', 'Profile & Activity Dashboard')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onOpenInfoModal('account');
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-[#10452f] hover:bg-[#15573c] border border-[#1e5c42]/60 text-slate-200 text-xs font-semibold transition-colors"
                    >
                      {bn('নাম ও লক্ষ্য সম্পাদনা', 'Edit Profile Settings')}
                    </button>

                    {user && (
                      <button
                        type="button"
                        onClick={async () => {
                          setProfileOpen(false);
                          await signOutUser();
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>{bn('সাইন-আউট', 'Sign Out')}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Mobile Drawer Trigger */}
            <button
              type="button"
              aria-label="Toggle Menu"
              onClick={() => setMobileDrawerOpen((v) => !v)}
              className="lg:hidden w-9 h-9 rounded-xl bg-[#082b1c] border border-[#1e5c42]/60 text-slate-200 flex items-center justify-center"
            >
              {mobileDrawerOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>

            {/* Three-dot utility menu */}
            <div className="relative">
              <button
                type="button"
                aria-label="More Options"
                onClick={() => {
                  setProfileOpen(false);
                  setMenuOpen((v) => !v);
                }}
                className="w-9 h-9 rounded-xl bg-[#082b1c] border border-[#1e5c42]/60 text-slate-200 hover:border-indigo-500 hover:text-white flex items-center justify-center transition-colors"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-11 w-64 bg-[#0b3624] border border-[#1e5c42]/80 rounded-2xl p-2 shadow-2xl z-50 space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenInfoModal('about');
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-200 hover:bg-[#15573c]/70"
                  >
                    {bn('ওয়েবসাইট সম্পর্কে', 'About Platform')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenInfoModal('contact');
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-200 hover:bg-[#15573c]/70"
                  >
                    {bn('যোগাযোগ', 'Contact')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenInfoModal('help');
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-200 hover:bg-[#15573c]/70"
                  >
                    {bn('সহায়তা কেন্দ্র', 'Help Center')}
                  </button>
                  <hr className="border-[#174a35] my-1" />
                  <button
                    type="button"
                    onClick={() => {
                      toggleLanguage();
                      setMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-200 hover:bg-[#15573c]/70 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2">
                      <Globe className="w-3.5 h-3.5 text-indigo-400" />
                      {lang === 'bn' ? 'Language: English' : 'ভাষা: বাংলা'}
                    </span>
                    <span className="text-[11px] text-slate-400">{lang.toUpperCase()}</span>
                  </button>
                  <hr className="border-[#174a35] my-1" />
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      if (isAdmin) {
                        handleNav('admin');
                      } else {
                        handleNav('admin');
                      }
                    }}
                    className="w-full px-3 py-2.5 rounded-xl text-left text-xs font-bold bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-indigo-300" />
                      {bn('সুপার ইউজার', 'Super User')}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Secondary Quick Links Strip (Desktop) */}
        <div className="hidden lg:block bg-[#082b1c]/95 border-t border-[#174a35]/50">
          <div className="max-w-[1360px] mx-auto px-4 py-1.5 flex items-center gap-5 overflow-x-auto">
            {secondaryNav.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`text-xs whitespace-nowrap shrink-0 transition-colors ${
                  route === item.id ? 'text-amber-300 font-bold' : 'text-slate-400 hover:text-white font-medium'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileDrawerOpen && (
          <div className="lg:hidden px-4 py-3 border-t border-[#174a35] bg-[#082b1c] grid grid-cols-2 gap-2">
            {secondaryNav.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`px-3 py-2.5 rounded-xl text-left text-xs font-semibold ${
                  route === item.id ? 'bg-indigo-600 text-white' : 'bg-[#0b3624]/90 text-slate-300'
                }`}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className={`col-span-2 px-3 py-2.5 rounded-xl text-left text-xs font-bold flex items-center justify-between ${
                route === 'admin' ? 'bg-indigo-600 text-white' : 'bg-indigo-500/20 text-indigo-200'
              }`}
            >
              <span>{bn('সুপার ইউজার', 'Super User')}</span>
              <ShieldCheck className="w-4 h-4" />
            </button>
          </div>
        )}
      </header>

      {/* Mobile Bottom 5-Tab Bar */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#062317]/95 backdrop-blur-md border-t border-[#174a35] px-2 py-2 grid grid-cols-5 gap-1.5"
      >
        {[
          { id: 'home' as AppRoute, label: bn('হোম', 'Home') },
          { id: 'segments' as AppRoute, label: bn('বিভাগ', 'Segments') },
          { id: 'reading' as AppRoute, label: bn('রিডিং', 'Reading') },
          { id: 'exam' as AppRoute, label: bn('এক্সাম', 'Exam') },
          { id: 'dashboard' as AppRoute, label: bn('প্রোফাইল', 'Profile') },
        ].map((tab) => {
          const active = route === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleNav(tab.id)}
              className={`flex items-center justify-center rounded-xl px-1 text-[11px] font-bold whitespace-nowrap transition-all active:scale-95 ${
                active
                  ? 'bg-yellow-300 text-slate-950 border-2 border-white shadow-md shadow-yellow-950/60'
                  : 'bg-yellow-400/90 hover:bg-yellow-300 text-slate-950 border border-yellow-200/70 shadow-sm shadow-yellow-950/40'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>
    </>
  );
};
