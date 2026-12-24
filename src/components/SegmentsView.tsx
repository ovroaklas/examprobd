import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Clock, FileCheck2, Play } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { extractModelTestSerial, isPreviousYearExam, isPreviousYearQuestion, toBnDigits } from '../data/modelTestBuilder';
import {
  buildAppPath,
  parseAppLocation,
  pushAppUrl,
  type SegmentTabKey,
} from '../utils/appRouter';
import { getExamBorderColor } from '../utils/cardBorders';
import { McqCard } from './McqCard';

export const SegmentsView: React.FC<{ detailMode?: boolean }> = ({ detailMode = false }) => {
  const {
    bn,
    segments,
    questions,
    exams,
    userAttempts,
    activeSegmentId,
    goBack,
    navigate,
    launchReadingForSegment,
    openExamInstructions,
  } = useApp();

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [activeTab, setActiveTab] = useState<SegmentTabKey>(() => {
    if (typeof window === 'undefined') return 'tests';
    const parsed = parseAppLocation(window.location.pathname, window.location.search);
    return parsed.route === 'segment_detail' && parsed.segmentTab ? parsed.segmentTab : 'tests';
  });
  const published = useMemo(
    () => questions.filter((q) => q.publicationStatus !== 'draft' && !isPreviousYearQuestion(q)),
    [questions]
  );
  const nonPreviousExams = useMemo(() => exams.filter((e) => !isPreviousYearExam(e)), [exams]);

  const seg = segments.find((s) => s.id === activeSegmentId) || segments[0];

  const selectTab = (nextTab: SegmentTabKey) => {
    setActiveTab(nextTab);
    if (seg) {
      pushAppUrl(buildAppPath('segment_detail', { segmentId: seg.id, segmentTab: nextTab }), {
        route: 'segment_detail',
        segmentId: seg.id,
        segmentTab: nextTab,
      });
    }
  };

  useEffect(() => {
    if (!detailMode) return;
    const parsed = parseAppLocation(window.location.pathname, window.location.search);
    if (parsed.route === 'segment_detail' && parsed.segmentId === seg?.id) {
      setActiveTab(parsed.segmentTab || 'tests');
    } else {
      setActiveTab('tests');
    }
  }, [seg?.id, detailMode]);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseAppLocation(window.location.pathname, window.location.search);
      if (parsed.route === 'segment_detail') {
        setActiveTab(parsed.segmentTab || 'tests');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const segQs = useMemo(
    () => (seg ? published.filter((q) => q.segmentId === seg.id) : []),
    [published, seg]
  );

  const segExams = useMemo(() => {
    if (!seg) return [];
    return nonPreviousExams
      .filter((e) => e.segmentId === seg.id)
      .slice()
      .sort((a, b) => {
        const diff = extractModelTestSerial(a) - extractModelTestSerial(b);
        if (diff !== 0) return diff;
        return a.id.localeCompare(b.id, undefined, { numeric: true });
      });
  }, [nonPreviousExams, seg]);

  const bestScoreByExamId = useMemo(() => {
    const map = new Map<string, { marksObtained: number; totalMarks: number; passed: boolean }>();
    for (const att of userAttempts) {
      const prev = map.get(att.examId);
      if (!prev || att.marksObtained > prev.marksObtained) {
        map.set(att.examId, {
          marksObtained: att.marksObtained,
          totalMarks: att.totalMarks,
          passed: att.passed,
        });
      }
    }
    return map;
  }, [userAttempts]);

  if (!detailMode) {
    return (
      <div className="my-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <button
            type="button"
            onClick={goBack}
            className="px-3.5 py-2 rounded-xl bg-[#10452f] border border-[#1e5c42]/60 text-sm font-semibold text-slate-100 hover:border-indigo-500"
          >
            ← {bn('পূর্বের পেজে ফিরে যান', 'Back')}
          </button>
        </div>

        <h1 className="text-2xl font-extrabold text-white">{bn('সকল পরীক্ষাভিত্তিক বিভাগ', 'All Exam Segments')}</h1>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {segments.map((s, idx) => {
            const qCnt = published.filter((q) => q.segmentId === s.id).length;
            const eCnt = nonPreviousExams.filter((e) => e.segmentId === s.id).length;
            return (
              <div
                key={s.id}
                className={`bg-[#0b3624] border ${getExamBorderColor(idx)} rounded-2xl p-5 flex flex-col justify-between transition-colors`}
              >
                <div>
                  <div className="text-xs font-semibold text-indigo-300">{s.nameEn}</div>
                  <h2 className="text-lg font-extrabold text-white mt-1 mb-2">{bn(s.nameBn, s.nameEn)}</h2>
                  <p className="text-xs text-slate-300 leading-relaxed">{bn(s.descriptionBn, s.descriptionEn)}</p>
                </div>
                <div className="flex items-center justify-between mt-4 pt-3 border-t border-[#174a35]">
                  <span className="text-xs text-slate-400 tabular-nums">
                    {bn(
                      `${toBnDigits(eCnt)}টি মডেল টেস্ট · ${toBnDigits(qCnt)}টি প্রশ্ন`,
                      `${eCnt} Model Tests · ${qCnt} Qs`
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('segment_detail', s.id)}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors"
                  >
                    {bn('প্রবেশ করুন', 'Open')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (!seg) return null;

  return (
    <div className="my-5 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goBack}
            className="px-3.5 py-2 rounded-xl bg-[#10452f] border border-[#1e5c42]/60 text-sm font-semibold text-slate-100 hover:border-indigo-500"
          >
            ← {bn('ফিরে যান', 'Back')}
          </button>
          <button
            type="button"
            onClick={() => navigate('segments')}
            className="px-3.5 py-2 rounded-xl bg-[#10452f] border border-[#1e5c42]/60 text-sm font-semibold text-slate-100 hover:border-indigo-500"
          >
            {bn('সকল বিভাগ', 'All Segments')}
          </button>
        </div>
      </div>

      <section className="rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-[#0d3e2a] via-[#114c34] to-[#0b3624] border border-[#1e5c42]/50">
        <div className="text-xs font-semibold text-amber-300">{seg.nameEn}</div>
        <h1 className="text-2xl font-extrabold text-white mt-1">{bn(seg.nameBn, seg.nameEn)}</h1>
        <p className="text-sm text-slate-300 mt-1.5 max-w-3xl">{bn(seg.descriptionBn, seg.descriptionEn)}</p>
        <p className="text-xs text-indigo-200/90 mt-2.5 font-semibold tabular-nums">
          {seg.id === 'seg-bcs'
            ? bn(
                `মোট ${toBnDigits(segExams.length)}টি সিরিয়াল মডেল টেস্ট · ${toBnDigits(segQs.length)}টি প্রশ্ন · প্রতিটি ২০০ মার্কের বিসিএস সিলেবাসভিত্তিক পূর্ণাঙ্গ মডেল টেস্ট`,
                `${segExams.length} Serial Model Tests · ${segQs.length} Questions · 200-Mark BCS Syllabus Full Model Tests`
              )
            : bn(
                `মোট ${toBnDigits(segExams.length)}টি সিরিয়াল মডেল টেস্ট · ${toBnDigits(segQs.length)}টি প্রশ্ন · প্রতিটি টেস্টে ন্যূনতম ১০০টি প্রশ্ন`,
                `${segExams.length} Serial Model Tests · ${segQs.length} Questions · Min 100 Questions Each`
              )}
        </p>
        <div className="flex flex-wrap gap-3 mt-4">
          {segExams[0] && (
            <button
              type="button"
              onClick={() => openExamInstructions(segExams[0])}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold inline-flex items-center gap-2 transition-colors"
            >
              <Play className="w-4 h-4 fill-white" />
              <span>{bn('মডেল টেস্ট ০১ শুরু করুন', 'Start Model Test 01')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => launchReadingForSegment(seg.id)}
            className="px-4 py-2 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 text-white text-sm font-bold inline-flex items-center gap-2 transition-colors"
          >
            <BookOpen className="w-4 h-4" />
            <span>{bn('রিডিং মোডে পড়ুন', 'Reading Mode')}</span>
          </button>
        </div>
      </section>

      {/* Primary Switcher: Serial Model Tests shown first on category entry */}
      <div className="flex items-center justify-between flex-wrap gap-3 border-b border-[#174a35] pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => selectTab('tests')}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition-colors tabular-nums ${
              activeTab === 'tests'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-[#10452f] text-slate-300 hover:text-white border border-[#1e5c42]/60'
            }`}
          >
            {bn(`মডেল টেস্ট সিরিজ (${toBnDigits(segExams.length)})`, `Model Tests (${segExams.length})`)}
          </button>
          <button
            type="button"
            onClick={() => selectTab('questions')}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition-colors tabular-nums ${
              activeTab === 'questions'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-[#10452f] text-slate-300 hover:text-white border border-[#1e5c42]/60'
            }`}
          >
            {bn(`প্রশ্নব্যাংক (${toBnDigits(segQs.length)})`, `Question Bank (${segQs.length})`)}
          </button>
        </div>

        {activeTab === 'questions' && (
          <button
            type="button"
            onClick={() => launchReadingForSegment(seg.id)}
            className="text-xs font-bold text-indigo-400 hover:text-indigo-300"
          >
            {bn('সবগুলো রিডিং মোডে পড়ুন', 'Open All in Reading Mode')} →
          </button>
        )}
      </div>

      {activeTab === 'tests' ? (
        <section className="space-y-3">
          <div className="flex items-baseline justify-between flex-wrap gap-2">
            <div>
              <h2 className="text-lg font-extrabold text-white">
                {bn('সিরিয়াল মডেল টেস্ট নাম্বার', 'Serial Model Tests')}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {bn(
                  'যেকোনো মডেল টেস্ট নম্বরে ক্লিক করে সরাসরি নির্ধারিত সময়ের পরীক্ষা দিন।',
                  'Click any model test number below to begin the timed examination.'
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {segExams.map((ex, idx) => {
              const displaySerial = idx + 1;
              const serialStrEn = String(displaySerial).padStart(2, '0');
              const serialStrBn = toBnDigits(serialStrEn);
              const best = bestScoreByExamId.get(ex.id);

              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => openExamInstructions(ex)}
                  className={`group text-left bg-[#0b3624] hover:bg-[#10452f] border ${getExamBorderColor(idx)} rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all active:scale-[0.99]`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-12 h-12 rounded-2xl flex flex-col items-center justify-center shrink-0 border font-extrabold tabular-nums transition-colors ${
                          best
                            ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-300'
                            : 'bg-indigo-500/15 border-indigo-500/40 text-indigo-200 group-hover:bg-indigo-600 group-hover:text-white'
                        }`}
                      >
                        <span className="text-[10px] uppercase tracking-wider opacity-80">
                          {bn('টেস্ট', 'Test')}
                        </span>
                        <span className="text-lg leading-none">{bn(serialStrBn, serialStrEn)}</span>
                      </div>

                      <div className="min-w-0">
                        <h3 className="text-base font-extrabold text-white group-hover:text-indigo-200 transition-colors leading-snug">
                          {bn(`মডেল টেস্ট — ${serialStrBn}`, `Model Test — ${serialStrEn}`)}
                        </h3>
                        <p className="text-xs text-slate-400 truncate mt-0.5">
                          {ex.totalMarks === 200 && seg.id === 'seg-bcs'
                            ? bn('বিসিএস সিলেবাস · ২০০ মার্ক', 'BCS Syllabus · 200 Marks')
                            : ex.marksDistribution && ex.marksDistribution.includes('=')
                              ? bn('ক্যাটাগরি সিলেবাস · ১০০ মার্ক', 'Category Syllabus · 100 Marks')
                              : bn(seg.nameBn, seg.nameEn)}
                        </p>
                      </div>
                    </div>

                    {best ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300 shrink-0 tabular-nums">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {best.marksObtained}/{best.totalMarks}
                      </span>
                    ) : ex.status === 'live' ? (
                      <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-wide shrink-0">
                        Live
                      </span>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs text-slate-300 bg-[#062317]/85 border border-[#174a35]/80 rounded-xl px-3 py-2 tabular-nums">
                    <div className="flex items-center gap-1.5">
                      <FileCheck2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                      <span>{bn(`${toBnDigits(ex.totalQuestions)} প্রশ্ন`, `${ex.totalQuestions} Qs`)}</span>
                    </div>
                    <div className="flex items-center gap-1.5 justify-center">
                      <Clock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>{bn(`${toBnDigits(ex.durationMinutes)} মি.`, `${ex.durationMinutes}m`)}</span>
                    </div>
                    <div className="text-right text-rose-300 font-semibold">
                      -{bn(toBnDigits(ex.negativeMarkPerWrong), String(ex.negativeMarkPerWrong))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1 text-xs">
                    <span className="text-slate-400 tabular-nums">
                      {bn(`পাস মার্ক: ${toBnDigits(ex.passingMarks)}`, `Pass: ${ex.passingMarks}`)}
                    </span>
                    <span className="font-bold text-indigo-300 group-hover:text-white inline-flex items-center gap-1 transition-colors">
                      {bn('পরীক্ষা দিন', 'Take Exam')}
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      ) : (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-white tabular-nums">
              {bn('প্রকাশিত প্রশ্নব্যাংক', 'Published Questions')} ({segQs.length})
            </h2>
          </div>

          <div className="space-y-3">
            {segQs.slice(0, 15).map((q, i) => (
              <McqCard
                key={q.id}
                question={q}
                index={i}
                expanded={Boolean(expandedIds[q.id])}
                onToggleExpand={() => setExpandedIds((prev) => ({ ...prev, [q.id]: !prev[q.id] }))}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
