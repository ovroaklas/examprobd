import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Flag, Lightbulb } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isPreviousYearExam, isPreviousYearQuestion, sortExamsBySerial, toBnDigits } from '../data/modelTestBuilder';
import type { Exam, ExamAttempt, OptionKey, Question } from '../types';
import { ExamCountdownTimer } from './ExamCountdownTimer';
import { RichText } from './RichText';

function getBelow50Feedback(
  pct: number,
  bn: (bnText: string, enText: string) => string
): { title: string; message: string; badge: string; toneClass: string } | null {
  if (pct >= 50) return null;

  if (pct <= 0) {
    return {
      badge: bn('স্কোর: ০% বা তার নিচে', 'Score: 0% or Below'),
      title: bn('এটা কী হলো?! খাতা কি বাতাসে পূরণ করেছেন?', 'Wait... did the wind fill out your answer sheet?'),
      message: bn(
        'নেগেটিভ মার্কিংয়ে আপনার নম্বর শূন্য বা মাটির নিচে নেমে গেছে! চোখ বন্ধ করে দাগাইলেও এর চেয়ে বেশি পাওয়ার কথা—ফোন রেখে এখনই বই খুলে বসুন!',
        'Negative marking pushed your score to zero! Even random guessing usually beats this—open your textbooks immediately!'
      ),
      toneClass: 'bg-rose-950/70 border-rose-500/70 text-rose-100',
    };
  }

  if (pct < 10) {
    return {
      badge: bn(`মাত্র ${toBnDigits(Math.round(pct))}% নম্বর`, `Only ${Math.round(pct)}% Score`),
      title: bn('বইয়ের মলাটও মনে হয় এখনো খোলা হয়নি!', 'Did you even open the book cover yet?'),
      message: bn(
        'এত কম নম্বর দেখে কম্পিউটার নিজেই একটু দীর্ঘশ্বাস ফেলছে! এই প্রস্তুতি নিয়ে পরীক্ষার হলে গেলে পরীক্ষক নিজেই আপনাকে চা খাইয়ে বিদায় করে দেবেন।',
        'Even the grading engine just sighed at this score! Walking into the exam hall like this means heading straight back out.'
      ),
      toneClass: 'bg-rose-950/65 border-rose-500/60 text-rose-100',
    };
  }

  if (pct < 20) {
    return {
      badge: bn(`মাত্র ${toBnDigits(Math.round(pct))}% নম্বর`, `Only ${Math.round(pct)}% Score`),
      title: bn('ভাগ্যের ওপর ভরসা করে পরীক্ষা দিয়েছেন নাকি?', 'Were you relying purely on luck in this test?'),
      message: bn(
        'অন্ধকারে ঢিল ছুড়ে সরকারি চাকরি পাওয়া যায় না! আপনার প্রস্তুতির অবস্থা সত্যিই করুণ—অযথা অনুমান বাদ দিয়ে এখনই সিরিয়াস হয়ে পড়তে বসুন।',
        'Guesswork will not clear a competitive exam! Your preparation is in rough shape—drop the guesses and start studying seriously.'
      ),
      toneClass: 'bg-rose-900/50 border-rose-500/55 text-rose-100',
    };
  }

  if (pct < 30) {
    return {
      badge: bn(`প্রাপ্ত নম্বর: ${toBnDigits(Math.round(pct))}%`, `Score: ${Math.round(pct)}%`),
      title: bn('আপনার প্রস্তুতির অবস্থা ভয়াবহ!', 'Your preparation is in terrible shape!'),
      message: bn(
        'আপনার প্রস্তুতির অবস্থা ভয়াবহ। আপনার আরো পরীক্ষা দেওয়া উচিত এবং প্রতিটি ভুল প্রশ্নের ব্যাখ্যা মনোযোগ দিয়ে পড়ে দুর্বল অধ্যায়গুলো ঠিক করা উচিত।',
        'Your preparation is in terrible shape. You need to take many more practice tests and thoroughly study the explanations for every mistake.'
      ),
      toneClass: 'bg-orange-950/60 border-orange-500/55 text-orange-100',
    };
  }

  if (pct < 40) {
    return {
      badge: bn(`প্রাপ্ত নম্বর: ${toBnDigits(Math.round(pct))}%`, `Score: ${Math.round(pct)}%`),
      title: bn('বিপদসীমার নিচে অবস্থান করছেন!', 'Danger Zone — Far Below Pass Standard!'),
      message: bn(
        'এই নম্বরে প্রিলিমিনারি পাস তো দূরের কথা, প্রতিযোগিতার দৌড়েও টিকে থাকা কঠিন। নেগেটিভ মার্কিং কমান এবং প্রতিদিন নিয়মিত আরও মডেল টেস্ট দিন।',
        'With this score, clearing preliminary cutoffs will be very tough. Reduce negative marking and practice more model tests daily.'
      ),
      toneClass: 'bg-amber-950/55 border-amber-500/50 text-amber-100',
    };
  }

  return {
    badge: bn(`প্রাপ্ত নম্বর: ${toBnDigits(Math.round(pct))}%`, `Score: ${Math.round(pct)}%`),
    title: bn('৫০%-এর নিচে — এখনো নিরাপদ নন!', 'Below 50% — Not Safe Yet!'),
    message: bn(
      'আপনি প্রায় কাছাকাছি এসেও আটকে গেছেন। আরেকটু মনোযোগ, ভুলগুলো রিভিশন আর নিয়মিত পরীক্ষা দিলে সহজেই ৫০% ছাড়িয়ে যাবেন!',
      'You are close but still below 50%. Revise your wrong answers and take a few more tests to cross the 50% mark comfortably.'
    ),
    toneClass: 'bg-amber-900/40 border-amber-400/50 text-amber-100',
  };
}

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
    registerBackHandler,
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

  const phaseRef = useRef(phase);
  const confirmExitRef = useRef(confirmExit);
  const openedExternallyRef = useRef(openedExternally);

  useEffect(() => {
    phaseRef.current = phase;
    if (typeof window !== 'undefined') {
      const activeNow = phase === 'active';
      window.__JOB_EXAM_IN_PROGRESS__ = activeNow;
      if (!activeNow) {
        window.dispatchEvent(new Event('jobexam:exam-idle'));
      }
    }
  }, [phase]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined') {
        window.__JOB_EXAM_IN_PROGRESS__ = false;
        window.dispatchEvent(new Event('jobexam:exam-idle'));
      }
    };
  }, []);

  useEffect(() => {
    confirmExitRef.current = confirmExit;
  }, [confirmExit]);

  useEffect(() => {
    openedExternallyRef.current = openedExternally;
  }, [openedExternally]);

  // Sync if opened directly from Home / SegmentDetail
  useEffect(() => {
    if (selectedExamForStart) {
      setActiveExam(selectedExamForStart);
      phaseRef.current = 'instructions';
      setPhase('instructions');
      openedExternallyRef.current = true;
      setOpenedExternally(true);
      setSelectedExamForStart(null);
    }
  }, [selectedExamForStart, setSelectedExamForStart]);

  useEffect(() => {
    if (phase === 'catalog') return;
    return registerBackHandler('exam-phase', () => {
      const curPhase = phaseRef.current;
      if (curPhase === 'active') {
        if (!confirmExitRef.current) {
          confirmExitRef.current = true;
          setConfirmExit(true);
          return true;
        }
        confirmExitRef.current = false;
        setConfirmExit(false);
        phaseRef.current = 'instructions';
        setPhase('instructions');
        return true;
      }
      if (curPhase === 'instructions' || curPhase === 'result') {
        if (openedExternallyRef.current) {
          openedExternallyRef.current = false;
          setOpenedExternally(false);
          setActiveExam(null);
          phaseRef.current = 'catalog';
          setPhase('catalog');
          goBack();
          return true;
        }
        phaseRef.current = 'catalog';
        setPhase('catalog');
        setActiveExam(null);
        return true;
      }
      return false;
    });
  }, [phase, registerBackHandler, goBack]);

  const handleSubmit = async (autoExpired = false) => {
    if (!activeExam || phase !== 'active' || submittingRef.current) return;
    submittingRef.current = true;
    let c = 0,
      w = 0,
      u = 0;
    examQuestions.forEach((q) => {
      const p = answers[q.id];
      if (!p) u++;
      else if (q.noSingleAnswer) c++;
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
    let qs = (
      pool.length
        ? pool
        : questions.filter((q) => q.segmentId === activeExam.segmentId && !isPreviousYearQuestion(q))
    ).map((q) => {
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
    return sortExamsBySerial(
      exams.filter((ex) => {
        if (isPreviousYearExam(ex)) return false;
        if (segFilter !== 'all' && ex.segmentId !== segFilter) return false;
        if (effectiveStatus !== 'all' && ex.status !== effectiveStatus) return false;
        return true;
      }),
      segments
    );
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
          className="px-3.5 py-2 rounded-xl bg-[#10452f] border border-[#1e5c42]/60 text-sm font-semibold text-slate-100 hover:border-indigo-500"
        >
          ← {openedExternally ? bn('ক্যাটাগরিতে ফিরুন', 'Back to Category') : bn('তালিকায় ফিরুন', 'Back to Catalog')}
        </button>

        <div className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-6 space-y-5">
          <div>
            <div className="text-xs font-bold text-amber-300">
              {seg
                ? bn(seg.nameBn, seg.nameEn)
                : activeExam.segmentId === 'seg-primary-head'
                  ? bn('প্রাইমারি প্রধান শিক্ষক নিয়োগ পরীক্ষার বিগত প্রশ্ন', 'Previous Primary Head Teacher Questions')
                  : ''}
            </div>
            <h1 className="text-2xl font-extrabold text-white mt-1">{bn(activeExam.titleBn, activeExam.titleEn)}</h1>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-[#10452f] border border-[#174a35] rounded-xl p-3 text-center">
              <div className="text-xs text-slate-400">{bn('প্রশ্ন', 'Questions')}</div>
              <div className="text-lg font-extrabold text-white tabular-nums">{activeExam.totalQuestions}</div>
            </div>
            <div className="bg-[#10452f] border border-[#174a35] rounded-xl p-3 text-center">
              <div className="text-xs text-slate-400">{bn('সময়', 'Duration')}</div>
              <div className="text-lg font-extrabold text-white tabular-nums">
                {activeExam.durationMinutes} {bn('মি.', 'm')}
              </div>
            </div>
            <div className="bg-[#10452f] border border-[#174a35] rounded-xl p-3 text-center">
              <div className="text-xs text-slate-400">{bn('নেগেটিভ', 'Negative')}</div>
              <div className="text-lg font-extrabold text-rose-300 tabular-nums">-{activeExam.negativeMarkPerWrong}</div>
            </div>
            <div className="bg-[#10452f] border border-[#174a35] rounded-xl p-3 text-center">
              <div className="text-xs text-slate-400">{bn('পাস মার্ক', 'Pass Mark')}</div>
              <div className="text-lg font-extrabold text-emerald-400 tabular-nums">{activeExam.passingMarks}</div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#062317] border border-[#174a35] text-sm text-slate-300 space-y-1.5">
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
        <div className="sticky top-[68px] z-30 bg-[#0b3624]/95 backdrop-blur-md border border-[#1e5c42]/70 rounded-2xl p-3.5 shadow-xl space-y-2.5">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmExit(true)}
                className="px-2.5 py-1.5 rounded-lg bg-[#10452f] border border-[#1e5c42]/60 text-xs font-bold"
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
                  className="px-3 py-1 rounded-lg bg-[#10452f] border border-[#1e5c42] text-white font-semibold"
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
              <div key={q.id} className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-4 sm:p-5 space-y-3">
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
                        : 'bg-[#10452f] border-[#1e5c42]/60 text-slate-300'
                    }`}
                  >
                    <Flag className="w-3 h-3" />
                    <span>{bn('রিভিউ মার্ক', 'Flag')}</span>
                  </button>
                </div>

                <h3 className="text-base font-bold text-white leading-relaxed whitespace-pre-line">
                  {idx + 1}. <RichText text={q.question} />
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
                          : 'border-[#174a35] bg-[#062317] text-slate-200 hover:border-[#267052]'
                      }`}
                    >
                      <strong className="mr-1.5">{opt})</strong>
                      <RichText text={q.options[opt]} compact />
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <div className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-4 flex items-center justify-between flex-wrap gap-3">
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
            className="px-3.5 py-2 rounded-xl bg-[#10452f] border border-[#1e5c42]/60 text-sm font-semibold text-slate-100 hover:border-indigo-500"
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
              className="px-3.5 py-2 rounded-xl bg-[#10452f] border border-[#1e5c42]/60 text-sm font-semibold text-slate-300 hover:border-indigo-500 hover:text-white"
            >
              {bn('সকল মডেল টেস্ট', 'All Model Tests')}
            </button>
          )}
        </div>

        <section className="rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-[#0d3e2a] via-[#114c34] to-[#0b3624] border border-[#1e5c42]/50 space-y-4">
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
            <div className="bg-[#0b3624] border border-[#174a35] rounded-xl p-3">
              <div className="text-xs text-slate-400">{bn('প্রাপ্ত নম্বর', 'Score')}</div>
              <div className="text-xl font-extrabold text-white tabular-nums">
                {lastAttempt.marksObtained}/{lastAttempt.totalMarks}
              </div>
            </div>
            <div className="bg-[#0b3624] border border-[#174a35] rounded-xl p-3">
              <div className="text-xs text-slate-400">{bn('সঠিক', 'Correct')}</div>
              <div className="text-xl font-extrabold text-emerald-400 tabular-nums">{lastAttempt.correctCount}</div>
            </div>
            <div className="bg-[#0b3624] border border-[#174a35] rounded-xl p-3">
              <div className="text-xs text-slate-400">{bn('ভুল', 'Wrong')}</div>
              <div className="text-xl font-extrabold text-rose-400 tabular-nums">{lastAttempt.wrongCount}</div>
            </div>
            <div className="bg-[#0b3624] border border-[#174a35] rounded-xl p-3">
              <div className="text-xs text-slate-400">{bn('অনুত্তরিত', 'Skipped')}</div>
              <div className="text-xl font-extrabold text-amber-300 tabular-nums">{lastAttempt.unansweredCount}</div>
            </div>
            <div className="bg-[#0b3624] border border-[#174a35] rounded-xl p-3">
              <div className="text-xs text-slate-400">{bn('সঠিকতা', 'Accuracy')}</div>
              <div className="text-xl font-extrabold text-indigo-300 tabular-nums">{lastAttempt.accuracyPercent}%</div>
            </div>
          </div>

          {(() => {
            const scorePct =
              lastAttempt.totalMarks > 0
                ? (lastAttempt.marksObtained / lastAttempt.totalMarks) * 100
                : 0;
            const feedback = getBelow50Feedback(scorePct, bn);
            if (!feedback) return null;
            return (
              <div className={`p-4 rounded-2xl border space-y-1.5 ${feedback.toneClass}`}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 font-extrabold text-sm sm:text-base">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-300" />
                    <span>{feedback.title}</span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-black/30 border border-white/15 text-[11px] font-bold tabular-nums">
                    {feedback.badge}
                  </span>
                </div>
                <p className="text-xs sm:text-sm leading-relaxed opacity-95">{feedback.message}</p>
              </div>
            );
          })()}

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
              <div key={q.id} className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">
                    #{idx + 1} {q.sourceName ? `· ${q.sourceName}` : ''}
                  </span>
                  <span
                    className={`font-bold ${
                      !picked
                        ? 'text-amber-300'
                        : q.noSingleAnswer
                          ? 'text-sky-300'
                          : picked === q.correctAnswer
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                    }`}
                  >
                    {!picked
                      ? bn('অনুত্তরিত', 'Skipped')
                      : q.noSingleAnswer
                        ? bn('হালনাগাদ/বাতিলকৃত', 'Updated/Cancelled')
                        : picked === q.correctAnswer
                          ? bn('সঠিক', 'Correct')
                          : bn('ভুল', 'Wrong')}
                  </span>
                </div>
                <h3 className="text-base font-bold text-white whitespace-pre-line">
                  <RichText text={q.question} />
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {optKeys.map((opt) => (
                    <div
                      key={opt}
                      className={`px-3.5 py-2.5 rounded-xl border text-sm ${
                        !q.noSingleAnswer && opt === q.correctAnswer
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200 font-semibold'
                          : picked === opt
                            ? 'border-rose-500 bg-rose-500/15 text-rose-200'
                            : 'border-[#174a35] bg-[#062317] text-slate-300'
                      }`}
                    >
                      <strong className="mr-1.5">{opt})</strong>
                      <RichText text={q.options[opt]} compact />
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
                          {q.noSingleAnswer
                            ? bn('তথ্য হালনাগাদ / বাতিলকৃত প্রশ্ন', 'Updated / Cancelled Question')
                            : `${bn('সঠিক উত্তর:', 'Correct:')} ${q.correctAnswer}`}
                        </strong>{' '}
                        — <RichText text={q.explanation} />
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
        className="px-3.5 py-2 rounded-xl bg-[#10452f] border border-[#1e5c42]/60 text-sm font-semibold text-slate-100 hover:border-indigo-500"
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
            className="px-3 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs sm:text-sm text-white"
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
              className="px-3 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs sm:text-sm text-white"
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
              className="bg-[#0b3624] border border-[#174a35]/80 hover:border-indigo-500/45 rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors"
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
