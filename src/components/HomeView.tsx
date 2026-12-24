import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Briefcase, ChevronRight, FolderArchive, Play, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isPreviousYearExam, isPreviousYearQuestion, sortExamsBySerial } from '../data/modelTestBuilder';
import { SEED_HOME_SUMMARY } from '../data/seedLite';
import { getExamBorderColor } from '../utils/cardBorders';

export const HomeView: React.FC = () => {
  const {
    bn,
    segments,
    questions,
    exams,
    leaderboard,
    jobCirculars,
    seedStatus,
    ensureSeedScope,
    navigate,
    launchReadingForSegment,
    openExamInstructions,
  } = useApp();

  const [homeSearch, setHomeSearch] = useState('');

  useEffect(() => {
    if (homeSearch.trim()) {
      void ensureSeedScope('regular');
    }
  }, [homeSearch, ensureSeedScope]);

  const allPublished = useMemo(
    () => questions.filter((q) => q.publicationStatus !== 'draft'),
    [questions]
  );
  const published = useMemo(
    () => allPublished.filter((q) => !isPreviousYearQuestion(q)),
    [allPublished]
  );
  const regularTotalCount = seedStatus.regularLoaded
    ? published.length
    : Math.max(published.length, SEED_HOME_SUMMARY.nonPreviousTotal);
  const previousPublishedCount = seedStatus.previousLoaded
    ? allPublished.length - published.length
    : Math.max(allPublished.length - published.length, SEED_HOME_SUMMARY.previousYearTotal);
  const totalQuestionCount = regularTotalCount + previousPublishedCount;
  const enabledSegs = useMemo(() => segments.filter((s) => s.enabled !== false), [segments]);
  const nonPreviousExams = useMemo(() => exams.filter((e) => !isPreviousYearExam(e)), [exams]);
  const liveExams = useMemo(
    () => sortExamsBySerial(nonPreviousExams.filter((e) => e.status === 'live'), segments),
    [nonPreviousExams, segments]
  );

  const publishedCountBySeg = useMemo(() => {
    const map = new Map<string, number>();
    for (const q of published) {
      map.set(q.segmentId, (map.get(q.segmentId) || 0) + 1);
    }
    return map;
  }, [published]);

  const examCountBySeg = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of nonPreviousExams) {
      map.set(e.segmentId, (map.get(e.segmentId) || 0) + 1);
    }
    return map;
  }, [nonPreviousExams]);

  const qLower = homeSearch.trim().toLowerCase();
  const visibleSegs = useMemo(
    () => (qLower ? enabledSegs.filter((s) => `${s.nameBn} ${s.nameEn}`.toLowerCase().includes(qLower)) : enabledSegs),
    [enabledSegs, qLower]
  );

  const feedList = useMemo(() => {
    if (!qLower) return published.slice(0, 5);
    const out = [];
    for (const q of published) {
      if (`${q.question} ${q.sourceName || ''}`.toLowerCase().includes(qLower)) {
        out.push(q);
        if (out.length >= 5) break;
      }
    }
    return out;
  }, [published, qLower]);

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
              {enabledSegs.length} {bn('টি বিভাগ', 'Segments')} · {totalQuestionCount} {bn('টি প্রশ্ন', 'Questions')} ·{' '}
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
                {regularTotalCount} {bn('টি প্রশ্ন', 'Questions')}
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
              <div className="text-xs text-slate-300 tabular-nums">
                {previousPublishedCount} {bn('টি প্রশ্ন', 'Questions')}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('job_circulars')}
            className="p-3.5 rounded-2xl bg-purple-500/20 hover:bg-purple-500/25 border border-purple-400/35 text-left flex items-center gap-3 transition-transform active:scale-[0.98]"
          >
            <div className="w-10 h-10 rounded-xl bg-purple-500 text-white flex items-center justify-center shrink-0">
              <Briefcase className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate">{bn('জব সার্কুলার', 'Job Circulars')}</div>
              <div className="text-xs text-slate-300 truncate tabular-nums">
                {jobCirculars.length > 0
                  ? bn(`${jobCirculars.length} টি চলমান বিজ্ঞপ্তি`, `${jobCirculars.length} Active Notices`)
                  : bn('সরকারি ও ব্যাংক নিয়োগ', 'Govt & Bank Jobs')}
              </div>
            </div>
          </button>
        </div>
      </section>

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
          {liveExams.slice(0, 3).map((ex, idx) => {
            const seg = segments.find((s) => s.id === ex.segmentId);
            const borderColor = getExamBorderColor(idx);
            return (
              <div
                key={ex.id}
                className={`bg-[#0b3624] border ${borderColor} rounded-2xl p-4 flex flex-col justify-between gap-4 transition-colors`}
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
          {visibleSegs.map((s, idx) => {
            const rawCnt = publishedCountBySeg.get(s.id) ?? 0;
            const cnt = seedStatus.regularLoaded
              ? rawCnt
              : Math.max(rawCnt, SEED_HOME_SUMMARY.nonPreviousCountBySegment[s.id] ?? 0);
            const rawECnt = examCountBySeg.get(s.id) ?? 0;
            const eCnt = seedStatus.regularLoaded
              ? rawECnt
              : Math.max(rawECnt, SEED_HOME_SUMMARY.nonPreviousExamCountBySegment[s.id] ?? 0);
            const borderColor = getExamBorderColor(idx);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => navigate('segment_detail', s.id)}
                className={`bg-[#0b3624] border ${borderColor} rounded-2xl p-3.5 text-left flex items-center justify-between gap-2 transition-colors`}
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
            <h3 className="text-base font-extrabold text-white">{bn('সাম্প্রতিক প্রশ্ন', 'Latest Questions')}</h3>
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
            <div className="flex items-center justify-between mb-3 gap-2">
              <div>
                <h3 className="text-base font-extrabold text-white">{bn('শীর্ষ লিডারবোর্ড', 'Top Leaderboard')}</h3>
                <p className="text-[11px] text-slate-400">
                  {bn('শুধুমাত্র লাইভ এক্সাম র‍্যাংকিং', 'Live Exams Ranking Only')}
                </p>
              </div>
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
                {bn('এখনো কোনো লাইভ এক্সামের ফলাফল নেই। প্রথম লাইভ পরীক্ষা দিন!', 'No Live Exam attempts recorded yet.')}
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
            onClick={() => navigate('live_exams')}
            className="w-full mt-4 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold transition-colors"
          >
            {bn('লাইভ এক্সাম দিয়ে র‍্যাংকিংয়ে আসুন', 'Take a Live Exam to Rank')}
          </button>
        </div>
      </section>
    </div>
  );
};
