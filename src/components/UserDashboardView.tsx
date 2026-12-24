import React, { useMemo, useState } from 'react';
import {
  Award,
  Bookmark,
  BookOpen,
  CheckCircle2,
  Cloud,
  LogIn,
  LogOut,
  Save,
  Target,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isAttemptFromLiveExam } from '../lib/firebase';
import {
  buildAppPath,
  parseAppLocation,
  pushAppUrl,
  type DashboardTabKey,
} from '../utils/appRouter';
import { getExamBorderColor } from '../utils/cardBorders';
import { McqCard } from './McqCard';

export const UserDashboardView: React.FC = () => {
  const {
    bn,
    lang,
    toggleLanguage,
    user,
    isAdmin,
    authErrorHint,
    signInWithGoogle,
    signOutUser,
    profile,
    updateProfile,
    segments,
    questions,
    exams,
    userAttempts,
    navigate,
  } = useApp();

  const examStatusById = useMemo(() => {
    const map = new Map<string, (typeof exams)[number]['status']>();
    exams.forEach((e) => map.set(e.id, e.status));
    return map;
  }, [exams]);

  const [nameInput, setNameInput] = useState(profile.name);
  const [targetSegInput, setTargetSegInput] = useState(profile.targetSegmentId);
  const [activeTab, setActiveTab] = useState<DashboardTabKey>(() => {
    if (typeof window === 'undefined') return 'history';
    const parsed = parseAppLocation(window.location.pathname, window.location.search);
    return parsed.route === 'dashboard' && parsed.dashboardTab ? parsed.dashboardTab : 'history';
  });
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [savingProfile, setSavingProfile] = useState(false);

  const selectTab = (nextTab: DashboardTabKey) => {
    setActiveTab(nextTab);
    pushAppUrl(buildAppPath('dashboard', { dashboardTab: nextTab }), {
      route: 'dashboard',
      dashboardTab: nextTab,
    });
  };

  React.useEffect(() => {
    const onPopState = () => {
      const parsed = parseAppLocation(window.location.pathname, window.location.search);
      if (parsed.route === 'dashboard') {
        setActiveTab(parsed.dashboardTab || 'history');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Sync inputs when profile hydrates from Firestore
  React.useEffect(() => {
    setNameInput(profile.name);
    setTargetSegInput(profile.targetSegmentId);
  }, [profile.name, profile.targetSegmentId]);

  const bookmarkedQuestions = useMemo(
    () => questions.filter((q) => profile.bookmarkedIds.includes(q.id)),
    [questions, profile.bookmarkedIds]
  );

  const studiedQuestions = useMemo(
    () => questions.filter((q) => profile.studiedIds.includes(q.id)),
    [questions, profile.studiedIds]
  );

  const stats = useMemo(() => {
    const totalAttempts = userAttempts.length;
    const passedCount = userAttempts.filter((a) => a.passed).length;
    const avgAccuracy =
      totalAttempts > 0
        ? Math.round(userAttempts.reduce((acc, a) => acc + (Number(a.accuracyPercent) || 0), 0) / totalAttempts)
        : 0;
    const totalCorrect = userAttempts.reduce((acc, a) => acc + (Number(a.correctCount) || 0), 0);
    const totalWrong = userAttempts.reduce((acc, a) => acc + (Number(a.wrongCount) || 0), 0);
    return { totalAttempts, passedCount, avgAccuracy, totalCorrect, totalWrong };
  }, [userAttempts]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateProfile(nameInput, targetSegInput);
    } finally {
      setSavingProfile(false);
    }
  };

  const targetSegment = segments.find((s) => s.id === profile.targetSegmentId);

  return (
    <div className="space-y-6">
      {/* Top User Auth / Profile Banner */}
      <section className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={profile.name}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-2xl object-cover border-2 border-indigo-500/50 shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-indigo-500/15 border border-indigo-500/35 flex items-center justify-center text-indigo-300 shrink-0">
                <UserCheck className="w-8 h-8" />
              </div>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-extrabold text-white truncate">{profile.name}</h1>
                {user ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 border border-emerald-500/35 text-emerald-300">
                    <Cloud className="w-3 h-3" />
                    {isAdmin ? bn('Verified Admin & Student', 'Verified Admin') : bn('Google ক্লাউড সিংকড', 'Google Cloud Synced')}
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 border border-amber-500/35 text-amber-200">
                    {bn('অতিথি মোড (লোকাল সেভ)', 'Guest Mode (Local)')}
                  </span>
                )}
              </div>

              <div className="text-xs text-slate-400 mt-1 flex items-center gap-3 flex-wrap">
                {user?.email && <span>{user.email}</span>}
                {targetSegment && (
                  <span className="inline-flex items-center gap-1 text-indigo-300 font-semibold">
                    <Target className="w-3.5 h-3.5" />
                    {bn('লক্ষ্য:', 'Target:')} {bn(targetSegment.nameBn, targetSegment.nameEn)}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {!user ? (
              <>
                <button
                  type="button"
                  onClick={() => signInWithGoogle(false, 'user')}
                  className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-xs flex items-center gap-2 transition-colors"
                >
                  <LogIn className="w-4 h-4 text-indigo-600" />
                  <span>{bn('শিক্ষার্থী Google লগইন', 'Student Google Sign-In')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => signInWithGoogle(true, 'user')}
                  className="px-3.5 py-2.5 rounded-xl bg-[#10452f] hover:bg-[#15573c] border border-[#1e5c42]/70 text-slate-200 font-semibold text-xs transition-colors"
                >
                  {bn('অ্যাকাউন্ট নির্বাচন', 'Choose Account')}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => signInWithGoogle(true, 'user')}
                  className="px-3.5 py-2.5 rounded-xl bg-[#10452f] hover:bg-[#15573c] border border-[#1e5c42]/70 text-slate-200 font-semibold text-xs transition-colors"
                >
                  {bn('অ্যাকাউন্ট পরিবর্তন', 'Switch Account')}
                </button>
                <button
                  type="button"
                  onClick={() => signOutUser()}
                  className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 font-semibold text-xs flex items-center gap-1.5 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{bn('সাইন-আউট', 'Sign Out')}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {!user && (
          <div className="mt-4 p-3.5 rounded-xl bg-indigo-950/40 border border-indigo-500/30 text-xs text-indigo-200 leading-relaxed">
            {bn(
              'সকল শিক্ষার্থীর জন্য উন্মুক্ত (কোনো সীমা নেই) — Google দিয়ে সাইন-ইন করলে আপনার প্রোফাইল, সংরক্ষিত প্রশ্ন, পঠিত তালিকা ও পরীক্ষার ফলাফল স্বয়ংক্রিয়ভাবে ক্লাউডে সংরক্ষিত হবে।',
              'Open to all students (unlimited) — Sign in with Google to automatically sync your profile, bookmarks, studied questions, and exam attempts across devices.'
            )}
          </div>
        )}

        {authErrorHint && (
          <div className="mt-3 p-3.5 rounded-xl bg-amber-950/40 border border-amber-500/40 text-xs text-amber-200 leading-relaxed">
            {authErrorHint}
          </div>
        )}
      </section>

      {/* 4-Column Activity Stats */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <Award className="w-4 h-4 text-indigo-400" />
            <span>{bn('মোট পরীক্ষা', 'Total Exams')}</span>
          </div>
          <div className="text-2xl font-extrabold text-white mt-1 tabular-nums">{stats.totalAttempts}</div>
          <div className="text-[11px] text-emerald-400 mt-0.5">
            {bn(`উত্তীর্ণ: ${stats.passedCount} টি`, `Passed: ${stats.passedCount}`)}
          </div>
        </div>

        <div className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            <span>{bn('গড় নির্ভুলতা', 'Avg Accuracy')}</span>
          </div>
          <div className="text-2xl font-extrabold text-emerald-400 mt-1 tabular-nums">{stats.avgAccuracy}%</div>
          <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
            {bn(`সঠিক: ${stats.totalCorrect} · ভুল: ${stats.totalWrong}`, `Right: ${stats.totalCorrect} · Wrong: ${stats.totalWrong}`)}
          </div>
        </div>

        <div className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <Bookmark className="w-4 h-4 text-amber-400" />
            <span>{bn('সংরক্ষিত প্রশ্ন', 'Saved Questions')}</span>
          </div>
          <div className="text-2xl font-extrabold text-amber-300 mt-1 tabular-nums">
            {profile.bookmarkedIds.length}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {bn('রিভিশনের জন্য সংরক্ষিত', 'Saved for revision')}
          </div>
        </div>

        <div className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <BookOpen className="w-4 h-4 text-cyan-400" />
            <span>{bn('পঠিত প্রশ্ন', 'Studied Questions')}</span>
          </div>
          <div className="text-2xl font-extrabold text-cyan-300 mt-1 tabular-nums">{profile.studiedIds.length}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {bn('ব্যাখ্যাসহ অনুশীলিত', 'Practiced with solutions')}
          </div>
        </div>
      </section>

      {/* Profile Settings Card */}
      <section className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-5">
        <h2 className="text-base font-extrabold text-white mb-4">
          {bn('প্রোফাইল ও লক্ষ্য সেটিংস', 'Profile & Preparation Preferences')}
        </h2>
        <form onSubmit={handleSaveProfile} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              {bn('শিক্ষার্থীর নাম', 'Display Name')}
            </label>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder={bn('আপনার নাম লিখুন', 'Enter your name')}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              {bn('লক্ষ্যভিত্তিক চাকরির বিভাগ', 'Target Exam Segment')}
            </label>
            <select
              value={targetSegInput}
              onChange={(e) => setTargetSegInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white focus:outline-none focus:border-indigo-500"
            >
              {segments.map((s) => (
                <option key={s.id} value={s.id}>
                  {bn(s.nameBn, s.nameEn)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              {bn('ইন্টারফেস ভাষা', 'Preferred Language')}
            </label>
            <button
              type="button"
              onClick={toggleLanguage}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-slate-200 hover:border-indigo-500 text-left font-semibold transition-colors"
            >
              {lang === 'bn' ? 'বাংলা (English-এ পরিবর্তন)' : 'English (Switch to বাংলা)'}
            </button>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <Save className="w-4 h-4" />
            <span>{savingProfile ? bn('সংরক্ষণ হচ্ছে...', 'Saving...') : bn('প্রোফাইল সেভ করুন', 'Save Profile')}</span>
          </button>
        </form>
      </section>

      {/* Activity Tabs */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => selectTab('history')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors ${
              activeTab === 'history'
                ? 'bg-indigo-600 border-indigo-500 text-white'
                : 'bg-[#0b3624] border-[#174a35] text-slate-300 hover:text-white'
            }`}
          >
            {bn(`পরীক্ষার ইতিহাস (${userAttempts.length})`, `Exam History (${userAttempts.length})`)}
          </button>
          <button
            type="button"
            onClick={() => selectTab('bookmarks')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors ${
              activeTab === 'bookmarks'
                ? 'bg-amber-600 border-amber-500 text-white'
                : 'bg-[#0b3624] border-[#174a35] text-slate-300 hover:text-white'
            }`}
          >
            {bn(`সংরক্ষিত প্রশ্ন (${bookmarkedQuestions.length})`, `Saved Questions (${bookmarkedQuestions.length})`)}
          </button>
          <button
            type="button"
            onClick={() => selectTab('studied')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors ${
              activeTab === 'studied'
                ? 'bg-emerald-600 border-emerald-500 text-white'
                : 'bg-[#0b3624] border-[#174a35] text-slate-300 hover:text-white'
            }`}
          >
            {bn(`পঠিত প্রশ্ন (${studiedQuestions.length})`, `Studied Questions (${studiedQuestions.length})`)}
          </button>
        </div>

        {activeTab === 'history' && (
          <div className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-4 sm:p-5">
            {userAttempts.length === 0 ? (
              <div className="text-center py-8 space-y-3">
                <p className="text-sm text-slate-400">
                  {bn('আপনি এখনো কোনো মডেল টেস্টে অংশগ্রহণ করেননি।', 'You have not attempted any model tests yet.')}
                </p>
                <button
                  type="button"
                  onClick={() => navigate('live_exams')}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors"
                >
                  {bn('লাইভ পরীক্ষায় অংশ নিন', 'Take a Live Exam')}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-indigo-950/35 border border-indigo-500/30 text-xs text-indigo-200">
                  {bn(
                    'আপনার দেওয়া লাইভ ও প্র্যাকটিস সকল পরীক্ষার ফলাফল এখানে নিজ প্রোফাইলে সংরক্ষিত থাকে। শুধুমাত্র লাইভ এক্সামের নম্বর গ্লোবাল লিডারবোর্ডে যায়।',
                    'All your Live and Practice exam attempts are saved here in your Profile. Only Live Exam scores appear on the Global Leaderboard.'
                  )}
                </div>
                {userAttempts.map((att, idx) => {
                  const isLiveAtt = isAttemptFromLiveExam(att, examStatusById);
                  return (
                  <div
                    key={att.id}
                    className={`p-4 rounded-xl bg-[#062317] border ${getExamBorderColor(idx)} flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-white truncate">{att.examTitle}</h3>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isLiveAtt
                              ? 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/40'
                              : 'bg-slate-700/50 text-slate-300 border border-slate-500/40'
                          }`}
                        >
                          {isLiveAtt ? bn('লাইভ এক্সাম', 'Live Exam') : bn('প্রোফাইল রেকর্ড', 'Practice / Profile')}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            att.passed
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                              : 'bg-rose-500/20 text-rose-300 border border-rose-500/35'
                          }`}
                        >
                          {att.passed ? bn('উত্তীর্ণ', 'Passed') : bn('অনুত্তীর্ণ', 'Not Passed')}
                        </span>
                        {att.cloudSynced && (
                          <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400">
                            <CheckCircle2 className="w-3 h-3" />
                            {bn('সিংকড', 'Synced')}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 mt-1 flex items-center gap-3 flex-wrap">
                        <span>{new Date(att.submittedAt).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')}</span>
                        <span className="text-emerald-300">{bn(`সঠিক: ${att.correctCount}`, `Correct: ${att.correctCount}`)}</span>
                        <span className="text-rose-300">{bn(`ভুল: ${att.wrongCount}`, `Wrong: ${att.wrongCount}`)}</span>
                        <span>{bn(`বাকি: ${att.unansweredCount}`, `Skipped: ${att.unansweredCount}`)}</span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-lg font-extrabold text-indigo-300 tabular-nums">
                        {att.marksObtained} / {att.totalMarks}
                      </div>
                      <div className="text-xs text-slate-400 tabular-nums">
                        {bn(`নির্ভুলতা: ${att.accuracyPercent}%`, `Accuracy: ${att.accuracyPercent}%`)}
                      </div>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'bookmarks' && (
          <div className="space-y-3">
            {bookmarkedQuestions.length === 0 ? (
              <div className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-8 text-center space-y-3">
                <p className="text-sm text-slate-400">
                  {bn('আপনি এখনো কোনো প্রশ্ন সংরক্ষণ করেননি। রিডিং মোড থেকে গুরুত্বপূর্ণ প্রশ্ন বুকমার্ক করুন।', 'No bookmarked questions yet. Save important questions from Reading Mode.')}
                </p>
                <button
                  type="button"
                  onClick={() => navigate('reading')}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors"
                >
                  {bn('রিডিং মোডে যান', 'Go to Reading Mode')}
                </button>
              </div>
            ) : (
              bookmarkedQuestions.map((q, idx) => (
                <McqCard
                  key={q.id}
                  question={q}
                  index={idx}
                  expanded={Boolean(expandedIds[q.id])}
                  onToggleExpand={() => toggleExpand(q.id)}
                />
              ))
            )}
          </div>
        )}

        {activeTab === 'studied' && (
          <div className="space-y-3">
            {studiedQuestions.length === 0 ? (
              <div className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-8 text-center space-y-3">
                <p className="text-sm text-slate-400">
                  {bn('রিডিং মোডে প্রশ্নের ব্যাখ্যা খুললেই সেগুলো আপনার পঠিত তালিকায় যুক্ত হবে।', 'Questions whose explanations you read in Reading Mode appear here.')}
                </p>
                <button
                  type="button"
                  onClick={() => navigate('reading')}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors"
                >
                  {bn('পড়া শুরু করুন', 'Start Reading')}
                </button>
              </div>
            ) : (
              studiedQuestions.map((q, idx) => (
                <McqCard
                  key={q.id}
                  question={q}
                  index={idx}
                  expanded={Boolean(expandedIds[q.id])}
                  onToggleExpand={() => toggleExpand(q.id)}
                />
              ))
            )}
          </div>
        )}
      </section>
    </div>
  );
};
