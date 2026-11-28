import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { McqCard } from './McqCard';

export const ReadingView: React.FC<{ modeType: 'reading' | 'latest_questions' | 'previous_year' }> = ({
  modeType,
}) => {
  const {
    bn,
    segments,
    questions,
    profile,
    readingSegFilter,
    setReadingSegFilter,
    markStudied,
    goBack,
  } = useApp();

  const [search, setSearch] = useState('');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [showAllExp, setShowAllExp] = useState(false);
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});
  const [visibleCount, setVisibleCount] = useState(50);

  React.useEffect(() => {
    setVisibleCount(50);
  }, [modeType, readingSegFilter, bookmarkedOnly, search]);

  const prevOnly = modeType === 'previous_year';

  const list = useMemo(() => {
    const base = questions.filter((q) => q.publicationStatus !== 'draft' && (!prevOnly || q.isPreviousYear));
    const ql = search.trim().toLowerCase();
    return base.filter((q) => {
      if (readingSegFilter !== 'all' && q.segmentId !== readingSegFilter) return false;
      if (bookmarkedOnly && !profile.bookmarkedIds.includes(q.id)) return false;
      if (ql && !`${q.question} ${q.sourceName || ''}`.toLowerCase().includes(ql)) return false;
      return true;
    });
  }, [questions, prevOnly, readingSegFilter, bookmarkedOnly, profile.bookmarkedIds, search]);

  const handleToggleExp = (qId: string) => {
    const cur = expandedMap[qId] !== undefined ? expandedMap[qId] : showAllExp;
    setExpandedMap((prev) => ({ ...prev, [qId]: !cur }));
    if (!cur) markStudied(qId);
  };

  return (
    <div className="my-5 space-y-4">
      <button
        type="button"
        onClick={goBack}
        className="px-3.5 py-2 rounded-xl bg-[#132240] border border-slate-700/60 text-sm font-semibold text-slate-100 hover:border-indigo-500"
      >
        ← {bn('পূর্বের পেজে ফিরে যান', 'Back')}
      </button>

      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <div className="text-xs font-bold text-emerald-400">
            {prevOnly ? bn('বিগত বছরের প্রশ্ন', 'Previous Year') : bn('রিডিং মোড', 'Reading Mode')}
          </div>
          <h1 className="text-2xl font-extrabold text-white mt-0.5">
            {prevOnly ? bn('বিগত বছরের প্রশ্ন ও সমাধান', 'Previous Year Papers') : bn('সিরিয়াল প্রশ্ন অধ্যয়ন', 'Serial Question Study')}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowAllExp((v) => !v);
            setExpandedMap({});
          }}
          className="px-3.5 py-2 rounded-xl bg-[#132240] border border-slate-700/60 text-xs font-bold text-slate-100 hover:border-indigo-500"
        >
          {showAllExp ? bn('সব ব্যাখ্যা লুকান', 'Hide All') : bn('সব ব্যাখ্যা দেখুন', 'Show All')}
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-[#0f1b33] border border-slate-800/80 rounded-2xl p-3.5 grid grid-cols-1 md:grid-cols-[2fr_2fr_auto] gap-2.5">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={bn('প্রশ্ন বা পরীক্ষার নাম দিয়ে খুঁজুন...', 'Search question or exam name...')}
          className="px-3.5 py-2.5 rounded-xl bg-[#091122] border border-slate-700/70 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
        />
        <select
          value={readingSegFilter}
          onChange={(e) => setReadingSegFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl bg-[#091122] border border-slate-700/70 text-sm text-white focus:outline-none focus:border-indigo-500"
        >
          <option value="all">{bn('সকল পরীক্ষা', 'All Examinations')}</option>
          {segments.map((s) => (
            <option key={s.id} value={s.id}>
              {bn(s.nameBn, s.nameEn)}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setBookmarkedOnly((v) => !v)}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold border transition-colors ${
            bookmarkedOnly
              ? 'bg-amber-500/20 border-amber-500/45 text-amber-200'
              : 'bg-[#132240] border-slate-700/60 text-slate-200 hover:border-indigo-500'
          }`}
        >
          {bn('সংরক্ষিত', 'Saved')} ({profile.bookmarkedIds.length})
        </button>
      </div>

      {list.length === 0 ? (
        <div className="bg-[#0f1b33] border border-slate-800/80 rounded-2xl p-8 text-center text-sm text-slate-400">
          {bn('কোনো প্রশ্ন পাওয়া যায়নি।', 'No matching questions found.')}
        </div>
      ) : (
        <div className="space-y-3">
          {list.slice(0, visibleCount).map((q, idx) => (
            <McqCard
              key={q.id}
              question={q}
              index={idx}
              expanded={expandedMap[q.id] !== undefined ? expandedMap[q.id] : showAllExp}
              onToggleExpand={() => handleToggleExp(q.id)}
            />
          ))}
          {visibleCount < list.length && (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 50)}
                className="px-5 py-2.5 rounded-xl bg-[#132240] hover:bg-[#192c52] border border-indigo-500/40 text-xs font-bold text-indigo-200 transition-colors"
              >
                {bn(
                  `আরও প্রশ্ন দেখুন (${visibleCount}/${list.length})`,
                  `Load More Questions (${visibleCount}/${list.length})`
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
