import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Flag, Lightbulb } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { extractModelTestSerial } from '../data/modelTestBuilder';
import type { Exam, ExamAttempt, OptionKey, Question } from '../types';
import { ExamCountdownTimer } from './ExamCountdownTimer';

export const ExamView: React.FC<{ liveOnly?: boolean }> = ({ liveOnly = false }) => {
  const {
    bn,
    segments,
    questions,
    exams,
    user,
    profile,
    userAttempts,
    selectedExamForStart,
    setSelectedExamForStart,
    recordExamAttempt,
    publishPendingAttempt,
    pendingLeaderboardAttempt,
    showToast,
    goBack,
  } = useApp();

  const [segFilter, setSegFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [phase, setPhase] = useState<'catalog' | 'instructions' | 'active' | 'result'>('catalog');
  const [activeExam, setActiveExam] = useState<Exam | null>(null);
  const [examQuestions, setExamQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, OptionKey | null>>({});
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [examSessionKey, setExamSessionKey] = useState('');
  const [confirmExit, setConfirmExit] = useState(false);
  const [lastAttempt, setLastAttempt] = useState<ExamAttempt | null>(null);
  const [resultExp, setResultExp] = useState<Record<string, boolean>>({});
  const [openedExternally, setOpenedExternally] = useState(false);
  const submittingRef = useRef(false);

  // Sync if opened directly from Home / SegmentDetail
  useEffect(() => {
    if (selectedExamForStart) {
      setActiveExam(selectedExamForStart);
      setPhase('instructions');
      setOpenedExternally(true);
      setSelectedExamForStart(null);
    }
  }, [selectedExamForStart, setSelectedExamForStart]);

  const handleSubmit = async (autoExpired = false) => {
    if (!activeExam || phase !== 'active' || submittingRef.current) return;
    submittingRef.current = true;
    let c = 0,
      w = 0,
      u = 0;
    examQuestions.forEach((q) => {
      const p = answers[q.id];
      if (!p) u++;
      else if (p === q.correctAnswer) c++;
      else w++;
    });
    const perMark = examQuestions.length ? activeExam.totalMarks / examQuestions.length : 1;
    const marks = Number(
      Math.max(0, Math.min(activeExam.totalMarks, c * perMark - w * activeExam.negativeMarkPerWrong)).toFixed(2)
    );
    const acc = c + w > 0 ? Math.round((c / (c + w)) * 100) : 0;

    const att: ExamAttempt = {
      id: `att-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      uid: user?.uid,
      examId: activeExam.id,
      examTitle: bn(activeExam.titleBn, activeExam.titleEn),
      segmentId: activeExam.segmentId,
      studentName: user?.displayName || profile.name || 'শিক্ষার্থী',
      submittedAt: new Date().toISOString(),
      totalQuestions: examQuestions.length,
      correctCount: c,
      wrongCount: w,
      unansweredCount: u,
      totalMarks: activeExam.totalMarks,
      marksObtained: marks,
      accuracyPercent: acc,
      passed: marks >= activeExam.passingMarks,
      cloudSynced: Boolean(user && user.emailVerified),
    };

    setLastAttempt(att);
    setPhase('result');
    showToast(
      autoExpired
        ? `${bn('সময় শেষ! পরীক্ষা স্বয়ংক্রিয়ভাবে জমা হয়েছে। প্রাপ্ত নম্বর:', "Time's up! Auto-submitted. Score:")} ${marks}/${activeExam.totalMarks}`
        : `${bn('পরীক্ষা জমা হয়েছে! প্রাপ্ত নম্বর:', 'Submitted! Score:')} ${marks}/${activeExam.totalMarks}`,
      autoExpired ? 'info' : 'success'
    );
    await recordExamAttempt(att);
  };

  const startActiveExam = () => {
    if (!activeExam) return;
    const priorCount = userAttempts.filter((a) => a.examId === activeExam.id).length;
    if (activeExam.maxAttempts && priorCount >= activeExam.maxAttempts) {
      showToast(
        bn(
          `এই পরীক্ষায় সর্বোচ্চ অংশগ্রহণের সীমা (${activeExam.maxAttempts} বার) পূর্ণ হয়েছে।`,
          `Maximum attempts (${activeExam.maxAttempts}) reached.`
        ),
        'error'
      );
      return;
    }

    const pool = activeExam.questionIds.map((id) => questions.find((q) => q.id === id)).filter(Boolean) as Question[];
    let qs = (pool.length ? pool : questions.filter((q) => q.segmentId === activeExam.segmentId)).map((q) => {
      if (!activeExam.randomOptionOrder || !q.options) return q;
      const keys = (['A', 'B', 'C', 'D'] as OptionKey[]).filter((k) => q.options[k] && q.options[k] !== '-');
      const vals = keys.map((k) => ({ origKey: k, text: q.options[k] })).sort(() => Math.random() - 0.5);
      const newOpts = { A: '-', B: '-', C: '-', D: '-' };
      let newCorrect = q.correctAnswer;
      vals.forEach((v, idx) => {
        const nk = (['A', 'B', 'C', 'D'] as OptionKey[])[idx];
        newOpts[nk] = v.text;
        if (v.origKey === q.correctAnswer) newCorrect = nk;
      });
      return { ...q, options: newOpts, correctAnswer: newCorrect };
    });

    if (activeExam.randomQuestionOrder) {
      qs = qs.slice().sort(() => Math.random() - 0.5);
    }

    setExamQuestions(qs);
    setAnswers({});
    setFlags({});
    setResultExp({});
    setConfirmExit(false);
    submittingRef.current = false;
    setExamSessionKey(`${activeExam.id}-${Date.now()}`);
    setPhase('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const filteredExams = useMemo(() => {
    const effectiveStatus = liveOnly ? 'live' : statusFilter;
    const segOrderMap = new Map(segments.map((s) => [s.id, Number(s.order) || 99]));
    return exams
      .filter((ex) => {
        if (segFilter !== 'all' && ex.segmentId !== segFilter) return false;
        if (effectiveStatus !== 'all' && ex.status !== effectiveStatus) return false;
        return true;
      })
      .slice()
      .sort((a, b) => {
        const orderDiff = (segOrderMap.get(a.segmentId) ?? 99) - (segOrderMap.get(b.segmentId) ?? 99);
        if (orderDiff !== 0) return orderDiff;
        return extractModelTestSerial(a) - extractModelTestSerial(b);
      });
  }, [exams, segments, liveOnly, statusFilter, segFilter]);

  if (phase === 'instructions' && activeExam) {
    const seg = segments.find((s) => s.id === activeExam.segmentId);
    return (
      <div className="my-6 max-w-3xl mx-auto space-y-4">
        <button
          type="button"
          onClick={() => {
            if (openedExternally) {
              setOpenedExternally(false);
              setActiveExam(null);
              goBack();
            } else {
              setPhase('catalog');
              setActiveExam(null);
            }
          }}
          className="px-3.5 py-2 rounded-xl bg-[#132240] border border-slate-700/60 text-sm font-semibold text-slate-100 hover:border-indigo-500"
        >
          ← {openedExternally ? bn('ক্যাটাগরিতে ফিরুন', 'Back to Category') : bn('তালিকায় ফিরুন', 'Back to Catalog')}
        </button>

        <div className="bg-[#0f1b33] border border-slate-800/80 rounded-2xl p-6 space-y-5">
          <div>
            <div className="text-xs font-bold text-amber-300">{seg ? bn(seg.nameBn, seg.nameEn) : ''}</div>
            <h1 className="text-2xl font-extrabold text-white mt-1">{bn(activeExam.titleBn, activeExam.titleEn)}</h1>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-[#132240] border border-slate-800 rounded-xl p-3 text-center">
              <div className="text-xs text-slate-400">{bn('প্রশ্ন', 'Questions')}</div>
              <div className="text-lg font-extrabold text-white tabular-nums">{activeExam.totalQuestions}</div>
            </div>
            <div className="bg-[#132240] border border-slate-800 rounded-xl p-3 text-center">
              <div className="text-xs text-slate-400">{bn('সময়', 'Duration')}</div>
              <div className="text-lg font-extrabold text-white tabular-nums">
                {activeExam.durationMinutes} {bn('মি.', 'm')}
              </div>
            </div>
            <div className="bg-[#132240] border border-slate-800 rounded-xl p-3 text-center">
              <div className="text-xs text-slate-400">{bn('নেগেটিভ', 'Negative')}</div>
              <div className="text-lg font-extrabold text-rose-300 tabular-nums">-{activeExam.negativeMarkPerWrong}</div>
            </div>
            <div className="bg-[#132240] border border-slate-800 rounded-xl p-3 text-center">
              <div className="text-xs text-slate-400">{bn('পাস মার্ক', 'Pass Mark')}</div>
              <div className="text-lg font-extrabold text-emerald-400 tabular-nums">{activeExam.passingMarks}</div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#091122] border border-slate-800 text-sm text-slate-300 space-y-1.5">
            <strong className="text-white">{bn('নির্দেশনাবলি:', 'Instructions:')}</strong>
            <p className="leading-relaxed">{bn(activeExam.instructionsBn, activeExam.instructionsEn)}</p>
          </div>

          <button
            type="button"
            onClick={startActiveExam}
            className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-base transition-colors"
          >
            {bn('এখনই পরীক্ষা শুরু করুন', 'Begin Examination')}
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'active' && activeExam) {
    const answeredCount = examQuestions.filter((q) => Boolean(answers[q.id])).length;
    const flaggedCount = examQuestions.filter((q) => Boolean(flags[q.id])).length;
    return (
      <div className="my-5 max-w-4xl mx-auto space-y-4">
        <div className="sticky top-[68px] z-30 bg-[#0f1b33]/95 backdrop-blur-md border border-slate-700/70 rounded-2xl p-3.5 shadow-xl space-y-2.5">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmExit(true)}
                className="px-2.5 py-1.5 rounded-lg bg-[#132240] border border-slate-700/60 text-xs font-bold"
              >
                ←
              </button>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-white">{bn(activeExam.titleBn, activeExam.titleEn)}</h2>
                <div className="text-xs text-slate-400 tabular-nums">
                  {bn('উত্তর:', 'Answered:')} {answeredCount}/{examQuestions.length}
                  {flaggedCount > 0 ? ` · Flag: ${flaggedCount}` : ''}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <ExamCountdownTimer
                durationSeconds={Math.max(10, Math.round(Number(activeExam.durationMinutes || 1) * 60))}
                sessionKey={examSessionKey}
                active={phase === 'active'}
                onWarning={() =>
                  showToast(
                    bn('সতর্কতা: পরীক্ষার মাত্র ১ মিনিট বাকি আছে!', 'Warning: Only 1 minute remaining!'),
                    'info'
                  )
                }
                onExpire={() => handleSubmit(true)}
                bn={bn}
              />
              <button
                type="button"
                onClick={() => handleSubmit(false)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold transition-colors"
              >
                {bn('জমা দিন', 'Submit')}
              </button>
            </div>
          </div>

          {confirmExit && (
            <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-between flex-wrap gap-2 text-xs text-amber-100">
              <span>{bn('পরীক্ষা ছেড়ে গেলে বর্তমান উত্তর মুছে যাবে। ফিরে যেতে চান?', 'Leaving discards current answers. Exit exam?')}</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmExit(false)}
                  className="px-3 py-1 rounded-lg bg-[#132240] border border-slate-700 text-white font-semibold"
                >
                  {bn('থাকুন', 'Stay')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmExit(false);
                    setPhase('instructions');
                  }}
                  className="px-3 py-1 rounded-lg bg-rose-600 text-white font-semibold"
                >
                  {bn('ফিরে যান', 'Exit')}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-3.5">
          {examQuestions.map((q, idx) => {
            const picked = answers[q.id];
            const flagged = Boolean(flags[q.id]);
            const optKeys = (['A', 'B', 'C', 'D'] as OptionKey[]).filter((k) => q.options?.[k] && q.options[k] !== '-');
            return (
              <div key={q.id} className="bg-[#0f1b33] border border-slate-800/80 rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-300 tabular-nums">
                    {bn('প্রশ্ন', 'Question')} {idx + 1} / {examQuestions.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFlags((prev) => ({ ...prev, [q.id]: !prev[q.id] }))}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border flex items-center gap-1.5 ${
                      flagged
                        ? 'bg-amber-500/20 border-amber-500/45 text-amber-200'
                        : 'bg-[#132240] border-slate-700/60 text-slate-300'
                    }`}
                  >
                    <Flag className="w-3 h-3" />
                    <span>{bn('রিভিউ মার্ক', 'Flag')}</span>
                  </button>
                </div>

                <h3 className="text-base font-bold text-white leading-relaxed whitespace-pre-line">
                  {idx + 1}. {q.question}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {optKeys.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: prev[q.id] === opt ? null : opt }))}
                      className={`p-3 rounded-xl border text-left text-sm transition-colors ${
                        picked === opt
                          ? 'border-indigo-500 bg-indigo-500/20 text-white font-semibold'
                          : 'border-slate-800 bg-[#091122] text-slate-200 hover:border-slate-600'
                      }`}
                    >
                      <strong className="mr-1.5">{opt})</strong>
                      {q.options[opt]}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <div className="bg-[#0f1b33] border border-slate-800/80 rounded-2xl p-4 flex items-center justify-between flex-wrap gap-3">
          <span className="text-sm text-slate-300 tabular-nums">
            {bn('উত্তর:', 'Answered:')} <strong className="text-white">{answeredCount}/{examQuestions.length}</strong>
          </span>
          <button
            type="button"
            onClick={() => handleSubmit(false)}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold transition-colors"
          >
            {bn('পরীক্ষা জমা দিন', 'Submit Exam')}
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'result' && lastAttempt) {
    return (
      <div className="my-5 space-y-4">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              if (openedExternally) {
                setOpenedExternally(false);
                goBack();
              } else {
                setPhase('catalog');
              }
            }}
            className="px-3.5 py-2 rounded-xl bg-[#132240] border border-slate-700/60 text-sm font-semibold text-slate-100 hover:border-indigo-500"
          >
            ← {openedExternally ? bn('ক্যাটাগরিতে ফিরুন', 'Back to Category') : bn('পরীক্ষার তালিকায় ফিরুন', 'Back to Exams')}
          </button>
          {openedExternally && (
            <button
              type="button"
              onClick={() => {
                setOpenedExternally(false);
                setPhase('catalog');
              }}
              className="px-3.5 py-2 rounded-xl bg-[#132240] border border-slate-700/60 text-sm font-semibold text-slate-300 hover:border-indigo-500 hover:text-white"
            >
              {bn('সকল মডেল টেস্ট', 'All Model Tests')}
            </button>
          )}
        </div>

        <section className="rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-[#101e3c] via-[#16264d] to-[#0f1b33] border border-slate-700/40 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <div className="text-xs font-semibold text-indigo-300">{bn('পরীক্ষার ফলাফল ও বিশ্লেষণ', 'Result Summary')}</div>
              <h1 className="text-2xl font-extrabold text-white mt-0.5">{lastAttempt.examTitle}</h1>
            </div>
            <span
              className={`px-4 py-1.5 rounded-xl text-xs font-bold border ${
                lastAttempt.passed
                  ? 'bg-emerald-600/25 border-emerald-500/45 text-emerald-200'
                  : 'bg-rose-500/20 border-rose-500/45 text-rose-200'
              }`}
            >
              {lastAttempt.passed ? bn('উত্তীর্ণ', 'Passed') : bn('অনুত্তীর্ণ', 'Failed')}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-[#0f1b33] border border-slate-800 rounded-xl p-3">
              <div className="text-xs text-slate-400">{bn('প্রাপ্ত নম্বর', 'Score')}</div>
              <div className="text-xl font-extrabold text-white tabular-nums">
                {lastAttempt.marksObtained}/{lastAttempt.totalMarks}
              </div>
            </div>
            <div className="bg-[#0f1b33] border border-slate-800 rounded-xl p-3">
              <div className="text-xs text-slate-400">{bn('সঠিক', 'Correct')}</div>
              <div className="text-xl font-extrabold text-emerald-400 tabular-nums">{lastAttempt.correctCount}</div>
            </div>
            <div className="bg-[#0f1b33] border border-slate-800 rounded-xl p-3">
              <div className="text-xs text-slate-400">{bn('ভুল', 'Wrong')}</div>
              <div className="text-xl font-extrabold text-rose-400 tabular-nums">{lastAttempt.wrongCount}</div>
            </div>
            <div className="bg-[#0f1b33] border border-slate-800 rounded-xl p-3">
              <div className="text-xs text-slate-400">{bn('অনুত্তরিত', 'Skipped')}</div>
              <div className="text-xl font-extrabold text-amber-300 tabular-nums">{lastAttempt.unansweredCount}</div>
            </div>
            <div className="bg-[#0f1b33] border border-slate-800 rounded-xl p-3">
              <div className="text-xs text-slate-400">{bn('সঠিকতা', 'Accuracy')}</div>
              <div className="text-xl font-extrabold text-indigo-300 tabular-nums">{lastAttempt.accuracyPercent}%</div>
            </div>
          </div>

          {user && user.emailVerified ? (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-200 flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>
                {bn(
                  'আপনার স্কোর গ্লোবাল রিয়েল-টাইম লিডারবোর্ড ও প্রোফাইলে সংরক্ষিত হয়েছে!',
                  'Score saved to your Profile & Global Real-Time Leaderboard!'
                )}
              </span>
            </div>
          ) : (
            pendingLeaderboardAttempt?.id === lastAttempt.id && (
              <div className="p-3.5 rounded-xl bg-indigo-500/15 border border-indigo-500/40 flex items-center justify-between flex-wrap gap-3">
                <span className="text-xs text-indigo-100">
                  {bn(
                    'গ্লোবাল লিডারবোর্ডে আপনার নাম ও নম্বর প্রকাশ করতে Google সাইন-ইন করুন।',
                    'Sign in with Google to publish this score to the Global Leaderboard.'
                  )}
                </span>
                <button
                  type="button"
                  onClick={publishPendingAttempt}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
                >
                  {bn('Google সাইন-ইন করে সেভ করুন', 'Sign in & Save Score')}
                </button>
              </div>
            )
          )}
        </section>

        <h2 className="text-lg font-extrabold text-white pt-2">{bn('বিস্তারিত উত্তর ও ব্যাখ্যা', 'Answer Sheet & Explanations')}</h2>
        <div className="space-y-3">
          {examQuestions.map((q, idx) => {
            const picked = answers[q.id];
            const isOpen = Boolean(resultExp[q.id]);
            const optKeys = (['A', 'B', 'C', 'D'] as OptionKey[]).filter((k) => q.options?.[k] && q.options[k] !== '-');
            return (
              <div key={q.id} className="bg-[#0f1b33] border border-slate-800/80 rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">
                    #{idx + 1} {q.sourceName ? `· ${q.sourceName}` : ''}
                  </span>
                  <span
                    className={`font-bold ${
                      !picked ? 'text-amber-300' : picked === q.correctAnswer ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {!picked
                      ? bn('অনুত্তরিত', 'Skipped')
                      : picked === q.correctAnswer
                        ? bn('সঠিক', 'Correct')
                        : bn('ভুল', 'Wrong')}
                  </span>
                </div>
                <h3 className="text-base font-bold text-white whitespace-pre-line">{q.question}</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {optKeys.map((opt) => (
                    <div
                      key={opt}
                      className={`px-3.5 py-2.5 rounded-xl border text-sm ${
                        opt === q.correctAnswer
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200 font-semibold'
                          : picked === opt
                            ? 'border-rose-500 bg-rose-500/15 text-rose-200'
                            : 'border-slate-800 bg-[#091122] text-slate-300'
                      }`}
                    >
                      <strong className="mr-1.5">{opt})</strong>
                      {q.options[opt]}
                    </div>
                  ))}
                </div>
                {!q.hideExplanation && Boolean((q.explanation || '').trim()) && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setResultExp((prev) => ({ ...prev, [q.id]: !prev[q.id] }))}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500/15 border border-indigo-500/35 text-indigo-200 text-xs font-semibold"
                    >
                      <Lightbulb className="w-3.5 h-3.5 text-amber-300" />
                      <span>{bn('ব্যাখ্যা', 'Explanation')}</span>
                    </button>
                    {isOpen && (
                      <div className="mt-2.5 p-3.5 rounded-xl bg-emerald-950/35 border border-emerald-500/30 text-sm text-emerald-100 leading-relaxed whitespace-pre-line">
                        <strong className="text-emerald-300">
                          {bn('সঠিক উত্তর:', 'Correct:')} {q.correctAnswer}
                        </strong>{' '}
                        — {q.explanation}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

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
        <h1 className="text-2xl font-extrabold text-white">
          {liveOnly ? bn('লাইভ পরীক্ষা', 'Live Exams') : bn('এক্সাম মোড', 'Exam Mode')}
        </h1>

        <div className="flex flex-wrap gap-2">
          <select
            value={segFilter}
            onChange={(e) => setSegFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#091122] border border-slate-700/70 text-xs sm:text-sm text-white"
          >
            <option value="all">{bn('সকল সেগমেন্ট', 'All Segments')}</option>
            {segments.map((s) => (
              <option key={s.id} value={s.id}>
                {bn(s.nameBn, s.nameEn)}
              </option>
            ))}
          </select>
          {!liveOnly && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#091122] border border-slate-700/70 text-xs sm:text-sm text-white"
            >
              <option value="all">{bn('সকল অবস্থা', 'All Status')}</option>
              <option value="live">Live</option>
              <option value="practice">Practice</option>
              <option value="upcoming">Upcoming</option>
            </select>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredExams.map((ex) => {
          const seg = segments.find((s) => s.id === ex.segmentId);
          return (
            <div
              key={ex.id}
              className="bg-[#0f1b33] border border-slate-800/80 hover:border-indigo-500/45 rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors"
            >
              <div>
                <div className="text-xs text-slate-400">
                  {seg ? bn(seg.nameBn, seg.nameEn) : ''} ·{' '}
                  <strong className="text-emerald-400 uppercase">{ex.status}</strong>
                </div>
                <h2 className="text-base font-extrabold text-white mt-1.5 leading-snug">{bn(ex.titleBn, ex.titleEn)}</h2>
                <div className="text-xs text-slate-400 mt-1.5 tabular-nums">
                  {ex.totalQuestions} {bn('টি প্রশ্ন', 'Qs')} · {ex.durationMinutes} {bn('মি.', 'm')} · -
                  {ex.negativeMarkPerWrong}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveExam(ex);
                  setPhase('instructions');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-bold transition-colors"
              >
                {bn('পরীক্ষা শুরু করুন', 'Start Exam')}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
