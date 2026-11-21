import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { McqCard } from './McqCard';

export const SegmentsView: React.FC<{ detailMode?: boolean }> = ({ detailMode = false }) => {
  const {
    bn,
    segments,
    questions,
    exams,
    activeSegmentId,
    goBack,
    navigate,
    launchReadingForSegment,
    openExamInstructions,
  } = useApp();

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const published = questions.filter((q) => q.publicationStatus !== 'draft');

  if (!detailMode) {
    return (
      <div className="my-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <button
            type="button"
            onClick={goBack}
            className="px-3.5 py-2 rounded-xl bg-[#132240] border border-slate-700/60 text-sm font-semibold text-slate-100 hover:border-indigo-500"
          >
            ← {bn('পূর্বের পেজে ফিরে যান', 'Back')}
          </button>
          <button
            type="button"
            onClick={() => navigate('admin')}
            className="px-3.5 py-2 rounded-xl bg-[#132240] border border-slate-700/60 text-sm font-semibold text-slate-100 hover:border-indigo-500"
          >
            {bn('অ্যাডমিন কন্ট্রোল প্যানেল', 'Admin Panel')}
          </button>
        </div>

        <h1 className="text-2xl font-extrabold text-white">{bn('সকল পরীক্ষাভিত্তিক বিভাগ', 'All Exam Segments')}</h1>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {segments.map((s) => {
            const qCnt = published.filter((q) => q.segmentId === s.id).length;
            const eCnt = exams.filter((e) => e.segmentId === s.id).length;
            return (
              <div
                key={s.id}
                className="bg-[#0f1b33] border border-slate-800/80 hover:border-indigo-500/45 rounded-2xl p-5 flex flex-col justify-between transition-colors"
              >
                <div>
                  <div className="text-xs font-semibold text-indigo-300">{s.nameEn}</div>
                  <h2 className="text-lg font-extrabold text-white mt-1 mb-2">{bn(s.nameBn, s.nameEn)}</h2>
                  <p className="text-xs text-slate-300 leading-relaxed">{bn(s.descriptionBn, s.descriptionEn)}</p>
                </div>
                <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-800">
                  <span className="text-xs text-slate-400 tabular-nums">
                    {qCnt} Qs · {eCnt} Exams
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

  const seg = segments.find((s) => s.id === activeSegmentId) || segments[0];
  if (!seg) return null;
  const segQs = published.filter((q) => q.segmentId === seg.id);
  const segExams = exams.filter((e) => e.segmentId === seg.id);

  return (
    <div className="my-5 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goBack}
            className="px-3.5 py-2 rounded-xl bg-[#132240] border border-slate-700/60 text-sm font-semibold text-slate-100 hover:border-indigo-500"
          >
            ← {bn('ফিরে যান', 'Back')}
          </button>
          <button
            type="button"
            onClick={() => navigate('segments')}
            className="px-3.5 py-2 rounded-xl bg-[#132240] border border-slate-700/60 text-sm font-semibold text-slate-100 hover:border-indigo-500"
          >
            {bn('সকল বিভাগ', 'All Segments')}
          </button>
        </div>
      </div>

      <section className="rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-[#101e3c] via-[#16264d] to-[#0f1b33] border border-slate-700/40">
        <div className="text-xs font-semibold text-amber-300">{seg.nameEn}</div>
        <h1 className="text-2xl font-extrabold text-white mt-1">{bn(seg.nameBn, seg.nameEn)}</h1>
        <p className="text-sm text-slate-300 mt-1.5 max-w-3xl">{bn(seg.descriptionBn, seg.descriptionEn)}</p>
        <div className="flex flex-wrap gap-3 mt-4">
          <button
            type="button"
            onClick={() => launchReadingForSegment(seg.id)}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold transition-colors"
          >
            {bn('রিডিং শুরু করুন', 'Start Reading')}
          </button>
          {segExams[0] && (
            <button
              type="button"
              onClick={() => openExamInstructions(segExams[0])}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold transition-colors"
            >
              {bn('পরীক্ষা দিন', 'Start Exam')}
            </button>
          )}
        </div>
      </section>

      <div className="flex items-center justify-between pt-2">
        <h2 className="text-lg font-extrabold text-white tabular-nums">
          {bn('প্রকাশিত প্রশ্নব্যাংক', 'Published Questions')} ({segQs.length})
        </h2>
        <button
          type="button"
          onClick={() => launchReadingForSegment(seg.id)}
          className="text-xs font-bold text-indigo-400 hover:text-indigo-300"
        >
          {bn('সবগুলো পড়ুন', 'Open All')} →
        </button>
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
    </div>
  );
};
