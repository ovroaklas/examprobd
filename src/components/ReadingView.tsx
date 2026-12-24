import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, ChevronRight, FolderArchive, Layers, Play, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isPreviousYearQuestion, toBnDigits, toEnDigits } from '../data/modelTestBuilder';
import {
  buildAppPath,
  parseAppLocation,
  pushAppUrl,
  replaceAppUrl,
} from '../utils/appRouter';
import type { Exam, ExamSegment, Question } from '../types';
import { McqCard } from './McqCard';

function getPreviousCategoryId(q: Question): string {
  if (
    q.id.startsWith('bcs50-q-') ||
    /^bcs\d+[a-z]*-q-/.test(q.id) ||
    (q.segmentId === 'seg-previous' && /বিসিএস|\bbcs\b/i.test(q.sourceName || ''))
  ) {
    return 'seg-bcs';
  }
  if (q.segmentId === 'seg-primary-head' || q.id.startsWith('hm-')) {
    return 'seg-primary-head';
  }
  if (q.segmentId === 'seg-ntrca' || q.id.startsWith('ntrca-prev-')) {
    return 'seg-ntrca';
  }
  return q.segmentId;
}

const HM_PAPER_ORDER_KEYWORDS = [
  'নাগলিঙ্গম',
  'ড্যাফোডিল',
  'ডালিয়া',
  'বাগানবিলাস',
  'ক্যামেলিয়া',
  'ক্রিসানথিমাম',
  'গোলাপ',
  'শাপলা',
  'জবা',
  'বেলি',
  'শিউলি',
  'পদ্ম',
];

function getHmPaperOrder(name: string): number {
  const idx = HM_PAPER_ORDER_KEYWORDS.findIndex((kw) => name.includes(kw));
  return idx >= 0 ? idx : 999;
}

const NTRCA_PAPER_ORDER_KEYS = [
  '১৮তম সাইকেল (৮ম নিয়োগ পরীক্ষা ২০২৬) — অধ্যক্ষ',
  '১৮তম সাইকেল (৮ম নিয়োগ পরীক্ষা ২০২৬) — উপাধ্যক্ষ',
  '১৮তম সাইকেল (৮ম নিয়োগ পরীক্ষা ২০২৬) — প্রধান শিক্ষক',
  '১৮তম সাইকেল (৮ম নিয়োগ পরীক্ষা ২০২৬) — সুপার',
  '১৮তম শিক্ষক নিবন্ধন ও প্রত্যয়ন পরীক্ষা (স্কুল পর্যায়-২)',
  '১৭তম প্রভাষক নিবন্ধন ও প্রত্যয়ন পরীক্ষা (কলেজ পর্যায়)',
  '১৭তম শিক্ষক নিবন্ধন ও প্রত্যয়ন পরীক্ষা (স্কুল পর্যায়-২)',
  '১৭তম শিক্ষক নিবন্ধন ও প্রত্যয়ন পরীক্ষা (স্কুল/সমপর্যায়)',
  '১৬তম শিক্ষক নিবন্ধন ও প্রত্যয়ন পরীক্ষা (স্কুল পর্যায়-২)',
  '১৬তম প্রভাষক নিবন্ধন ও প্রত্যয়ন পরীক্ষা (কলেজ পর্যায়)',
  '১৬তম শিক্ষক নিবন্ধন ও প্রত্যয়ন পরীক্ষা (স্কুল পর্যায়)',
  '১৫তম শিক্ষক নিবন্ধন ও প্রত্যয়ন পরীক্ষা (স্কুল পর্যায়-২)',
  '১৫তম প্রভাষক নিবন্ধন ও প্রত্যয়ন পরীক্ষা (কলেজ পর্যায়)',
  '১৫তম শিক্ষক নিবন্ধন ও প্রত্যয়ন পরীক্ষা (স্কুল পর্যায়)',
  '১৪তম শিক্ষক নিবন্ধন ও প্রত্যয়ন পরীক্ষা (স্কুল পর্যায়)',
  '১৩তম বেসরকারি প্রভাষক নিবন্ধন ও প্রত্যয়ন পরীক্ষা (কলেজ পর্যায়)',
  '১৩তম শিক্ষক নিবন্ধন ও প্রত্যয়ন পরীক্ষা (স্কুল পর্যায়)',
  '১২তম শিক্ষক নিবন্ধন ও প্রত্যয়ন পরীক্ষা (স্কুল পর্যায়)',
  '১১তম শিক্ষক নিবন্ধন ও প্রত্যয়ন পরীক্ষা (স্কুল পর্যায়)',
  '১০তম শিক্ষক নিবন্ধন ও প্রত্যয়ন পরীক্ষা (স্কুল পর্যায়)',
  '৯ম শিক্ষক নিবন্ধন ও প্রত্যয়ন পরীক্ষা (স্কুল পর্যায়)',
  '৮ম শিক্ষক নিবন্ধন ও প্রত্যয়ন পরীক্ষা (স্কুল পর্যায়)',
  '৭ম শিক্ষক নিবন্ধন ও প্রত্যয়ন পরীক্ষা (স্কুল পর্যায়)',
  '৬ষ্ঠ শিক্ষক নিবন্ধন ও প্রত্যয়ন পরীক্ষা (স্কুল পর্যায়)',
  '৬ষ্ঠ বেসরকারি প্রভাষক নিবন্ধন ও প্রত্যয়ন পরীক্ষা (কলেজ পর্যায়)',
];

function getNtrcaPaperOrder(name: string): number {
  const idx = NTRCA_PAPER_ORDER_KEYS.findIndex((kw) => name.includes(kw));
  return idx >= 0 ? idx : 999;
}

function extractBcsNumber(name: string): number | null {
  const en = toEnDigits(name);
  const leading = en.match(/^\s*(\d+)/);
  if (leading) {
    const n = Number(leading[1]);
    if (n >= 10 && n <= 200) return n;
  }
  const ordinal =
    en.match(/(\d+)\s*(?:তম|st|nd|rd|th)?\s*(?:বিসিএস|\bbcs\b)/i) ||
    en.match(/(?:বিসিএস|\bbcs\b)\s*[-:#]*\s*(\d+)/i);
  if (ordinal) {
    const n = Number(ordinal[1]);
    if (n >= 10 && n <= 200) return n;
  }
  return null;
}

function toEnOrdinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

function getBcsSortScore(name: string): number {
  const num = extractBcsNumber(name);
  if (num === null) return -1;
  let penalty = 0;
  if (/মেডিকেল|medical/i.test(name)) penalty = 0.2;
  else if (/ডেন্টাল|dental/i.test(name)) penalty = 0.3;
  else if (/বাতিলকৃত|cancelled/i.test(name)) penalty = 0.4;
  return num - penalty;
}

type BankPreviousSlotId = 'senior-officer' | 'officer-general' | 'cash' | 'rural-credit';

interface BankPreviousSlotConfig {
  id: BankPreviousSlotId;
  titleBn: string;
  titleEn: string;
  subtitleBn: string;
  subtitleEn: string;
}

const BANK_PREVIOUS_SLOTS: BankPreviousSlotConfig[] = [
  {
    id: 'senior-officer',
    titleBn: 'কম্বাইন্ড ব্যাংক সিনিয়র অফিসার',
    titleEn: 'Combined Bank Senior Officer',
    subtitleBn: 'সমন্বিত ব্যাংকগুলোর সিনিয়র অফিসার নিয়োগ পরীক্ষার বিগত প্রশ্নপত্র ও সমাধান।',
    subtitleEn: 'Previous question papers & solutions for Combined Bank Senior Officer exams.',
  },
  {
    id: 'officer-general',
    titleBn: 'কম্বাইন্ড ব্যাংক অফিসার জেনারেল',
    titleEn: 'Combined Bank Officer (General)',
    subtitleBn: 'সমন্বিত ব্যাংকগুলোর অফিসার (জেনারেল) নিয়োগ পরীক্ষার বিগত প্রশ্নপত্র ও সমাধান।',
    subtitleEn: 'Previous question papers & solutions for Combined Bank Officer (General) exams.',
  },
  {
    id: 'cash',
    titleBn: 'কম্বাইন্ড ব্যাংক ক্যাশ',
    titleEn: 'Combined Bank Officer (Cash)',
    subtitleBn: 'সমন্বিত ব্যাংকগুলোর অফিসার (ক্যাশ) নিয়োগ পরীক্ষার বিগত প্রশ্নপত্র ও সমাধান।',
    subtitleEn: 'Previous question papers & solutions for Combined Bank Officer (Cash) exams.',
  },
  {
    id: 'rural-credit',
    titleBn: 'কম্বাইন্ড ব্যাংক রুরাল ক্রেডিট',
    titleEn: 'Combined Bank Rural Credit',
    subtitleBn: 'সমন্বিত ব্যাংকগুলোর অফিসার (রুরাল ক্রেডিট) নিয়োগ পরীক্ষার বিগত প্রশ্নপত্র ও সমাধান।',
    subtitleEn: 'Previous question papers & solutions for Combined Bank Rural Credit exams.',
  },
];

function getBankPreviousSlotId(paperName: string): BankPreviousSlotId {
  if (/রুরাল\s*ক্রেডিট|rural\s*credit|\brc\b/i.test(paperName)) {
    return 'rural-credit';
  }
  if (/ক্যাশ|\bcash\b/i.test(paperName)) {
    return 'cash';
  }
  if (/(?:অফিসার|officer).*(?:জেনারেল|সাধারণ|general)/i.test(paperName)) {
    return 'officer-general';
  }
  return 'senior-officer';
}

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
    openExamInstructions,
    markStudied,
    goBack,
    ensureSeedScope,
    seedStatus,
  } = useApp();

  const initialParsed = useMemo(() => {
    if (typeof window === 'undefined') return null;
    return parseAppLocation(window.location.pathname, window.location.search);
  }, []);

  const prevOnly = modeType === 'previous_year';

  const [search, setSearch] = useState('');
  const [bookmarkedOnly, setBookmarkedOnly] = useState<boolean>(() =>
    Boolean(initialParsed && initialParsed.route === modeType && initialParsed.savedOnly)
  );
  const [showAllExp, setShowAllExp] = useState(false);
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});
  const [visibleCount, setVisibleCount] = useState(50);

  // 3-step state for Previous Year Questions: Category -> (Bank Sub-slot ->) Exam Paper -> Questions
  const [prevCategoryId, setPrevCategoryId] = useState<string | null>(() => {
    if (!prevOnly) return null;
    if (initialParsed?.route === 'previous_year' && initialParsed.segmentId) {
      return initialParsed.segmentId;
    }
    return readingSegFilter !== 'all' ? readingSegFilter : null;
  });
  const [prevBankSlot, setPrevBankSlot] = useState<BankPreviousSlotId | null>(() => {
    if (!prevOnly || initialParsed?.route !== 'previous_year' || !initialParsed.prevSlot) return null;
    const valid = BANK_PREVIOUS_SLOTS.some((s) => s.id === initialParsed.prevSlot);
    return valid ? (initialParsed.prevSlot as BankPreviousSlotId) : null;
  });
  const [prevPaperFilter, setPrevPaperFilter] = useState<string | null>(() => {
    if (!prevOnly || initialParsed?.route !== 'previous_year') return null;
    return initialParsed.paperName || null;
  });
  const [prevSubjectFilter, setPrevSubjectFilter] = useState<string>(() => {
    if (!prevOnly || initialParsed?.route !== 'previous_year') return 'all';
    return initialParsed.subjectFilter || 'all';
  });
  const [paperSearch, setPaperSearch] = useState('');

  const syncPrevUrl = (
    next: {
      catId: string | null;
      slot?: BankPreviousSlotId | null;
      paper?: string | null;
      subject?: string;
      saved?: boolean;
    },
    mode: 'push' | 'replace' = 'push'
  ) => {
    const path = buildAppPath('previous_year', {
      segmentId: next.catId || undefined,
      prevSlot: next.slot || undefined,
      paperName: next.paper || undefined,
      subjectFilter: next.subject || 'all',
      savedOnly: next.saved,
    });
    const state = {
      route: 'previous_year',
      segmentId: next.catId || undefined,
      prevSlot: next.slot || undefined,
      paperName: next.paper || undefined,
    };
    if (mode === 'push') pushAppUrl(path, state);
    else replaceAppUrl(path, state);
  };

  const syncReadingUrl = (nextSeg: string, nextSaved: boolean) => {
    replaceAppUrl(
      buildAppPath(modeType, {
        segmentId: nextSeg,
        savedOnly: nextSaved,
      }),
      { route: modeType, segmentId: nextSeg, savedOnly: nextSaved }
    );
  };

  useEffect(() => {
    setVisibleCount(50);
  }, [modeType, readingSegFilter, bookmarkedOnly, search, prevCategoryId, prevBankSlot, prevPaperFilter, prevSubjectFilter]);

  useEffect(() => {
    if (prevOnly) {
      void ensureSeedScope('previous', { fastMode: true });
      const parsed =
        typeof window !== 'undefined'
          ? parseAppLocation(window.location.pathname, window.location.search)
          : null;
      if (parsed && parsed.route === 'previous_year') {
        const nextCat = parsed.segmentId || (readingSegFilter !== 'all' ? readingSegFilter : null);
        const validSlot =
          parsed.prevSlot && BANK_PREVIOUS_SLOTS.some((s) => s.id === parsed.prevSlot)
            ? (parsed.prevSlot as BankPreviousSlotId)
            : null;
        setPrevCategoryId(nextCat);
        setPrevBankSlot(validSlot);
        setPrevPaperFilter(parsed.paperName || null);
        setPrevSubjectFilter(parsed.subjectFilter || 'all');
        setBookmarkedOnly(Boolean(parsed.savedOnly));
      } else {
        const nextCat = readingSegFilter !== 'all' ? readingSegFilter : null;
        setPrevCategoryId(nextCat);
        setPrevBankSlot(null);
        setPrevPaperFilter(null);
        setPrevSubjectFilter('all');
        setBookmarkedOnly(false);
      }
      setPaperSearch('');
      setSearch('');
    }
  }, [prevOnly, modeType, readingSegFilter, ensureSeedScope]);

  // Browser Back/Forward sync across Previous-Year categories, bank slots, papers & filters
  useEffect(() => {
    const onPopState = () => {
      const parsed = parseAppLocation(window.location.pathname, window.location.search);
      if (prevOnly && parsed.route === 'previous_year') {
        const validSlot =
          parsed.prevSlot && BANK_PREVIOUS_SLOTS.some((s) => s.id === parsed.prevSlot)
            ? (parsed.prevSlot as BankPreviousSlotId)
            : null;
        setPrevCategoryId(parsed.segmentId || null);
        setPrevBankSlot(validSlot);
        setPrevPaperFilter(parsed.paperName || null);
        setPrevSubjectFilter(parsed.subjectFilter || 'all');
        setBookmarkedOnly(Boolean(parsed.savedOnly));
        setPaperSearch('');
        setSearch('');
      } else if (!prevOnly && (parsed.route === 'reading' || parsed.route === 'latest_questions')) {
        setReadingSegFilter(parsed.segmentId || 'all');
        setBookmarkedOnly(Boolean(parsed.savedOnly));
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [prevOnly, setReadingSegFilter]);

  const allPreviousQuestions = useMemo(() => {
    if (!prevOnly) return [];
    return questions
      .filter((q) => q.publicationStatus !== 'draft' && isPreviousYearQuestion(q))
      .slice()
      .sort((a, b) => Number(b.examYear || 0) - Number(a.examYear || 0));
  }, [questions, prevOnly]);

  // Build category cards for Previous Year mode (exam categories)
  const previousCategories = useMemo(() => {
    if (!prevOnly) return [];
    const grouped = new Map<string, Question[]>();
    for (const q of allPreviousQuestions) {
      const cid = getPreviousCategoryId(q);
      const arr = grouped.get(cid) || [];
      arr.push(q);
      grouped.set(cid, arr);
    }

    const primaryHeadSegment: ExamSegment = {
      id: 'seg-primary-head',
      slug: 'previous-primary-head-teacher',
      nameBn: 'প্রাইমারি প্রধান শিক্ষক নিয়োগ পরীক্ষার বিগত প্রশ্ন',
      nameEn: 'Previous Primary Head Teacher Questions',
      descriptionBn:
        'প্রাথমিক বিদ্যালয় প্রধান শিক্ষক নিয়োগ পরীক্ষার বিগত সালের সকল প্রশ্ন ও নির্ভুল ব্যাখ্যাসহ সমাধান (২০১২ ও ২০০৯)।',
      descriptionEn:
        'All previous-year Primary Head Teacher recruitment exam papers with accurate explanations (2012 & 2009).',
      icon: 'BookOpen',
      color: 'emerald',
      order: 2,
      enabled: true,
      defaultDurationMinutes: 80,
      defaultNegativeMark: 0.25,
      defaultPassMarks: 50,
    };

    const nonPrevSegments = segments.filter((seg) => seg.id !== 'seg-previous');
    const bcsSeg = nonPrevSegments.find((seg) => seg.id === 'seg-bcs');
    const otherSegs = nonPrevSegments.filter((seg) => seg.id !== 'seg-bcs');
    const orderedSegments = [
      ...(bcsSeg ? [bcsSeg] : []),
      primaryHeadSegment,
      ...otherSegs,
    ];

    return orderedSegments.map((seg) => {
      const catQs = grouped.get(seg.id) || [];
      const papersMap = new Map<string, { name: string; count: number; latestYear: number }>();
      for (const q of catQs) {
        const name = (q.sourceName || '').trim() || bn('অন্যান্য প্রশ্নপত্র', 'Other Papers');
        const yr = Number(q.examYear || 0);
        const existing = papersMap.get(name);
        if (existing) {
          existing.count += 1;
          if (yr > existing.latestYear) existing.latestYear = yr;
        } else {
          papersMap.set(name, { name, count: 1, latestYear: yr });
        }
      }
      const papers = Array.from(papersMap.values()).sort((a, b) => {
        if (seg.id === 'seg-primary-head') {
          return (
            b.latestYear - a.latestYear ||
            getHmPaperOrder(a.name) - getHmPaperOrder(b.name) ||
            b.count - a.count
          );
        }
        if (seg.id === 'seg-ntrca') {
          const orderA = getNtrcaPaperOrder(a.name);
          const orderB = getNtrcaPaperOrder(b.name);
          if (orderA < 999 && orderB < 999) {
            return orderA - orderB;
          }
          return b.latestYear - a.latestYear || orderA - orderB || b.count - a.count;
        }
        const bcsDiff = getBcsSortScore(b.name) - getBcsSortScore(a.name);
        if (bcsDiff !== 0) return bcsDiff;
        return b.latestYear - a.latestYear || b.count - a.count;
      });
      return {
        segment: seg,
        questions: catQs,
        count: catQs.length,
        papers,
      };
    });
  }, [prevOnly, allPreviousQuestions, segments, bn]);

  const bcsRange = useMemo(() => {
    const bcsCat = previousCategories.find((c) => c.segment.id === 'seg-bcs');
    const nums = (bcsCat?.papers || [])
      .map((p) => extractBcsNumber(p.name))
      .filter((n): n is number => n !== null);
    const min = nums.length ? Math.min(...nums) : 10;
    const max = nums.length ? Math.max(...nums) : 50;
    return { min, max };
  }, [previousCategories]);

  const getPrevCategoryLabel = (segId: string, nameBn: string, nameEn: string) => {
    if (segId === 'seg-bcs') {
      return bn(
        `${toBnDigits(bcsRange.min)} থেকে ${toBnDigits(bcsRange.max)} তম বিসিএস`,
        `${toEnOrdinal(bcsRange.min)} to ${toEnOrdinal(bcsRange.max)} BCS`
      );
    }
    if (segId === 'seg-primary-head') {
      return bn(
        'প্রাইমারি প্রধান শিক্ষক নিয়োগ পরীক্ষার বিগত প্রশ্ন',
        'Previous Primary Head Teacher Questions'
      );
    }
    return bn(nameBn, nameEn);
  };

  const activePrevCategory = useMemo(() => {
    if (!prevOnly || !prevCategoryId) return null;
    return previousCategories.find((c) => c.segment.id === prevCategoryId) || null;
  }, [prevOnly, prevCategoryId, previousCategories]);

  const activeCategorySubjects = useMemo(() => {
    if (!prevOnly || !activePrevCategory || !prevPaperFilter) return [];
    const byPaper = activePrevCategory.questions.filter(
      (q) => (q.sourceName || '').trim() === prevPaperFilter
    );
    const subjCounts = new Map<string, number>();
    for (const q of byPaper) {
      const s = (q.subject || '').trim();
      if (s) subjCounts.set(s, (subjCounts.get(s) || 0) + 1);
    }
    return Array.from(subjCounts.entries()).map(([name, count]) => ({ name, count }));
  }, [prevOnly, activePrevCategory, prevPaperFilter]);

  const list = useMemo(() => {
    const ql = search.trim().toLowerCase();
    if (prevOnly) {
      if (!activePrevCategory || !prevPaperFilter) return [];
      const pool = activePrevCategory.questions.filter(
        (q) => (q.sourceName || '').trim() === prevPaperFilter
      );
      return pool.filter((q) => {
        if (prevSubjectFilter !== 'all' && (q.subject || '').trim() !== prevSubjectFilter) return false;
        if (bookmarkedOnly && !profile.bookmarkedIds.includes(q.id)) return false;
        if (
          ql &&
          !`${q.question} ${q.sourceName || ''} ${q.subject || ''} ${q.explanation || ''}`
            .toLowerCase()
            .includes(ql)
        ) {
          return false;
        }
        return true;
      });
    }

    const base = questions.filter((q) => q.publicationStatus !== 'draft' && !isPreviousYearQuestion(q));
    return base.filter((q) => {
      if (readingSegFilter !== 'all' && q.segmentId !== readingSegFilter) return false;
      if (bookmarkedOnly && !profile.bookmarkedIds.includes(q.id)) return false;
      if (ql && !`${q.question} ${q.sourceName || ''}`.toLowerCase().includes(ql)) return false;
      return true;
    });
  }, [
    questions,
    prevOnly,
    activePrevCategory,
    prevPaperFilter,
    prevSubjectFilter,
    readingSegFilter,
    bookmarkedOnly,
    profile.bookmarkedIds,
    search,
  ]);

  const handleToggleExp = (qId: string) => {
    const cur = expandedMap[qId] !== undefined ? expandedMap[qId] : showAllExp;
    setExpandedMap((prev) => ({ ...prev, [qId]: !cur }));
    if (!cur) markStudied(qId);
  };

  const handleStartPreviousPaperExam = (paperName: string) => {
    if (!activePrevCategory) return;
    const paperQs = activePrevCategory.questions.filter(
      (q) => (q.sourceName || '').trim() === paperName
    );
    if (paperQs.length === 0) return;
    const seg = activePrevCategory.segment;
    const totalQuestions = paperQs.length;
    const totalMarks = totalQuestions;
    const durationMinutes =
      seg.id === 'seg-primary-head'
        ? 80
        : totalQuestions >= 200
          ? 120
          : totalQuestions >= 100
            ? 60
            : Math.max(30, Math.ceil(totalQuestions * 0.6));
    const negativeMarkPerWrong = seg.defaultNegativeMark ?? 0.5;
    const passingMarks = Math.max(1, Math.round(totalMarks * 0.5));
    const is50th = paperName.includes('৫০তম বিসিএস');
    const bcsMatch = toEnDigits(paperName).match(/^(\d+)/);
    const firstIdPrefix = (paperQs[0]?.id || '').replace(/-q-\d+$/, '');
    const paperSlug =
      (seg.id === 'seg-primary-head' || seg.id === 'seg-ntrca' || seg.id === 'seg-bank') && firstIdPrefix
        ? firstIdPrefix
        : bcsMatch
          ? `bcs-${bcsMatch[1]}-${paperName.length}-${totalQuestions}`
          : `paper-${paperName.length}-${totalQuestions}`;

    const prevExam: Exam = {
      id: is50th ? 'exam-previous-50th-bcs' : `exam-previous-${seg.id}-${paperSlug}`,
      titleBn: is50th ? `৫০তম বিসিএস (${toBnDigits(totalQuestions)} প্রশ্ন)` : `${paperName} (${toBnDigits(totalQuestions)} প্রশ্ন)`,
      titleEn: is50th ? `50th BCS Preliminary (${totalQuestions} Questions)` : `${paperName} (${totalQuestions} Questions)`,
      segmentId: seg.id,
      questionIds: paperQs.map((q) => q.id),
      totalQuestions,
      totalMarks,
      marksDistribution: String(totalMarks),
      durationMinutes,
      negativeMarkPerWrong,
      passingMarks,
      randomQuestionOrder: false,
      randomOptionOrder: false,
      maxAttempts: 20,
      instructionsBn: `${paperName}-এর মোট ${toBnDigits(totalQuestions)}টি প্রশ্ন নিয়ে পরীক্ষা। প্রতিটি সঠিক উত্তরের জন্য ১ নম্বর এবং প্রতিটি ভুল উত্তরের জন্য ${toBnDigits(negativeMarkPerWrong)} নম্বর কাটা যাবে। সময় ${toBnDigits(durationMinutes)} মিনিট (পাস মার্ক ৫০%)।`,
      instructionsEn: `Full exam on ${paperName} with ${totalQuestions} questions. 1 mark per correct answer and ${negativeMarkPerWrong} deducted per wrong answer. Duration: ${durationMinutes} minutes (50% pass mark).`,
      status: 'practice',
      featured: false,
    };

    openExamInstructions(prevExam);
  };

  // --- PREVIOUS YEAR: STEP 1 (CATEGORY DIRECTORY FIRST) ---
  if (prevOnly && prevCategoryId === null) {
    return (
      <div className="my-5 space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <button
            type="button"
            onClick={goBack}
            className="px-3.5 py-2 rounded-xl bg-[#10452f] border border-[#1e5c42]/60 text-sm font-semibold text-slate-100 hover:border-indigo-500"
          >
            ← {bn('পূর্বের পেজে ফিরে যান', 'Back')}
          </button>
        </div>

        <section className="rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-[#0d3e2a] via-[#114c34] to-[#0b3624] border border-[#1e5c42]/60">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
            <FolderArchive className="w-4 h-4" />
            <span>{bn('বিগত বছরের প্রশ্ন ও সমাধান', 'Previous Year Questions')}</span>
          </div>
          <h1 className="text-2xl font-extrabold text-white mt-1">
            {bn('সকল পরীক্ষার ক্যাটেগরি নির্বাচন করুন', 'Select Previous Question Category')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1.5 max-w-2xl">
            {bn(
              `ক্যাটেগরি বেছে নিন এবং তার ভেতরে থাকা বিগত পরীক্ষার প্রশ্নপত্রে (যেমন: ${toBnDigits(bcsRange.min)} থেকে ${toBnDigits(bcsRange.max)} তম বিসিএস → ${toBnDigits(bcsRange.max)}তম বিসিএস) প্রবেশ করুন।`,
              `Choose a category to browse exam papers inside it (e.g., ${toEnOrdinal(bcsRange.min)} to ${toEnOrdinal(bcsRange.max)} BCS → ${toEnOrdinal(bcsRange.max)} BCS).`
            )}
          </p>
        </section>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {previousCategories.map(({ segment, count, papers }) => {
            const isBcsCat = segment.id === 'seg-bcs';
            const hasLatestBcs =
              isBcsCat && papers.some((p) => extractBcsNumber(p.name) === bcsRange.max);
            const topPaper = papers[0];
            const catTitle = getPrevCategoryLabel(segment.id, segment.nameBn, segment.nameEn);
            return (
              <button
                key={segment.id}
                type="button"
                onClick={() => {
                  setPrevCategoryId(segment.id);
                  setPrevBankSlot(null);
                  setPrevPaperFilter(null);
                  setPrevSubjectFilter('all');
                  setPaperSearch('');
                  setSearch('');
                  syncPrevUrl({ catId: segment.id }, 'push');
                }}
                className={`group text-left rounded-2xl p-4 sm:p-5 border transition-all flex flex-col justify-between gap-3 active:scale-[0.99] ${
                  hasLatestBcs
                    ? 'bg-[#0e432d] border-amber-400/50 hover:border-amber-300 shadow-lg shadow-emerald-950/50'
                    : 'bg-[#0b3624] border-[#174a35]/85 hover:border-emerald-400/50 hover:bg-[#0e402b]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-emerald-300 truncate">
                      {segment.id === 'seg-bcs'
                        ? 'Previous BCS Questions'
                        : segment.id === 'seg-primary-head'
                          ? 'Previous Primary Head Teacher Questions'
                          : segment.nameEn}
                    </span>
                    {hasLatestBcs && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-400/50 text-[10px] font-extrabold text-amber-200 shrink-0">
                        <Sparkles className="w-3 h-3" />
                        {bn(`${toBnDigits(bcsRange.max)}তম বিসিএস`, `${toEnOrdinal(bcsRange.max)} BCS`)}
                      </span>
                    )}
                  </div>

                  <h2 className="text-base sm:text-lg font-extrabold text-white mt-1 group-hover:text-emerald-200 transition-colors">
                    {catTitle}
                  </h2>

                  {topPaper ? (
                    <p className="text-xs text-slate-300 mt-1.5 line-clamp-2">
                      {bn(
                        `ভেতরে রয়েছে: ${topPaper.name}${papers.length > 1 ? ` (+ আরও ${toBnDigits(papers.length - 1)}টি)` : ''}`,
                        `Includes: ${topPaper.name}${papers.length > 1 ? ` (+${papers.length - 1} more)` : ''}`
                      )}
                    </p>
                  ) : (
                    <p className="text-xs text-slate-400 mt-1.5 line-clamp-2">
                      {bn(segment.descriptionBn, segment.descriptionEn)}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[#174a35]/80 text-xs">
                  <span className="font-bold text-slate-200 tabular-nums inline-flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-emerald-400" />
                    {count > 0
                      ? bn(`${toBnDigits(papers.length)}টি প্রশ্নপত্র · ${toBnDigits(count)} প্রশ্ন`, `${papers.length} Paper · ${count} Qs`)
                      : bn('০টি প্রশ্ন', '0 Questions')}
                  </span>
                  <span className="font-bold text-amber-300 group-hover:text-white inline-flex items-center gap-1">
                    {bn('প্রবেশ করুন', 'Open')}
                    <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // --- PREVIOUS YEAR: STEP 2 (EXAM PAPER LIST INSIDE CATEGORY, e.g. ৫০তম বিসিএস / ব্যাংক পরীক্ষার স্লট) ---
  if (prevOnly && activePrevCategory && prevPaperFilter === null) {
    const catTitle = getPrevCategoryLabel(
      activePrevCategory.segment.id,
      activePrevCategory.segment.nameBn,
      activePrevCategory.segment.nameEn
    );
    const isBankCat = activePrevCategory.segment.id === 'seg-bank';
    const activeBankSlotConfig = isBankCat && prevBankSlot
      ? BANK_PREVIOUS_SLOTS.find((s) => s.id === prevBankSlot) || null
      : null;

    const displayedPapers =
      isBankCat && prevBankSlot
        ? activePrevCategory.papers.filter((p) => getBankPreviousSlotId(p.name) === prevBankSlot)
        : activePrevCategory.papers;
    const displayedQuestionCount = displayedPapers.reduce((acc, p) => acc + p.count, 0);

    const renderPaperCard = (paper: { name: string; count: number; latestYear: number }) => {
      const isLatestBcs =
        activePrevCategory.segment.id === 'seg-bcs' &&
        extractBcsNumber(paper.name) === bcsRange.max &&
        !/মেডিকেল|ডেন্টাল|বাতিলকৃত/i.test(paper.name);
      const is50th = paper.name.includes('৫০তম বিসিএস');
      const estMinutes =
        activePrevCategory.segment.id === 'seg-primary-head'
          ? 80
          : paper.count >= 200
            ? 120
            : paper.count >= 100
              ? 60
              : Math.max(30, Math.ceil(paper.count * 0.6));
      const negMark = activePrevCategory.segment.defaultNegativeMark ?? 0.5;
      return (
        <div
          key={paper.name}
          className={`rounded-2xl p-5 border flex flex-col justify-between gap-4 transition-all ${
            isLatestBcs
              ? 'bg-[#0e432d] border-amber-400/55 shadow-lg shadow-emerald-950/50'
              : 'bg-[#0b3624] border-[#174a35]/85'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-amber-300">
                {paper.latestYear > 0
                  ? bn(`পরীক্ষার সাল: ${toBnDigits(paper.latestYear)}`, `Year: ${paper.latestYear}`)
                  : bn('বিগত প্রশ্নপত্র', 'Past Paper')}
              </span>
              {isLatestBcs && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-400/50 text-[10px] font-extrabold text-amber-200">
                  <Sparkles className="w-3 h-3" />
                  {bn('নতুন যুক্ত', 'Featured')}
                </span>
              )}
            </div>

            <h2 className="text-xl font-extrabold text-white mt-1.5">
              {is50th ? bn('৫০তম বিসিএস', '50th BCS') : paper.name}
            </h2>
            <p className="text-xs text-slate-300 mt-1">{paper.name}</p>

            <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold text-slate-200 tabular-nums">
              <span className="px-2.5 py-1 rounded-lg bg-[#062317] border border-[#174a35]">
                {bn(`${toBnDigits(paper.count)}টি প্রশ্ন`, `${paper.count} Questions`)}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-[#062317] border border-[#174a35]">
                {bn(`সময়: ${toBnDigits(estMinutes)} মি.`, `${estMinutes} Min`)}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-[#062317] border border-[#174a35] text-rose-300">
                {bn(`নেগেটিভ: -${toBnDigits(negMark)}`, `Negative: -${negMark}`)}
              </span>
            </div>
          </div>

          <div className="pt-3 border-t border-[#174a35]/80 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleStartPreviousPaperExam(paper.name)}
              className="w-full py-2.5 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
            >
              <Play className="w-4 h-4 fill-white shrink-0" />
              <span>{bn('পরীক্ষা দিন', 'Take Exam')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPrevPaperFilter(paper.name);
                setPrevSubjectFilter('all');
                setSearch('');
                setVisibleCount(50);
                syncPrevUrl(
                  { catId: prevCategoryId, slot: prevBankSlot, paper: paper.name },
                  'push'
                );
              }}
              className="w-full py-2.5 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>{bn('উত্তরসহ প্রশ্ন পড়ুন', 'Read with Answers')}</span>
            </button>
          </div>
        </div>
      );
    };

    return (
      <div className="my-5 space-y-5">
        <div className="flex items-center gap-2 flex-wrap">
          {activeBankSlotConfig ? (
            <button
              type="button"
              onClick={() => {
                setPrevBankSlot(null);
                setPaperSearch('');
                syncPrevUrl({ catId: prevCategoryId, slot: null }, 'push');
              }}
              className="px-3.5 py-2 rounded-xl bg-[#10452f] border border-[#1e5c42]/60 text-sm font-semibold text-slate-100 hover:border-indigo-500 inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{catTitle}</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setPrevCategoryId(null);
              setPrevBankSlot(null);
              setPrevPaperFilter(null);
              setPrevSubjectFilter('all');
              setPaperSearch('');
              setReadingSegFilter('all');
              setSearch('');
              syncPrevUrl({ catId: null }, 'push');
            }}
            className="px-3.5 py-2 rounded-xl bg-[#10452f] border border-[#1e5c42]/60 text-sm font-semibold text-slate-100 hover:border-indigo-500 inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{bn('সকল ক্যাটেগরি', 'All Categories')}</span>
          </button>
          <button
            type="button"
            onClick={goBack}
            className="px-3.5 py-2 rounded-xl bg-[#0b3624] border border-[#1e5c42]/60 text-xs font-semibold text-slate-300 hover:text-white"
          >
            {bn('হোমে যান', 'Home')}
          </button>
        </div>

        <section className="rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-[#0d3e2a] via-[#114c34] to-[#0b3624] border border-[#1e5c42]/60">
          <div className="text-xs font-bold text-amber-300">
            {activeBankSlotConfig
              ? `${bn('বিগত প্রশ্ন', 'Previous Questions')} › ${catTitle}`
              : bn('বিগত প্রশ্ন › ক্যাটেগরি', 'Previous Questions › Category')}
          </div>
          <h1 className="text-2xl font-extrabold text-white mt-1">
            {activeBankSlotConfig ? bn(activeBankSlotConfig.titleBn, activeBankSlotConfig.titleEn) : catTitle}{' '}
            <span className="text-base font-bold text-amber-300 tabular-nums">
              ({bn(
                `${toBnDigits(displayedPapers.length)}টি প্রশ্নপত্র · ${toBnDigits(displayedQuestionCount)} প্রশ্ন`,
                `${displayedPapers.length} Papers · ${displayedQuestionCount} Qs`
              )})
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1.5">
            {isBankCat && !activeBankSlotConfig
              ? bn(
                  'ব্যাংক পরীক্ষার পদ অনুযায়ী নিচের যেকোনো একটি বাটনে প্রবেশ করুন — কম্বাইন্ড ব্যাংক সিনিয়র অফিসার, অফিসার জেনারেল, ক্যাশ অথবা রুরাল ক্রেডিট।',
                  'Select a Combined Bank exam category below — Senior Officer, Officer General, Cash, or Rural Credit.'
                )
              : bn(
                  'প্রশ্নপত্রে প্রবেশের পূর্বে আপনার পছন্দের পদ্ধতি বেছে নিন — পরীক্ষা দিন অথবা উত্তরসহ প্রশ্ন পড়ুন।',
                  'Choose how you want to practice this paper — Take Exam or Read with Answers.'
                )}
          </p>
        </section>

        {isBankCat && !activeBankSlotConfig ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {BANK_PREVIOUS_SLOTS.map((slot) => {
                const slotPapers = activePrevCategory.papers.filter(
                  (p) => getBankPreviousSlotId(p.name) === slot.id
                );
                const slotQuestionCount = slotPapers.reduce((acc, p) => acc + p.count, 0);
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => {
                      setPrevBankSlot(slot.id);
                      setPaperSearch('');
                      syncPrevUrl({ catId: prevCategoryId, slot: slot.id }, 'push');
                    }}
                    className={`group text-left rounded-2xl p-5 border transition-all flex flex-col justify-between gap-4 active:scale-[0.99] ${
                      slotPapers.length > 0
                        ? 'bg-[#0e432d] border-amber-400/50 hover:border-amber-300 shadow-lg shadow-emerald-950/50'
                        : 'bg-[#0b3624] border-[#174a35]/85 hover:border-emerald-400/50 hover:bg-[#0e402b]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-emerald-300 truncate">
                          {slot.titleEn}
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold shrink-0 border ${
                            slotPapers.length > 0
                              ? 'bg-amber-400/20 border-amber-400/50 text-amber-200'
                              : 'bg-[#062317] border-[#174a35] text-slate-300'
                          }`}
                        >
                          {slotPapers.length > 0
                            ? bn(`${toBnDigits(slotPapers.length)}টি প্রশ্নপত্র`, `${slotPapers.length} Papers`)
                            : !seedStatus.previousLoaded && slot.id === 'senior-officer'
                              ? bn('লোড হচ্ছে...', 'Loading...')
                              : bn('প্রস্তুত হচ্ছে', 'Coming Soon')}
                        </span>
                      </div>

                      <h2 className="text-lg sm:text-xl font-extrabold text-white mt-1.5 group-hover:text-emerald-200 transition-colors">
                        {bn(slot.titleBn, slot.titleEn)}
                      </h2>
                      <p className="text-xs text-slate-300 mt-1.5 line-clamp-2">
                        {bn(slot.subtitleBn, slot.subtitleEn)}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-[#174a35]/80 text-xs">
                      <span className="font-bold text-slate-200 tabular-nums inline-flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-emerald-400" />
                        {slotQuestionCount > 0
                          ? bn(
                              `${toBnDigits(slotPapers.length)}টি প্রশ্নপত্র · ${toBnDigits(slotQuestionCount)} প্রশ্ন`,
                              `${slotPapers.length} Papers · ${slotQuestionCount} Qs`
                            )
                          : !seedStatus.previousLoaded && slot.id === 'senior-officer'
                            ? bn('প্রশ্নপত্র লোড হচ্ছে...', 'Loading papers...')
                            : bn('০টি প্রশ্নপত্র', '0 Papers')}
                      </span>
                      <span className="font-bold text-amber-300 group-hover:text-white inline-flex items-center gap-1">
                        {bn('প্রবেশ করুন', 'Open')}
                        <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <>
            {displayedPapers.length > 6 && (
              <div>
                <input
                  type="search"
                  value={paperSearch}
                  onChange={(e) => setPaperSearch(e.target.value)}
                  placeholder={
                    activePrevCategory.segment.id === 'seg-primary-head'
                      ? bn(
                          'প্রশ্নপত্র খুঁজুন (যেমন: ২০১২, ২০০৯, নাগলিঙ্গম, গোলাপ, পদ্ম)...',
                          'Search paper (e.g. 2012, 2009, Golap, Padma)...'
                        )
                      : activePrevCategory.segment.id === 'seg-ntrca'
                        ? bn(
                            'প্রশ্নপত্র খুঁজুন (যেমন: ১৮তম, ১৭তম, কলেজ, স্কুল, ২০২৩)...',
                            'Search NTRCA paper (e.g. 18th, 17th, College, School, 2023)...'
                          )
                        : activePrevCategory.segment.id === 'seg-bank'
                          ? bn(
                              'প্রশ্নপত্র খুঁজুন (যেমন: ২০২৫, ২০২৪, ২০২৬, সিনিয়র অফিসার)...',
                              'Search Bank paper (e.g. 2025, 2024, 2026, Senior Officer)...'
                            )
                          : bn(
                              `বিসিএস প্রশ্নপত্র খুঁজুন (যেমন: ${toBnDigits(bcsRange.max)}তম, ৪৫তম, ৩৮তম, মেডিকেল, ১০ম)...`,
                              `Search BCS paper (e.g. ${toEnOrdinal(bcsRange.max)}, 45th, 38th, Medical, 10th)...`
                            )
                  }
                  className="w-full sm:w-96 px-4 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white placeholder:text-slate-400"
                />
              </div>
            )}

            {displayedPapers.length === 0 ? (
              <div className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-8 text-center">
                <p className="text-sm text-slate-300">
                  {!seedStatus.previousLoaded
                    ? bn(
                        'বিগত বছরের প্রশ্নপত্র লোড হচ্ছে, অনুগ্রহ করে কয়েক মুহূর্ত অপেক্ষা করুন...',
                        'Loading previous-year exam papers, please wait a moment...'
                      )
                    : activeBankSlotConfig
                      ? bn(
                          `${activeBankSlotConfig.titleBn} বিভাগে এখনো কোনো বিগত প্রশ্নপত্র যুক্ত করা হয়নি। খুব শীঘ্রই প্রশ্নপত্র যুক্ত করা হবে।`,
                          `No past-year paper has been added under ${activeBankSlotConfig.titleEn} yet. Papers will be added soon.`
                        )
                      : bn(
                          `এই ক্যাটেগরিতে এখনো কোনো বিগত বছরের প্রশ্ন যুক্ত করা হয়নি। ${toBnDigits(bcsRange.min)} থেকে ${toBnDigits(bcsRange.max)} তম বিসিএসের সকল প্রশ্ন ওই বিসিএস ক্যাটেগরিতে রয়েছে।`,
                          `No past-year paper has been added to this category yet. All ${toEnOrdinal(bcsRange.min)} to ${toEnOrdinal(bcsRange.max)} BCS papers are available in that BCS category.`
                        )}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {displayedPapers
                  .filter((paper) => {
                    const q = paperSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      paper.name.toLowerCase().includes(q) ||
                      toEnDigits(paper.name).toLowerCase().includes(q) ||
                      String(paper.latestYear).includes(toEnDigits(q))
                    );
                  })
                  .map((paper) => renderPaperCard(paper))}
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  const activeCategoryLabel = activePrevCategory
    ? getPrevCategoryLabel(
        activePrevCategory.segment.id,
        activePrevCategory.segment.nameBn,
        activePrevCategory.segment.nameEn
      )
    : bn('বিগত প্রশ্ন', 'Previous Year');

  const activeBankSlotLabel =
    activePrevCategory?.segment.id === 'seg-bank' && prevBankSlot
      ? (() => {
          const found = BANK_PREVIOUS_SLOTS.find((s) => s.id === prevBankSlot);
          return found ? bn(found.titleBn, found.titleEn) : null;
        })()
      : null;

  const activeCategoryTitle = prevOnly
    ? prevPaperFilter?.includes('৫০তম বিসিএস')
      ? bn('৫০তম বিসিএস', '50th BCS')
      : prevPaperFilter || activeBankSlotLabel || activeCategoryLabel
    : bn('সিরিয়াল প্রশ্ন অধ্যয়ন', 'Serial Question Study');

  return (
    <div className="my-5 space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => {
            if (prevOnly) {
              setPrevPaperFilter(null);
              setPrevSubjectFilter('all');
              setSearch('');
              syncPrevUrl({ catId: prevCategoryId, slot: prevBankSlot, paper: null }, 'push');
            } else {
              goBack();
            }
          }}
          className="px-3.5 py-2 rounded-xl bg-[#10452f] border border-[#1e5c42]/60 text-sm font-semibold text-slate-100 hover:border-indigo-500 inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{prevOnly ? (activeBankSlotLabel || activeCategoryLabel) : bn('পূর্বের পেজে ফিরে যান', 'Back')}</span>
        </button>

        {prevOnly && (
          <button
            type="button"
            onClick={() => {
              setPrevCategoryId(null);
              setPrevBankSlot(null);
              setPrevPaperFilter(null);
              setPrevSubjectFilter('all');
              setPaperSearch('');
              setReadingSegFilter('all');
              setSearch('');
              syncPrevUrl({ catId: null }, 'push');
            }}
            className="px-3.5 py-2 rounded-xl bg-[#0b3624] border border-[#1e5c42]/60 text-xs font-semibold text-slate-300 hover:text-white"
          >
            {bn('সকল ক্যাটেগরি', 'All Categories')}
          </button>
        )}
      </div>

      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <div className="text-xs font-bold text-emerald-400">
            {prevOnly
              ? `${bn('বিগত প্রশ্ন', 'Previous Year')} › ${activeCategoryLabel}${activeBankSlotLabel ? ` › ${activeBankSlotLabel}` : ''}${prevPaperFilter ? ` › ${prevPaperFilter}` : ''}`
              : bn('রিডিং মোড', 'Reading Mode')}
          </div>
          <h1 className="text-2xl font-extrabold text-white mt-0.5">
            {activeCategoryTitle}{' '}
            <span className="text-base font-bold text-amber-300 tabular-nums">
              ({bn(toBnDigits(list.length), String(list.length))})
            </span>
          </h1>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {prevOnly && prevPaperFilter && (
            <button
              type="button"
              onClick={() => handleStartPreviousPaperExam(prevPaperFilter)}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-white" />
              <span>{bn('পরীক্ষা দিন', 'Take Exam')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowAllExp((v) => !v);
              setExpandedMap({});
            }}
            className="px-3.5 py-2 rounded-xl bg-[#10452f] border border-[#1e5c42]/60 text-xs font-bold text-slate-100 hover:border-indigo-500"
          >
            {showAllExp ? bn('সব ব্যাখ্যা লুকান', 'Hide All') : bn('সব ব্যাখ্যা দেখুন', 'Show All')}
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-3.5 grid grid-cols-1 md:grid-cols-[2fr_2fr_auto] gap-2.5">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={bn('প্রশ্ন, বিষয় বা ব্যাখ্যা দিয়ে খুঁজুন...', 'Search question, subject, or explanation...')}
          className="px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
        />

        {prevOnly ? (
          <select
            value={prevSubjectFilter}
            onChange={(e) => {
              const nextSub = e.target.value;
              setPrevSubjectFilter(nextSub);
              syncPrevUrl(
                {
                  catId: prevCategoryId,
                  slot: prevBankSlot,
                  paper: prevPaperFilter,
                  subject: nextSub,
                  saved: bookmarkedOnly,
                },
                'replace'
              );
            }}
            className="px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white focus:outline-none focus:border-indigo-500"
          >
            <option value="all">{bn('সকল বিষয়', 'All Subjects')}</option>
            {activeCategorySubjects.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name} ({bn(toBnDigits(s.count), String(s.count))})
              </option>
            ))}
          </select>
        ) : (
          <select
            value={readingSegFilter}
            onChange={(e) => {
              const nextSeg = e.target.value;
              setReadingSegFilter(nextSeg);
              syncReadingUrl(nextSeg, bookmarkedOnly);
            }}
            className="px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white focus:outline-none focus:border-indigo-500"
          >
            <option value="all">{bn('সকল পরীক্ষা', 'All Examinations')}</option>
            {segments.map((s) => (
              <option key={s.id} value={s.id}>
                {bn(s.nameBn, s.nameEn)}
              </option>
            ))}
          </select>
        )}

        <button
          type="button"
          onClick={() => {
            const nextSaved = !bookmarkedOnly;
            setBookmarkedOnly(nextSaved);
            if (prevOnly) {
              syncPrevUrl(
                {
                  catId: prevCategoryId,
                  slot: prevBankSlot,
                  paper: prevPaperFilter,
                  subject: prevSubjectFilter,
                  saved: nextSaved,
                },
                'replace'
              );
            } else {
              syncReadingUrl(readingSegFilter, nextSaved);
            }
          }}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold border transition-colors ${
            bookmarkedOnly
              ? 'bg-amber-500/20 border-amber-500/45 text-amber-200'
              : 'bg-[#10452f] border-[#1e5c42]/60 text-slate-200 hover:border-indigo-500'
          }`}
        >
          {bn('সংরক্ষিত', 'Saved')} ({profile.bookmarkedIds.length})
        </button>
      </div>

      {list.length === 0 ? (
        <div className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-8 text-center space-y-3">
          <div className="text-sm text-slate-300">
            {prevOnly && activePrevCategory && activePrevCategory.count === 0
              ? bn(
                  'এই ক্যাটেগরিতে এখনো কোনো বিগত বছরের প্রশ্ন যুক্ত করা হয়নি। ৫০তম বিসিএসের ২০০টি প্রশ্ন বিসিএস প্রস্তুতি ক্যাটেগরিতে রয়েছে।',
                  'No past-year paper has been added to this category yet. The 200 questions of 50th BCS are available under BCS Preparation.'
                )
              : bn('কোনো প্রশ্ন পাওয়া যায়নি।', 'No matching questions found.')}
          </div>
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
                className="px-5 py-2.5 rounded-xl bg-[#10452f] hover:bg-[#15573c] border border-indigo-500/40 text-xs font-bold text-indigo-200 transition-colors"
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
