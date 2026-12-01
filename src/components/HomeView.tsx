import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronRight,
  Download,
  FolderArchive,
  Play,
  Search,
  Smartphone,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { sortExamsBySerial } from '../data/modelTestBuilder';
import { useApkDownload } from '../hooks/useApkDownload';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { AdminApkManager } from './AdminApkManager';

export const HomeView: React.FC = () => {
  const {
    bn,
    isAdmin,
    segments,
    questions,
    exams,
    leaderboard,
    navigate,
    launchReadingForSegment,
    openExamInstructions,
    showToast,
  } = useApp();

  const { hasApk, isServerApk, downloadUrl, sizeLabel, versionLabel } = useApkDownload();
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [apkUploadModalOpen, setApkUploadModalOpen] = useState(false);

  const [homeSearch, setHomeSearch] = useState('');
  const [feedTab, setFeedTab] = useState<'latest' | 'previous'>('latest');

  const published = useMemo(() => questions.filter((q) => q.publicationStatus !== 'draft'), [questions]);
  const enabledSegs = useMemo(() => segments.filter((s) => s.enabled !== false), [segments]);
  const liveExams = useMemo(
    () => sortExamsBySerial(exams.filter((e) => e.status === 'live' || e.featured), segments),
    [exams, segments]
  );

  const qLower = homeSearch.trim().toLowerCase();
  const visibleSegs = useMemo(
    () => (qLower ? enabledSegs.filter((s) => `${s.nameBn} ${s.nameEn}`.toLowerCase().includes(qLower)) : enabledSegs),
    [enabledSegs, qLower]
  );

  const feedList = useMemo(() => {
    const base = feedTab === 'previous' ? published.filter((q) => q.isPreviousYear) : published;
    const filtered = qLower
      ? base.filter((q) => `${q.question} ${q.sourceName || ''}`.toLowerCase().includes(qLower))
      : base;
    return filtered.slice(0, 5);
  }, [feedTab, published, qLower]);

  const topRanks = useMemo(
    () =>
      leaderboard
        .slice()
        .sort((a, b) => b.marksObtained - a.marksObtained || b.accuracyPercent - a.accuracyPercent)
        .slice(0, 5),
    [leaderboard]
  );

  return (
    <div className="space-y-6 my-4">
      {/* Hero Workspace */}
      <section className="rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-[#0d3e2a] via-[#114c34] to-[#0b3624] border border-[#1e5c42]/50 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-3xl font-extrabold text-white tracking-tight text-balance">
              {bn('আজকের প্রস্তুতি ড্যাশবোর্ড', 'Exam Preparation Workspace')}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 tabular-nums">
              {enabledSegs.length} {bn('টি বিভাগ', 'Segments')} · {published.length} {bn('টি প্রশ্ন', 'Questions')} ·{' '}
              {liveExams.length} {bn('টি সক্রিয় পরীক্ষা', 'Active Tests')}
            </p>
          </div>

          <div className="relative w-full sm:max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={homeSearch}
              onChange={(e) => setHomeSearch(e.target.value)}
              placeholder={bn('প্রশ্ন বা পরীক্ষার বিভাগ খুঁজুন...', 'Search questions or segments...')}
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-[#062317]/90 border border-[#1e5c42]/70 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {/* 4 Quick Shortcut Tiles */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <button
            type="button"
            onClick={() => navigate('live_exams')}
            className="p-3.5 rounded-2xl bg-indigo-500/20 hover:bg-indigo-500/25 border border-indigo-400/35 text-left flex items-center gap-3 transition-transform active:scale-[0.98]"
          >
            <div className="w-10 h-10 rounded-xl bg-indigo-500 text-white flex items-center justify-center shrink-0">
              <Play className="w-5 h-5 fill-white" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate">{bn('লাইভ এক্সাম', 'Live Exams')}</div>
              <div className="text-xs text-slate-300 tabular-nums">
                {liveExams.length} {bn('টি চলমান', 'Active')}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('reading')}
            className="p-3.5 rounded-2xl bg-emerald-500/20 hover:bg-emerald-500/25 border border-emerald-400/35 text-left flex items-center gap-3 transition-transform active:scale-[0.98]"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate">{bn('রিডিং মোড', 'Reading Mode')}</div>
              <div className="text-xs text-slate-300 tabular-nums">
                {published.length} {bn('টি প্রশ্ন', 'Questions')}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('previous_year')}
            className="p-3.5 rounded-2xl bg-amber-500/20 hover:bg-amber-500/25 border border-amber-400/35 text-left flex items-center gap-3 transition-transform active:scale-[0.98]"
          >
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
              <FolderArchive className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate">{bn('বিগত প্রশ্ন', 'Past Papers')}</div>
              <div className="text-xs text-slate-300">{bn('সমাধানসহ', 'With Solutions')}</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('leaderboard')}
            className="p-3.5 rounded-2xl bg-purple-500/20 hover:bg-purple-500/25 border border-purple-400/35 text-left flex items-center gap-3 transition-transform active:scale-[0.98]"
          >
            <div className="w-10 h-10 rounded-xl bg-purple-500 text-white flex items-center justify-center shrink-0">
              <Trophy className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate">{bn('লিডারবোর্ড', 'Leaderboard')}</div>
              <div className="text-xs text-slate-300">{bn('ফলাফল ও র‍্যাংক', 'Rankings')}</div>
            </div>
          </button>
        </div>

        {/* Direct Android APK Download (+ Admin Quick Upload) Bar */}
        {(hasApk || !isInstalled || isAdmin) && (
          <div className="mt-4 rounded-2xl bg-[#062317]/85 border border-emerald-500/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-extrabold text-white flex items-center gap-2 flex-wrap">
                  <span>{bn('JOB EXAM PRO — Android App', 'JOB EXAM PRO — Android App')}</span>
                  {versionLabel && (
                    <span className="px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-200 font-mono text-[10px]">
                      {versionLabel}
                    </span>
                  )}
                  {sizeLabel && (
                    <span className="px-2 py-0.5 rounded-md bg-[#0f452e] text-emerald-200 font-mono text-[10px]">
                      {sizeLabel}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-300 truncate">
                  {hasApk
                    ? bn(
                        'বাটনে চাপলেই সরাসরি অফিশিয়াল .APK ফাইল ডাউনলোড শুরু হবে।',
                        'Tap Download to immediately download the official .APK installer.'
                      )
                    : bn(
                        'ফোনে দ্রুত ব্যবহার ও অফলাইন প্রস্তুতির জন্য অ্যাপ ইনস্টল করুন।',
                        'Install the mobile app for fast full-screen & offline practice.'
                      )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              {hasApk ? (
                <a
                  href={downloadUrl}
                  {...(isServerApk
                    ? { download: 'JOB-EXAM-PRO.apk' }
                    : { target: '_blank', rel: 'noopener noreferrer' })}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-2 shadow-md transition-colors"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>
                    {bn('APK ডাউনলোড করুন', 'Download APK')}
                    {sizeLabel ? ` (${sizeLabel})` : ''}
                  </span>
                </a>
              ) : (
                !isInstalled && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (isInstallable) {
                        await install();
                      } else {
                        showToast(
                          bn(
                            'Android Chrome মেনু (⋮) থেকে "Install app" চাপুন অথবা অ্যাডমিন প্যানেল থেকে APK আপলোড করুন।',
                            'Tap "Install app" in Chrome menu (⋮), or upload an APK from Admin.'
                          ),
                          'info'
                        );
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-2 shadow-md transition-colors"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>{bn('অ্যাপ ডাউনলোড করুন', 'Download App')}</span>
                  </button>
                )
              )}

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setApkUploadModalOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-[#0b3624] hover:bg-[#10452f] border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{hasApk ? bn('APK পরিবর্তন', 'Update APK') : bn('APK আপলোড করুন', 'Upload APK')}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {apkUploadModalOpen && isAdmin && (
        <div
          className="fixed inset-0 z-50 bg-[#04150e]/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setApkUploadModalOpen(false);
          }}
        >
          <div className="w-full max-w-3xl bg-[#082b1c] border border-[#1e5c42] rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4 my-auto max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                <Upload className="w-4 h-4 text-emerald-400" />
                <span>{bn('APK আপলোড ও ডাউনলোড ম্যানেজার', 'APK Upload & Download Manager')}</span>
              </h2>
              <button
                type="button"
                onClick={() => setApkUploadModalOpen(false)}
                aria-label="Close"
                className="w-8 h-8 rounded-lg bg-[#062317] border border-[#1e5c42]/60 text-slate-300 hover:text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <AdminApkManager />
          </div>
        </div>
      )}

      {/* Active Live Exams */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-extrabold text-white">{bn('চলমান লাইভ পরীক্ষা', 'Active Live Exams')}</h2>
          <button
            type="button"
            onClick={() => navigate('exam')}
            className="text-xs font-bold text-indigo-400 hover:text-indigo-300"
          >
            {bn('সব দেখুন', 'View All')} →
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {liveExams.slice(0, 3).map((ex) => {
            const seg = segments.find((s) => s.id === ex.segmentId);
            return (
              <div
                key={ex.id}
                className="bg-[#0b3624] border border-[#174a35]/80 hover:border-indigo-500/45 rounded-2xl p-4 flex flex-col justify-between gap-4 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">{seg ? bn(seg.nameBn, seg.nameEn) : ''}</span>
                    <span className="text-emerald-400 font-bold uppercase">{ex.status}</span>
                  </div>
                  <h3 className="text-base font-bold text-white mt-1.5 leading-snug">{bn(ex.titleBn, ex.titleEn)}</h3>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-[#174a35]">
                  <span className="text-xs text-slate-400 tabular-nums">
                    {ex.durationMinutes} {bn('মিনিট', 'min')} · {ex.totalQuestions} Qs
                  </span>
                  <button
                    type="button"
                    onClick={() => openExamInstructions(ex)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
                  >
                    {bn('শুরু করুন', 'Start')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Exam-Based Segments */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-extrabold text-white">{bn('পরীক্ষাভিত্তিক বিভাগসমূহ', 'Exam-Based Segments')}</h2>
          <button
            type="button"
            onClick={() => navigate('segments')}
            className="text-xs font-bold text-indigo-400 hover:text-indigo-300"
          >
            {bn('সব দেখুন', 'View All')} →
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {visibleSegs.map((s) => {
            const cnt = published.filter((q) => q.segmentId === s.id).length;
            const eCnt = exams.filter((e) => e.segmentId === s.id).length;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => navigate('segment_detail', s.id)}
                className="bg-[#0b3624] border border-[#174a35]/80 hover:border-indigo-500/45 rounded-2xl p-3.5 text-left flex items-center justify-between gap-2 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">{bn(s.nameBn, s.nameEn)}</div>
                  <div className="text-xs text-slate-400 tabular-nums mt-0.5">
                    {cnt} {bn('টি প্রশ্ন', 'Qs')} · {eCnt} {bn('মডেল টেস্ট', 'Tests')}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-indigo-400 shrink-0" />
              </button>
            );
          })}
        </div>
      </section>

      {/* Latest Questions & Top Leaderboard Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFeedTab('latest')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  feedTab === 'latest'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-[#10452f] text-slate-300 hover:text-white'
                }`}
              >
                {bn('সাম্প্রতিক প্রশ্ন', 'Latest')}
              </button>
              <button
                type="button"
                onClick={() => setFeedTab('previous')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  feedTab === 'previous'
                    ? 'bg-amber-500/20 border border-amber-500/45 text-amber-200'
                    : 'bg-[#10452f] text-slate-300 hover:text-white'
                }`}
              >
                {bn('বিগত প্রশ্ন', 'Past Papers')}
              </button>
            </div>
            <button
              type="button"
              onClick={() => navigate('reading')}
              className="text-xs font-bold text-indigo-400 hover:text-indigo-300"
            >
              {bn('রিডিং মোড', 'Reading Mode')} →
            </button>
          </div>

          <div className="divide-y divide-[#174a35]">
            {feedList.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => launchReadingForSegment(q.segmentId)}
                className="w-full text-left py-3 px-1 hover:bg-[#15573c]/30 rounded-lg transition-colors"
              >
                <div className="text-xs text-indigo-300">{q.sourceName || ''}</div>
                <div className="text-sm font-semibold text-slate-100 mt-0.5">{q.question}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-extrabold text-white">{bn('শীর্ষ লিডারবোর্ড', 'Top Leaderboard')}</h3>
              <button
                type="button"
                onClick={() => navigate('leaderboard')}
                className="text-xs font-bold text-indigo-400 hover:text-indigo-300"
              >
                {bn('সব দেখুন', 'View All')} →
              </button>
            </div>

            {topRanks.length === 0 ? (
              <p className="text-xs text-slate-400 py-4">
                {bn('এখনো কোনো ফলাফল নেই। প্রথম পরীক্ষা দিন!', 'No attempts recorded yet.')}
              </p>
            ) : (
              <div className="divide-y divide-[#174a35]">
                {topRanks.map((r, i) => (
                  <div key={r.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">
                        #{i + 1} {r.studentName}
                      </div>
                      <div className="text-xs text-slate-400 truncate">{r.examTitle}</div>
                    </div>
                    <div className="text-sm font-bold text-emerald-400 tabular-nums shrink-0">
                      {r.marksObtained}/{r.totalMarks}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => navigate('exam')}
            className="w-full mt-4 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold transition-colors"
          >
            {bn('মডেল টেস্ট দিয়ে র‍্যাংকিংয়ে আসুন', 'Take a Test to Rank')}
          </button>
        </div>
      </section>
    </div>
  );
};
