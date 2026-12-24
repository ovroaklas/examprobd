import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { isPreviousYearExam, sortExamsBySerial } from '../data/modelTestBuilder';
import {
  buildAppPath,
  parseAppLocation,
  replaceAppUrl,
  type LeaderboardRangeKey,
} from '../utils/appRouter';

export const LeaderboardView: React.FC<{ isLeaderboard?: boolean; onOpenLogin: () => void }> = ({
  isLeaderboard = true,
  onOpenLogin,
}) => {
  const { bn, leaderboard, segments, exams, user, goBack, navigate } = useApp();
  const routeKey = isLeaderboard ? 'leaderboard' : 'results';
  const [range, setRange] = useState<LeaderboardRangeKey>(() => {
    if (typeof window === 'undefined') return 'all';
    const parsed = parseAppLocation(window.location.pathname, window.location.search);
    return (parsed.route === 'leaderboard' || parsed.route === 'results') && parsed.leaderboardRange
      ? parsed.leaderboardRange
      : 'all';
  });
  const [segFilter, setSegFilter] = useState(() => {
    if (typeof window === 'undefined') return 'all';
    const parsed = parseAppLocation(window.location.pathname, window.location.search);
    return (parsed.route === 'leaderboard' || parsed.route === 'results') && parsed.segmentId
      ? parsed.segmentId
      : 'all';
  });
  const [examFilter, setExamFilter] = useState(() => {
    if (typeof window === 'undefined') return 'all';
    const parsed = parseAppLocation(window.location.pathname, window.location.search);
    return (parsed.route === 'leaderboard' || parsed.route === 'results') && parsed.examId
      ? parsed.examId
      : 'all';
  });

  const syncUrl = (nextRange: LeaderboardRangeKey, nextSeg: string, nextExam: string) => {
    replaceAppUrl(
      buildAppPath(routeKey, {
        leaderboardRange: nextRange,
        segmentId: nextSeg,
        examId: nextExam,
      }),
      { route: routeKey, leaderboardRange: nextRange, segmentId: nextSeg, examId: nextExam }
    );
  };

  React.useEffect(() => {
    const onPopState = () => {
      const parsed = parseAppLocation(window.location.pathname, window.location.search);
      if (parsed.route === 'leaderboard' || parsed.route === 'results') {
        setRange(parsed.leaderboardRange || 'all');
        setSegFilter(parsed.segmentId || 'all');
        setExamFilter(parsed.examId || 'all');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const rows = useMemo(() => {
    const now = Date.now();
    return leaderboard
      .filter((a) => {
        if (segFilter !== 'all' && a.segmentId !== segFilter) return false;
        if (examFilter !== 'all' && a.examId !== examFilter) return false;
        if (range !== 'all') {
          const diffDays = (now - new Date(a.submittedAt).getTime()) / (1000 * 60 * 60 * 24);
          if (range === 'daily' && diffDays > 1) return false;
          if (range === 'weekly' && diffDays > 7) return false;
          if (range === 'monthly' && diffDays > 30) return false;
        }
        return true;
      })
      .sort((a, b) =>
        isLeaderboard
          ? b.marksObtained - a.marksObtained || b.accuracyPercent - a.accuracyPercent
          : new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
      );
  }, [leaderboard, segFilter, examFilter, range, isLeaderboard]);

  return (
    <div className="my-5 space-y-4">
      <button
        type="button"
        onClick={goBack}
        className="px-3.5 py-2 rounded-xl bg-[#10452f] border border-[#1e5c42]/60 text-sm font-semibold text-slate-100 hover:border-indigo-500"
      >
        ← {bn('পূর্বের পেজে ফিরে যান', 'Back')}
      </button>

      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-white">
            {isLeaderboard
              ? bn('গ্লোবাল রিয়েল-টাইম লিডারবোর্ড', 'Global Real-Time Leaderboard')
              : bn('লাইভ এক্সাম ফলাফল আর্কাইভ', 'Live Exam Results Archive')}
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            {bn(
              'গ্লোবাল লিডারবোর্ডে শুধুমাত্র লাইভ এক্সামের ফলাফল প্রদর্শিত হয়। অন্যান্য সকল পরীক্ষার ফলাফল নিজ প্রোফাইলে সংরক্ষিত থাকে।',
              'Only Live Exam scores appear on the Global Leaderboard. All other exam results are kept privately in your Profile.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['daily', bn('দৈনিক', 'Daily')],
              ['weekly', bn('সাপ্তাহিক', 'Weekly')],
              ['monthly', bn('মাসিক', 'Monthly')],
              ['all', bn('সর্বকালীন', 'All-Time')],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setRange(id);
                syncUrl(id, segFilter, examFilter);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                range === id ? 'bg-indigo-600 text-white' : 'bg-[#10452f] text-slate-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <select
          value={segFilter}
          onChange={(e) => {
            const nextSeg = e.target.value;
            setSegFilter(nextSeg);
            setExamFilter('all');
            syncUrl(range, nextSeg, 'all');
          }}
          className="px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white"
        >
          <option value="all">{bn('সকল বিভাগ', 'All Segments')}</option>
          {segments.map((s) => (
            <option key={s.id} value={s.id}>
              {bn(s.nameBn, s.nameEn)}
            </option>
          ))}
        </select>

        <select
          value={examFilter}
          onChange={(e) => {
            const nextExam = e.target.value;
            setExamFilter(nextExam);
            syncUrl(range, segFilter, nextExam);
          }}
          className="px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white"
        >
          <option value="all">{bn('সকল লাইভ পরীক্ষা', 'All Live Exams')}</option>
          {sortExamsBySerial(
            exams.filter(
              (e) =>
                e.status === 'live' &&
                !isPreviousYearExam(e) &&
                (segFilter === 'all' || e.segmentId === segFilter)
            ),
            segments
          ).map((e) => (
            <option key={e.id} value={e.id}>
              {bn(e.titleBn, e.titleEn)}
            </option>
          ))}
        </select>
      </div>

      <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between flex-wrap gap-3 text-xs text-emerald-200">
        <span>
          {user
            ? bn(
                `শুধুমাত্র লাইভ এক্সাম লিডারবোর্ড সক্রিয় — সাইন-ইনকৃত: ${user.displayName || user.email}`,
                `Live-Exam-Only Global Leaderboard Active — Signed in as ${user.displayName || user.email}`
              )
            : bn(
                'শুধুমাত্র লাইভ এক্সামের র‍্যাংকিং দেখাচ্ছে। নিজের লাইভ স্কোর গ্লোবাল লিডারবোর্ডে প্রকাশ করতে Google সাইন-ইন করুন।',
                'Showing Live Exam rankings only. Sign in with Google to publish your Live Exam scores globally.'
              )}
        </span>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="px-3.5 py-1.5 rounded-lg bg-[#10452f] hover:bg-[#15573c] border border-[#1e5c42] text-white font-bold transition-colors"
          >
            {bn('নিজ প্রোফাইল (সব ফলাফল)', 'My Profile (All Results)')}
          </button>
          {!user && (
            <button
              type="button"
              onClick={onOpenLogin}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition-colors"
            >
              {bn('Google সাইন-ইন', 'Google Sign-In')}
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#174a35]/80 bg-[#0b3624]">
        <table className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="bg-[#082b1c] text-xs text-slate-400 border-b border-[#174a35]">
              <th className="py-3 px-4">#</th>
              <th className="py-3 px-4">{bn('শিক্ষার্থী', 'Student')}</th>
              <th className="py-3 px-4">{bn('পরীক্ষা', 'Exam')}</th>
              <th className="py-3 px-4">{bn('সঠিক', 'Correct')}</th>
              <th className="py-3 px-4">{bn('ভুল', 'Wrong')}</th>
              <th className="py-3 px-4">{bn('সঠিকতা', 'Accuracy')}</th>
              <th className="py-3 px-4">{bn('নম্বর', 'Score')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#174a35]/60 tabular-nums">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-400 text-xs">
                  {bn('কোনো ফলাফল পাওয়া যায়নি।', 'No results recorded yet.')}
                </td>
              </tr>
            ) : (
              rows.map((r, i) => (
                <tr key={r.id} className="hover:bg-[#15573c]/25">
                  <td className="py-3 px-4 font-bold text-slate-300">{i + 1}</td>
                  <td className="py-3 px-4 font-bold text-white">{r.studentName}</td>
                  <td className="py-3 px-4 text-slate-300">{r.examTitle}</td>
                  <td className="py-3 px-4 text-emerald-400">{r.correctCount}</td>
                  <td className="py-3 px-4 text-rose-400">{r.wrongCount}</td>
                  <td className="py-3 px-4 text-slate-300">{r.accuracyPercent}%</td>
                  <td className="py-3 px-4 font-bold text-white">
                    {r.marksObtained}/{r.totalMarks}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
