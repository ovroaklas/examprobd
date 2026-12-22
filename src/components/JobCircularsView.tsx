import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  Briefcase,
  Building2,
  Calendar,
  Check,
  Clock,
  Copy,
  ExternalLink,
  FileCheck2,
  FileImage,
  FileText,
  GraduationCap,
  Landmark,
  Loader2,
  MapPin,
  Megaphone,
  Search,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getCircularDaysRemainingDhaka } from '../utils/jobCircularExpiry';
import { InlinePdfViewer } from './InlinePdfViewer';
import type {
  JobCircular,
  JobCircularCategory,
  JobCircularKind,
  JobCircularPosition,
} from '../types';

interface JobCircularRichDetail {
  sourceType: 'alljobs' | 'bdjobs' | 'stored';
  advertisementNo?: string;
  ageLimit?: string;
  jobNature?: string;
  jobLocation?: string;
  salaryRange?: string;
  vacancies?: string;
  publishedDate?: string;
  deadline?: string;
  educationRequirements?: string;
  experience?: string;
  skillsRequired?: string;
  additionalRequirements?: string;
  jobDescription?: string;
  otherBenefits?: string;
  applyInstruction?: string;
  applyEmail?: string;
  hardCopy?: string;
  walkInInterview?: string;
  directApplyUrl?: string;
  noticePdfUrl?: string;
  noticeImageUrl?: string;
  pdfIsScanned?: boolean;
  pdfPageCount?: number;
  applicationFee?: string;
  positions?: JobCircularPosition[];
  orgWebsite?: string;
  companyAddress?: string;
  jobSource?: string;
  organizationDetails?: string;
}

function bnToEnDigitsLocal(str: string): string {
  const map: Record<string, string> = {
    '০': '0',
    '১': '1',
    '২': '2',
    '৩': '3',
    '৪': '4',
    '৫': '5',
    '৬': '6',
    '৭': '7',
    '৮': '8',
    '৯': '9',
  };
  return str.replace(/[০-৯]/g, (ch) => map[ch] || ch);
}

function parseNumericVacancy(raw?: string): number | null {
  if (!raw) return null;
  const cleaned = bnToEnDigitsLocal(raw).replace(/,/g, '');
  const m = cleaned.match(/\d+/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) && n > 0 && n < 1000000 ? n : null;
}

function isLikelyPdfUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    return /\.pdf$/i.test(new URL(raw).pathname);
  } catch {
    return /\.pdf(\?|$)/i.test(raw);
  }
}

function isTitleTranslationOnly(title: string, qual: string): boolean {
  const q = (qual || '').trim();
  if (!q) return true;
  if (q.toLowerCase() === (title || '').trim().toLowerCase()) return true;
  const hasEdu =
    /(স্নাতক|স্নাতকোত্তর|এইচএসসি|এসএসসি|ডিপ্লোমা|অষ্টম|জেএসসি|পিএইচডি|bachelor|master|hsc|ssc|diploma|degree|honours|honors|graduate|post\s*graduate|class\s*8|b\.?sc|m\.?sc|bba|mba|pass|পাস|উত্তীর্ণ|অভিজ্ঞতা|সমমান|স্বীকৃত|বিশ্ববিদ্যালয়|বোর্ড)/i.test(
      q
    );
  return !hasEdu && q.length <= 65 && /^[A-Za-z0-9\s(),/&.\-]+$/.test(q);
}

function safeHttpUrl(raw?: string | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // ignore invalid URL
  }
  return '';
}

function getDeadlineDaysLeft(deadline: string): number | null {
  return getCircularDaysRemainingDhaka(deadline);
}

function formatDhakaTimeLabel(isoStr: string, lang: 'bn' | 'en'): string {
  if (!isoStr) return '';
  try {
    const dt = new Date(isoStr);
    if (Number.isNaN(dt.getTime())) return '';
    return dt.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US', {
      timeZone: 'Asia/Dhaka',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const JobCircularsView: React.FC = () => {
  const { bn, lang, jobCirculars, jobSyncStatus, registerBackHandler } = useApp();

  const [kindFilter, setKindFilter] = useState<'all' | JobCircularKind>('all');
  const [category, setCategory] = useState<'all' | JobCircularCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'ongoing' | 'all'>('ongoing');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedCircular, setSelectedCircular] = useState<JobCircular | null>(null);
  const [detailData, setDetailData] = useState<JobCircularRichDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [copiedApplyLink, setCopiedApplyLink] = useState(false);
  const [noticeImgFailed, setNoticeImgFailed] = useState(false);
  const [positionQuery, setPositionQuery] = useState('');

  const detailCacheRef = useRef<Map<string, JobCircularRichDetail>>(new Map());
  const activeRequestIdRef = useRef(0);
  const copyTimerRef = useRef<number | null>(null);

  const closeDetailPage = useCallback(() => {
    activeRequestIdRef.current += 1;
    setSelectedCircular(null);
    setDetailData(null);
    setDetailLoading(false);
    setDetailError(null);
    setCopiedApplyLink(false);
    setNoticeImgFailed(false);
    setPositionQuery('');
  }, []);

  const openCircularDetail = useCallback(
    async (item: JobCircular) => {
      const reqId = activeRequestIdRef.current + 1;
      activeRequestIdRef.current = reqId;
      setSelectedCircular(item);
      setCopiedApplyLink(false);
      setNoticeImgFailed(false);
      setPositionQuery('');
      setDetailError(null);

      try {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch {
        window.scrollTo(0, 0);
      }

      const cached = detailCacheRef.current.get(item.id);
      if (cached) {
        setDetailData(cached);
        setDetailLoading(false);
        return;
      }

      setDetailData(null);
      setDetailLoading(true);

      try {
        const res = await fetch('/api/job-circulars/detail', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: item.id,
            title: item.title || '',
            organization: item.organization || '',
            deadline: item.deadline || '',
            vacancies: item.vacancies || '',
            qualification: item.qualification || '',
            applicationFee: item.applicationFee || '',
            salaryGrade: item.salaryGrade || '',
            circularKind: item.circularKind || 'govt',
            applyUrl: item.applyUrl || '',
            sourceUrl: item.sourceUrl || '',
            noticePdfUrl: item.noticePdfUrl || '',
            syncSourceId: item.syncSourceId || '',
          }),
        });
        const payload = (await res.json().catch(() => null)) as
          | { ok?: boolean; detail?: JobCircularRichDetail; error?: string }
          | null;

        if (activeRequestIdRef.current !== reqId) return;

        if (res.ok && payload?.ok && payload.detail) {
          detailCacheRef.current.set(item.id, payload.detail);
          setDetailData(payload.detail);
        } else {
          setDetailError(
            payload?.error ||
              bn(
                'মূল সাইট থেকে অতিরিক্ত তথ্য আনা যায়নি, সংরক্ষিত বিজ্ঞপ্তি ও সরাসরি আবেদন লিংক দেখানো হচ্ছে।',
                'Could not fetch extra details from source site; showing stored circular and application link.'
              )
          );
        }
      } catch {
        if (activeRequestIdRef.current !== reqId) return;
        setDetailError(
          bn(
            'মূল সাইট থেকে অতিরিক্ত তথ্য আনা যায়নি, সংরক্ষিত বিজ্ঞপ্তি ও সরাসরি আবেদন লিংক দেখানো হচ্ছে।',
            'Could not fetch extra details from source site; showing stored circular and application link.'
          )
        );
      } finally {
        if (activeRequestIdRef.current === reqId) {
          setDetailLoading(false);
        }
      }
    },
    [bn]
  );

  useEffect(() => {
    if (!selectedCircular) return;

    const unregister = registerBackHandler('circular-detail-page', () => {
      closeDetailPage();
      return true;
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeDetailPage();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      unregister();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedCircular, registerBackHandler, closeDetailPage]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyLink = async (urlToCopy: string) => {
    if (!urlToCopy) return;
    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopiedApplyLink(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedApplyLink(false);
      }, 2200);
    } catch {
      // clipboard fallback ignored cleanly
    }
  };

  const categoryTabs: Array<{ id: 'all' | JobCircularCategory; label: string }> = [
    { id: 'all', label: bn('সব বিভাগ', 'All Departments') },
    { id: 'bcs_psc', label: bn('বিসিএস ও পিএসসি', 'BCS & PSC') },
    { id: 'govt', label: bn('সরকারি মন্ত্রণালয়/অধিদপ্তর', 'Govt & Ministries') },
    { id: 'bank', label: bn('ব্যাংক নিয়োগ', 'Bank') },
    { id: 'teacher', label: bn('শিক্ষক নিবন্ধন ও প্রাইমারি', 'Teacher & Primary') },
    { id: 'defence', label: bn('প্রতিরক্ষা ও পুলিশ', 'Defence & Police') },
    { id: 'railway', label: bn('রেলওয়ে', 'Railway') },
    { id: 'other', label: bn('অন্যান্য', 'Other') },
  ];

  const getCategoryLabel = (cat: JobCircularCategory) => {
    const found = categoryTabs.find((t) => t.id === cat);
    return found ? found.label : bn('সরকারি', 'Govt');
  };

  const getKindLabel = (kind?: JobCircularKind) => {
    if (kind === 'private') return bn('বেসরকারি চাকরি', 'Private Job');
    if (kind === 'admit_card') return bn('প্রবেশপত্র', 'Admit Card');
    if (kind === 'notice') return bn('সাধারণ নোটিশ ও ফলাফল', 'Notice & Result');
    return bn('সরকারি চাকরি', 'Govt Job');
  };

  const kindCounts = useMemo(() => {
    const counts: Record<JobCircularKind, number> = {
      govt: 0,
      private: 0,
      admit_card: 0,
      notice: 0,
    };
    for (const item of jobCirculars) {
      const k: JobCircularKind = item.circularKind || 'govt';
      counts[k] = (counts[k] || 0) + 1;
    }
    return counts;
  }, [jobCirculars]);

  const categoryCards: Array<{
    id: JobCircularKind;
    title: string;
    subtitle: string;
    count: number;
    icon: React.FC<{ className?: string }>;
    cardClass: string;
    activeRingClass: string;
    iconWrapClass: string;
  }> = [
    {
      id: 'govt',
      title: bn('সরকারি চাকরি', 'Government Jobs'),
      subtitle: bn('মন্ত্রণালয়, বিসিএস, ব্যাংক ও অধিদপ্তর', 'Ministries, BCS, Bank & Govt Agencies'),
      count: kindCounts.govt,
      icon: Landmark,
      cardClass:
        'bg-gradient-to-br from-emerald-900/80 via-[#0d422d] to-[#082c1d] border-emerald-500/40 hover:border-emerald-400',
      activeRingClass: 'ring-2 ring-emerald-400 border-emerald-300 shadow-lg shadow-emerald-950/60',
      iconWrapClass: 'bg-emerald-500/25 border-emerald-400/40 text-emerald-200',
    },
    {
      id: 'private',
      title: bn('বেসরকারি চাকরি', 'Private Jobs'),
      subtitle: bn('কর্পোরেট, এনজিও ও অন্যান্য নিয়োগ', 'Corporate, NGO & Private Circulars'),
      count: kindCounts.private,
      icon: Briefcase,
      cardClass:
        'bg-gradient-to-br from-indigo-950/80 via-[#1b2c59] to-[#101c3a] border-indigo-400/40 hover:border-indigo-300',
      activeRingClass: 'ring-2 ring-indigo-400 border-indigo-300 shadow-lg shadow-indigo-950/60',
      iconWrapClass: 'bg-indigo-500/25 border-indigo-400/40 text-indigo-200',
    },
    {
      id: 'admit_card',
      title: bn('প্রবেশপত্র (Admit Card)', 'Admit Card'),
      subtitle: bn('অ্যাডমিট ডাউনলোড ও আসন বিন্যাস', 'Admit Download & Seat Plan'),
      count: kindCounts.admit_card,
      icon: FileCheck2,
      cardClass:
        'bg-gradient-to-br from-amber-950/75 via-[#4f320d] to-[#2e1c07] border-amber-400/40 hover:border-amber-300',
      activeRingClass: 'ring-2 ring-amber-400 border-amber-300 shadow-lg shadow-amber-950/60',
      iconWrapClass: 'bg-amber-500/25 border-amber-400/40 text-amber-200',
    },
    {
      id: 'notice',
      title: bn('সাধারণ নোটিশ ও ফলাফল', 'Notices & Results'),
      subtitle: bn('পরীক্ষার সময়সূচি, স্থগিত ও ফলাফল', 'Exam Dates, Notices & Results'),
      count: kindCounts.notice,
      icon: Megaphone,
      cardClass:
        'bg-gradient-to-br from-purple-950/80 via-[#3b1c5a] to-[#241038] border-purple-400/40 hover:border-purple-300',
      activeRingClass: 'ring-2 ring-purple-400 border-purple-300 shadow-lg shadow-purple-950/60',
      iconWrapClass: 'bg-purple-500/25 border-purple-400/40 text-purple-200',
    },
  ];

  const activeKindMeta = categoryCards.find((b) => b.id === kindFilter) || null;

  const ongoingCount = useMemo(
    () =>
      jobCirculars.filter((item) => {
        if (kindFilter !== 'all' && (item.circularKind || 'govt') !== kindFilter) return false;
        const diff = getDeadlineDaysLeft(item.deadline);
        return diff === null || diff >= 0;
      }).length,
    [jobCirculars, kindFilter]
  );

  const scopedCount = useMemo(
    () =>
      jobCirculars.filter((item) => {
        if (kindFilter !== 'all' && (item.circularKind || 'govt') !== kindFilter) return false;
        return true;
      }).length,
    [jobCirculars, kindFilter]
  );

  const filteredCirculars = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return jobCirculars.filter((item) => {
      if (kindFilter !== 'all' && (item.circularKind || 'govt') !== kindFilter) return false;
      if (category !== 'all' && item.category !== category) return false;
      const diff = getDeadlineDaysLeft(item.deadline);
      if (statusFilter === 'ongoing' && diff !== null && diff < 0) return false;
      if (!q) return true;
      const haystack = [
        item.title,
        item.organization,
        item.qualification,
        item.vacancies,
        item.salaryGrade,
        item.summary,
        item.sourceName,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [jobCirculars, kindFilter, category, statusFilter, searchQuery]);

  const formatDeadlineText = (item: JobCircular) => {
    const diff = getDeadlineDaysLeft(item.deadline);
    if (diff === null) return item.deadline;
    if (diff < 0) return `${item.deadline} · ${bn('সময় শেষ', 'Closed')}`;
    if (diff === 0) return `${item.deadline} · ${bn('আজ শেষ দিন', 'Closes Today')}`;
    if (diff <= 5) return `${item.deadline} · ${bn(`বাকি ${diff} দিন`, `${diff}d left`)}`;
    return `${item.deadline} · ${bn(`বাকি ${diff} দিন`, `${diff} days left`)}`;
  };

  const lastSyncLabel = formatDhakaTimeLabel(jobSyncStatus.lastSyncedAt, lang);

  // In-Page Detail View (Replaces List Directly Inside the Page — No Popup)
  if (selectedCircular) {
    const pageApplyUrl =
      safeHttpUrl(detailData?.directApplyUrl) ||
      safeHttpUrl(selectedCircular.applyUrl) ||
      safeHttpUrl(selectedCircular.sourceUrl);
    const pageNoticePdfUrl =
      safeHttpUrl(detailData?.noticePdfUrl) ||
      safeHttpUrl(selectedCircular.noticePdfUrl) ||
      (isLikelyPdfUrl(selectedCircular.sourceUrl) ? safeHttpUrl(selectedCircular.sourceUrl) : '') ||
      (isLikelyPdfUrl(selectedCircular.applyUrl) ? safeHttpUrl(selectedCircular.applyUrl) : '');
    const pageNoticeImageUrl = safeHttpUrl(detailData?.noticeImageUrl);
    const pageSourceUrl = safeHttpUrl(selectedCircular.sourceUrl);
    const pageOrgWebsite = safeHttpUrl(detailData?.orgWebsite);
    const pageVacancies = detailData?.vacancies || selectedCircular.vacancies || '';
    const pagePublishedDate = detailData?.publishedDate || selectedCircular.startDate || '';
    const pageSalary = detailData?.salaryRange || selectedCircular.salaryGrade || '';
    const pageFee = selectedCircular.applicationFee || detailData?.applicationFee || '';
    const rawQual = detailData?.educationRequirements || selectedCircular.qualification || '';
    const pageEducation = isTitleTranslationOnly(selectedCircular.title, rawQual) ? '' : rawQual;
    const pageDescription = detailData?.jobDescription || selectedCircular.summary || '';
    const pageDeadlineDiff = getDeadlineDaysLeft(selectedCircular.deadline);
    const pageIsClosed = pageDeadlineDiff !== null && pageDeadlineDiff < 0;
    const pageIsUrgent = pageDeadlineDiff !== null && pageDeadlineDiff >= 0 && pageDeadlineDiff <= 5;

    const storedPositions = Array.isArray(selectedCircular.positions) ? selectedCircular.positions : [];
    const fetchedPositions = Array.isArray(detailData?.positions) ? detailData.positions : [];
    const basePositions: JobCircularPosition[] =
      storedPositions.length > 0
        ? storedPositions
        : fetchedPositions.length > 0
          ? fetchedPositions
          : [
              {
                postName: selectedCircular.title,
                vacancies: pageVacancies,
                qualification: pageEducation,
                applicationFee: pageFee,
                salaryGrade: pageSalary || undefined,
                applyUrl: pageApplyUrl || undefined,
              },
            ];

    const totalNumericVacancies = basePositions.reduce((sum, pos) => {
      const n = parseNumericVacancy(pos.vacancies);
      return n ? sum + n : sum;
    }, 0);

    const posFilterQ = positionQuery.trim().toLowerCase();
    const visiblePositions = posFilterQ
      ? basePositions.filter((pos) =>
          [pos.postName, pos.vacancies, pos.qualification, pos.applicationFee, pos.salaryGrade || '']
            .join(' ')
            .toLowerCase()
            .includes(posFilterQ)
        )
      : basePositions;

    const jumpToSection = (sectionId: string) => {
      const el = document.getElementById(sectionId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    const fallbackMissingLabel = pageNoticePdfUrl
      ? bn('মূল PDF দেখুন', 'See PDF')
      : bn('উল্লেখ নেই', 'Not specified');

    return (
      <div className="space-y-5 my-4">
        {/* Top Back Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={closeDetailPage}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0b3624] hover:bg-[#114c34] border border-[#1e5c42] text-xs sm:text-sm font-bold text-emerald-200 inline-flex items-center gap-2 whitespace-nowrap transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{bn('সব সার্কুলারে ফিরে যান', 'Back to All Circulars')}</span>
          </button>

          <div
            className={`text-xs sm:text-sm font-extrabold tabular-nums inline-flex items-center gap-1.5 ${
              pageIsClosed ? 'text-slate-400' : pageIsUrgent ? 'text-rose-300' : 'text-amber-300'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>
              {selectedCircular.circularKind === 'admit_card' || selectedCircular.circularKind === 'notice'
                ? bn('প্রকাশ / প্রযোজ্য তারিখ:', 'Notice Date:')
                : bn('আবেদনের শেষ তারিখ:', 'Deadline:')}{' '}
              {formatDeadlineText(selectedCircular)}
            </span>
          </div>
        </div>

        {/* Full Circular Page Container */}
        <article className="bg-[#0b3624] border border-[#1e5c42] rounded-3xl overflow-hidden shadow-xl">
          {/* Circular Page Header */}
          <div className="p-5 sm:p-7 bg-gradient-to-br from-[#0d3e2a] via-[#114c34] to-[#082d1e] border-b border-[#1e5c42]/80 space-y-2.5">
            <div className="text-xs font-semibold text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-emerald-300 font-bold">{getKindLabel(selectedCircular.circularKind)}</span>
              <span className="text-slate-500" aria-hidden="true">·</span>
              <span className="text-purple-300 font-bold">{getCategoryLabel(selectedCircular.category)}</span>
              {selectedCircular.featured && (
                <>
                  <span className="text-slate-500" aria-hidden="true">·</span>
                  <span className="text-amber-300 font-bold">{bn('গুরুত্বপূর্ণ বিজ্ঞপ্তি', 'Featured')}</span>
                </>
              )}
              {selectedCircular.sourceName && (
                <>
                  <span className="text-slate-500" aria-hidden="true">·</span>
                  <span className="text-slate-300">{selectedCircular.sourceName}</span>
                </>
              )}
            </div>

            <h1 className="text-xl sm:text-2xl font-extrabold text-white leading-snug text-balance">
              {selectedCircular.title}
            </h1>

            <div className="text-sm sm:text-base font-semibold text-emerald-300 flex items-center gap-2">
              <Building2 className="w-4 h-4 shrink-0" />
              <span>{selectedCircular.organization}</span>
            </div>

            {/* Quick In-Page Jump Links */}
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => jumpToSection('circular-positions-chart')}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#062317]/90 hover:bg-[#0b3624] border border-emerald-500/40 text-xs font-bold text-emerald-200 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Users className="w-3.5 h-3.5" />
                <span>
                  {bn(
                    `পদসমূহের চার্ট (${basePositions.length})`,
                    `Posts Chart (${basePositions.length})`
                  )}
                </span>
              </button>
              {pageNoticePdfUrl && (
                <button
                  type="button"
                  onClick={() => jumpToSection('original-pdf-section')}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-indigo-600/80 hover:bg-indigo-500 border border-indigo-400/50 text-xs font-bold text-white inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>
                    {detailData?.pdfPageCount
                      ? bn(`আসল PDF (${detailData.pdfPageCount} পৃষ্ঠা)`, `Original PDF (${detailData.pdfPageCount}p)`)
                      : bn('আসল PDF দেখুন', 'View Original PDF')}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Circular Page Body */}
          <div className="p-5 sm:p-7 space-y-6 text-sm text-slate-200">
            {detailLoading && (
              <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#062317] border border-emerald-500/40 text-xs sm:text-sm text-emerald-200">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>
                  {bn(
                    'সংশ্লিষ্ট প্রতিষ্ঠানের বিস্তারিত বিজ্ঞপ্তি ও সরাসরি আবেদন লিংক লোড হচ্ছে...',
                    'Loading complete job details & direct application link...'
                  )}
                </span>
              </div>
            )}

            {detailError && !detailLoading && (
              <div className="px-4 py-3 rounded-xl bg-amber-950/50 border border-amber-500/35 text-xs text-amber-200">
                {detailError}
              </div>
            )}

            {/* Key Attributes Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs sm:text-sm">
              {pageVacancies && (
                <div className="bg-[#062317]/80 border border-[#174a35] rounded-2xl p-3.5">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-emerald-300" />
                    <span>{bn('পদসংখ্যা', 'Vacancies')}</span>
                  </div>
                  <div className="font-bold text-white mt-1 tabular-nums">{pageVacancies}</div>
                </div>
              )}

              {detailData?.ageLimit && (
                <div className="bg-[#062317]/80 border border-[#174a35] rounded-2xl p-3.5">
                  <div className="text-[11px] text-slate-400">{bn('বয়সসীমা', 'Age Limit')}</div>
                  <div className="font-bold text-white mt-1">{detailData.ageLimit}</div>
                </div>
              )}

              {detailData?.advertisementNo && (
                <div className="bg-[#062317]/80 border border-[#174a35] rounded-2xl p-3.5">
                  <div className="text-[11px] text-slate-400">{bn('বিজ্ঞপ্তি / স্মারক নং', 'Circular / Ref No')}</div>
                  <div className="font-bold text-white mt-1 break-words">{detailData.advertisementNo}</div>
                </div>
              )}

              {pageSalary && (
                <div className="bg-[#062317]/80 border border-[#174a35] rounded-2xl p-3.5">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Banknote className="w-3.5 h-3.5 text-amber-300" />
                    <span>{bn('বেতন / গ্রেড', 'Salary / Grade')}</span>
                  </div>
                  <div className="font-bold text-white mt-1">{pageSalary}</div>
                </div>
              )}

              {pageFee && (
                <div className="bg-[#062317]/80 border border-[#174a35] rounded-2xl p-3.5">
                  <div className="text-[11px] text-slate-400">{bn('আবেদন ফি', 'Application Fee')}</div>
                  <div className="font-bold text-white mt-1">{pageFee}</div>
                </div>
              )}

              {detailData?.jobLocation && (
                <div className="bg-[#062317]/80 border border-[#174a35] rounded-2xl p-3.5">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-purple-300" />
                    <span>{bn('কর্মস্থল', 'Job Location')}</span>
                  </div>
                  <div className="font-bold text-white mt-1">{detailData.jobLocation}</div>
                </div>
              )}

              {detailData?.jobNature && (
                <div className="bg-[#062317]/80 border border-[#174a35] rounded-2xl p-3.5">
                  <div className="text-[11px] text-slate-400">{bn('চাকরির ধরন', 'Job Nature')}</div>
                  <div className="font-bold text-white mt-1">{detailData.jobNature}</div>
                </div>
              )}

              {pagePublishedDate && (
                <div className="bg-[#062317]/80 border border-[#174a35] rounded-2xl p-3.5">
                  <div className="text-[11px] text-slate-400">{bn('প্রকাশ / শুরুর তারিখ', 'Published / Start')}</div>
                  <div className="font-bold text-white mt-1 tabular-nums">{pagePublishedDate}</div>
                </div>
              )}

              {detailData?.experience && (
                <div className="bg-[#062317]/80 border border-[#174a35] rounded-2xl p-3.5">
                  <div className="text-[11px] text-slate-400">{bn('অভিজ্ঞতা', 'Experience')}</div>
                  <div className="font-bold text-white mt-1">{detailData.experience}</div>
                </div>
              )}
            </div>

            {/* Multi-Position Chart / Table */}
            <section id="circular-positions-chart" className="pt-4 border-t border-[#174a35] space-y-3">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="space-y-0.5">
                  <h2 className="text-sm sm:text-base font-extrabold text-amber-300 flex items-center gap-2">
                    <Users className="w-4 h-4 shrink-0" />
                    <span>
                      {bn(
                        'পদসমূহের তালিকা ও আবেদন চার্ট',
                        'Positions, Eligibility & Application Fee Chart'
                      )}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-300 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span>
                      {bn(`মোট ${basePositions.length} টি পদ`, `${basePositions.length} Position${basePositions.length > 1 ? 's' : ''}`)}
                    </span>
                    {totalNumericVacancies > 0 && (
                      <>
                        <span className="text-slate-500" aria-hidden="true">·</span>
                        <span className="text-emerald-300 font-bold">
                          {bn(`সর্বমোট ${totalNumericVacancies} টি শূন্যপদ`, `${totalNumericVacancies} Total Vacancies`)}
                        </span>
                      </>
                    )}
                    {pageNoticePdfUrl && (
                      <>
                        <span className="text-slate-500" aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => jumpToSection('original-pdf-section')}
                          className="text-indigo-300 hover:text-indigo-200 underline underline-offset-2 font-semibold"
                        >
                          {bn('বিস্তারিত শর্তের জন্য আসল PDF দেখুন', 'See original PDF for full terms')}
                        </button>
                      </>
                    )}
                  </p>
                </div>

                {basePositions.length >= 6 && (
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={positionQuery}
                      onChange={(e) => setPositionQuery(e.target.value)}
                      placeholder={bn('পদের নাম দিয়ে খুঁজুন...', 'Filter post name...')}
                      className="w-full min-h-[40px] pl-8 pr-3 py-1.5 rounded-xl bg-[#062317] border border-[#1e5c42] text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                )}
              </div>

              {visiblePositions.length === 0 ? (
                <div className="px-4 py-5 rounded-xl bg-[#062317] border border-[#174a35] text-xs text-slate-300 text-center">
                  {bn('এই নামে কোনো পদ পাওয়া যায়নি।', 'No matching positions found.')}
                </div>
              ) : (
                <>
                  {/* Desktop & Tablet Semantic Table */}
                  <div className="hidden sm:block overflow-x-auto rounded-2xl border border-[#1e5c42] bg-[#062317]">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="bg-[#0d3e2a] text-emerald-200 border-b border-[#1e5c42]">
                          <th className="py-3 px-3 font-extrabold w-12 text-center whitespace-nowrap">
                            {bn('ক্র.', 'SL')}
                          </th>
                          <th className="py-3 px-3.5 font-extrabold min-w-[180px]">
                            {bn('পদের নাম', 'Post Name')}
                          </th>
                          <th className="py-3 px-3 font-extrabold whitespace-nowrap">
                            {bn('পদসংখ্যা', 'Vacancies')}
                          </th>
                          <th className="py-3 px-3.5 font-extrabold min-w-[190px]">
                            {bn('আবেদন যোগ্যতা', 'Eligibility / Qualification')}
                          </th>
                          <th className="py-3 px-3.5 font-extrabold min-w-[130px]">
                            {bn('আবেদন ফি', 'Application Fee')}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#174a35]">
                        {visiblePositions.map((pos, idx) => {
                          const rowFee = pos.applicationFee || pageFee;
                          const isCurrent =
                            pos.postName.trim().toLowerCase() === selectedCircular.title.trim().toLowerCase();
                          const cleanQual = isTitleTranslationOnly(pos.postName, pos.qualification)
                            ? ''
                            : pos.qualification;
                          return (
                            <tr
                              key={`${pos.postName}-${idx}`}
                              className={
                                isCurrent
                                  ? 'bg-[#0e422c]/70 text-white'
                                  : 'hover:bg-[#0b3624]/60 text-slate-100 transition-colors'
                              }
                            >
                              <td className="py-3 px-3 text-center text-slate-300 font-semibold tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="py-3 px-3.5 font-bold leading-snug">
                                <div>{pos.postName}</div>
                                {pos.salaryGrade && (
                                  <div className="text-[11px] font-medium text-emerald-300 mt-0.5">
                                    {pos.salaryGrade}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-3 font-bold text-amber-300 tabular-nums whitespace-nowrap">
                                {pos.vacancies || fallbackMissingLabel}
                              </td>
                              <td className="py-3 px-3.5 text-slate-200 leading-relaxed">
                                {cleanQual ? (
                                  <span className="whitespace-pre-wrap">{cleanQual}</span>
                                ) : pageNoticePdfUrl ? (
                                  <button
                                    type="button"
                                    onClick={() => jumpToSection('original-pdf-section')}
                                    className="text-indigo-300 hover:text-indigo-200 underline underline-offset-2 text-xs font-semibold"
                                  >
                                    {fallbackMissingLabel}
                                  </button>
                                ) : (
                                  <span className="text-slate-400 text-xs">{fallbackMissingLabel}</span>
                                )}
                              </td>
                              <td className="py-3 px-3.5 text-slate-200 tabular-nums">
                                {rowFee ? (
                                  <span className="font-semibold text-white">{rowFee}</span>
                                ) : pageNoticePdfUrl ? (
                                  <button
                                    type="button"
                                    onClick={() => jumpToSection('original-pdf-section')}
                                    className="text-indigo-300 hover:text-indigo-200 underline underline-offset-2 text-xs font-semibold"
                                  >
                                    {fallbackMissingLabel}
                                  </button>
                                ) : (
                                  <span className="text-slate-400 text-xs">{fallbackMissingLabel}</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Stacked List View (readable touch rows, zero cramming) */}
                  <div className="sm:hidden rounded-2xl border border-[#1e5c42] bg-[#062317] divide-y divide-[#174a35] overflow-hidden">
                    {visiblePositions.map((pos, idx) => {
                      const rowFee = pos.applicationFee || pageFee;
                      const isCurrent =
                        pos.postName.trim().toLowerCase() === selectedCircular.title.trim().toLowerCase();
                      const cleanQual = isTitleTranslationOnly(pos.postName, pos.qualification)
                        ? ''
                        : pos.qualification;
                      return (
                        <div
                          key={`${pos.postName}-m-${idx}`}
                          className={`p-3.5 space-y-2 ${isCurrent ? 'bg-[#0e422c]/65' : ''}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-white leading-snug">
                                <span className="text-emerald-300 tabular-nums mr-1.5">{idx + 1}.</span>
                                {pos.postName}
                              </div>
                              {pos.salaryGrade && (
                                <div className="text-[11px] text-emerald-300 mt-0.5">{pos.salaryGrade}</div>
                              )}
                            </div>
                            <span className="text-xs font-extrabold text-amber-300 tabular-nums whitespace-nowrap shrink-0">
                              {pos.vacancies || '—'}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 gap-1.5 text-xs pt-0.5">
                            <div className="flex flex-wrap gap-x-1.5">
                              <span className="text-slate-400 font-semibold shrink-0">
                                {bn('যোগ্যতা:', 'Eligibility:')}
                              </span>
                              {cleanQual ? (
                                <span className="text-slate-100">{cleanQual}</span>
                              ) : pageNoticePdfUrl ? (
                                <button
                                  type="button"
                                  onClick={() => jumpToSection('original-pdf-section')}
                                  className="text-indigo-300 underline underline-offset-2 font-semibold"
                                >
                                  {fallbackMissingLabel}
                                </button>
                              ) : (
                                <span className="text-slate-400">{fallbackMissingLabel}</span>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-x-1.5">
                              <span className="text-slate-400 font-semibold shrink-0">
                                {bn('আবেদন ফি:', 'Fee:')}
                              </span>
                              {rowFee ? (
                                <span className="text-slate-100 font-semibold tabular-nums">{rowFee}</span>
                              ) : pageNoticePdfUrl ? (
                                <button
                                  type="button"
                                  onClick={() => jumpToSection('original-pdf-section')}
                                  className="text-indigo-300 underline underline-offset-2 font-semibold"
                                >
                                  {fallbackMissingLabel}
                                </button>
                              ) : (
                                <span className="text-slate-400">{fallbackMissingLabel}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </section>

            {/* Education & Skills */}
            {(pageEducation || detailData?.skillsRequired) && (
              <section className="pt-4 border-t border-[#174a35] space-y-2.5">
                <h2 className="text-sm sm:text-base font-extrabold text-emerald-300 flex items-center gap-2">
                  <GraduationCap className="w-4 h-4" />
                  <span>{bn('শিক্ষাগত যোগ্যতা ও দক্ষতা', 'Education & Skills Required')}</span>
                </h2>
                {pageEducation && (
                  <p className="text-xs sm:text-sm text-slate-100 leading-relaxed whitespace-pre-wrap">
                    {pageEducation}
                  </p>
                )}
                {detailData?.skillsRequired && (
                  <div className="pt-2">
                    <div className="text-xs font-bold text-slate-300 mb-1">
                      {bn('প্রয়োজনীয় দক্ষতা', 'Skills Required')}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                      {detailData.skillsRequired}
                    </p>
                  </div>
                )}
              </section>
            )}

            {/* Job Description, Additional Requirements, Benefits */}
            {(pageDescription || detailData?.additionalRequirements || detailData?.otherBenefits) && (
              <section className="pt-4 border-t border-[#174a35] space-y-3">
                <h2 className="text-sm sm:text-base font-extrabold text-amber-300 flex items-center gap-2">
                  <FileText className="w-4 h-4" />
                  <span>{bn('চাকরির বিস্তারিত বিবরণ ও শর্তাবলি', 'Job Details & Responsibilities')}</span>
                </h2>
                {pageDescription && (
                  <p className="text-xs sm:text-sm text-slate-100 leading-relaxed whitespace-pre-wrap">
                    {pageDescription}
                  </p>
                )}
                {selectedCircular.summary &&
                  detailData?.jobDescription &&
                  selectedCircular.summary.trim() !== detailData.jobDescription.trim() && (
                    <div className="pt-2">
                      <div className="text-xs font-bold text-slate-300 mb-1">
                        {bn('সংক্ষিপ্ত সারসংক্ষেপ', 'Summary')}
                      </div>
                      <p className="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                        {selectedCircular.summary}
                      </p>
                    </div>
                  )}
                {detailData?.additionalRequirements && (
                  <div className="pt-2">
                    <div className="text-xs font-bold text-slate-300 mb-1">
                      {bn('অতিরিক্ত যোগ্যতা ও শর্তাবলি', 'Additional Requirements')}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                      {detailData.additionalRequirements}
                    </p>
                  </div>
                )}
                {detailData?.otherBenefits && (
                  <div className="pt-2">
                    <div className="text-xs font-bold text-slate-300 mb-1">
                      {bn('বেতন ও অন্যান্য সুবিধা', 'Compensation & Benefits')}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                      {detailData.otherBenefits}
                    </p>
                  </div>
                )}
              </section>
            )}

            {/* Application Instructions */}
            {(detailData?.applyInstruction ||
              detailData?.applyEmail ||
              detailData?.hardCopy ||
              detailData?.walkInInterview) && (
              <section className="pt-4 border-t border-[#174a35] space-y-2.5">
                <h2 className="text-sm sm:text-base font-extrabold text-purple-300">
                  {bn('আবেদন পদ্ধতি ও নির্দেশনা', 'Application Instructions')}
                </h2>
                {detailData.applyInstruction && (
                  <p className="text-xs sm:text-sm text-slate-100 leading-relaxed whitespace-pre-wrap">
                    {detailData.applyInstruction}
                  </p>
                )}
                {detailData.applyEmail && (
                  <div className="text-xs sm:text-sm text-emerald-200 font-semibold">
                    {bn('আবেদনের ইমেইল:', 'Apply Email:')} {detailData.applyEmail}
                  </div>
                )}
                {detailData.hardCopy && (
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                    {detailData.hardCopy}
                  </p>
                )}
                {detailData.walkInInterview && (
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                    {detailData.walkInInterview}
                  </p>
                )}
              </section>
            )}

            {/* Official Notice PDF (Live Inline Viewer) or Scanned Circular Image */}
            {(pageNoticePdfUrl || pageNoticeImageUrl) && (
              <section id="original-pdf-section" className="pt-4 border-t border-[#174a35] space-y-4">
                {pageNoticePdfUrl && (
                  <InlinePdfViewer
                    pdfUrl={pageNoticePdfUrl}
                    title={selectedCircular.organization}
                    knownPageCount={detailData?.pdfPageCount}
                    isScanned={detailData?.pdfIsScanned}
                    bn={bn}
                  />
                )}

                {pageNoticeImageUrl && (
                  <div className="space-y-2.5">
                    <h2 className="text-sm sm:text-base font-extrabold text-indigo-200 flex items-center gap-2">
                      <FileImage className="w-4 h-4" />
                      <span>{bn('মূল নিয়োগ বিজ্ঞপ্তির ছবি', 'Official Scanned Notice')}</span>
                    </h2>
                    {!noticeImgFailed ? (
                      <div className="rounded-2xl overflow-hidden bg-white border border-slate-300/30 p-2">
                        <img
                          src={pageNoticeImageUrl}
                          alt={`${selectedCircular.title} — ${selectedCircular.organization}`}
                          referrerPolicy="no-referrer"
                          onError={() => setNoticeImgFailed(true)}
                          className="w-full max-h-[680px] object-contain mx-auto"
                        />
                      </div>
                    ) : (
                      <div className="rounded-2xl bg-[#062317] border border-[#1e5c42] p-6 text-center space-y-2">
                        <FileImage className="w-8 h-8 text-slate-400 mx-auto" />
                        <p className="text-xs text-slate-300">
                          {bn(
                            'বিজ্ঞপ্তির ছবি সরাসরি লোড হয়নি — নিচের লিংকে চাপ দিয়ে মূল ছবি খুলুন।',
                            'Notice image preview unavailable inline — open full notice below.'
                          )}
                        </p>
                      </div>
                    )}
                    <a
                      href={pageNoticeImageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-bold text-indigo-300 hover:text-indigo-200 inline-flex items-center gap-1.5"
                    >
                      <span>{bn('পূর্ণ আকারে বিজ্ঞপ্তির ছবি খুলুন', 'Open Full-Size Notice Image')}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </section>
            )}

            {/* Organization Info */}
            {(detailData?.organizationDetails ||
              detailData?.companyAddress ||
              detailData?.jobSource ||
              pageOrgWebsite) && (
              <section className="pt-4 border-t border-[#174a35] space-y-2 text-xs sm:text-sm">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-100 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-emerald-300" />
                  <span>{bn('প্রতিষ্ঠানের তথ্য', 'Organization Information')}</span>
                </h2>
                {detailData?.organizationDetails && (
                  <p className="text-slate-200 leading-relaxed whitespace-pre-wrap">
                    {detailData.organizationDetails}
                  </p>
                )}
                {detailData?.companyAddress && (
                  <div className="text-slate-300">
                    <span className="font-bold text-slate-100">{bn('ঠিকানা:', 'Address:')}</span>{' '}
                    {detailData.companyAddress}
                  </div>
                )}
                {detailData?.jobSource && (
                  <div className="text-slate-300">
                    <span className="font-bold text-slate-100">{bn('তথ্যসূত্র:', 'Source:')}</span>{' '}
                    {detailData.jobSource}
                  </div>
                )}
                {pageOrgWebsite && (
                  <div>
                    <a
                      href={pageOrgWebsite}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-300 hover:text-emerald-200 font-bold inline-flex items-center gap-1.5 break-all"
                    >
                      <span>{bn('প্রতিষ্ঠানের ওয়েবসাইট:', 'Website:')} {pageOrgWebsite}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  </div>
                )}
              </section>
            )}

            {/* Direct Application Link & Big Red Apply Button at Bottom of Page */}
            <section className="pt-6 border-t border-[#1e5c42] space-y-4">
              {pageApplyUrl ? (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3 rounded-2xl bg-[#062317] border border-[#1e5c42]">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-emerald-300">
                        {bn('সংশ্লিষ্ট জবের সরাসরি আবেদন লিংক', 'Direct Job Application Link')}
                      </div>
                      <div className="text-slate-100 break-all font-mono text-xs mt-1">
                        {pageApplyUrl}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCopyLink(pageApplyUrl)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0b3624] hover:bg-[#114c34] border border-[#1e5c42] text-emerald-200 text-xs font-bold inline-flex items-center gap-1.5 self-start sm:self-center whitespace-nowrap shrink-0 transition-colors"
                    >
                      {copiedApplyLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                      <span>
                        {copiedApplyLink ? bn('কপি হয়েছে', 'Copied') : bn('লিংক কপি করুন', 'Copy Link')}
                      </span>
                    </button>
                  </div>

                  {/* Large Red-Letter Apply Now Button */}
                  <a
                    href={pageApplyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[60px] px-6 py-4 rounded-2xl bg-white hover:bg-red-50 border-2 border-red-500 shadow-lg flex items-center justify-center gap-3 transition-transform active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                  >
                    <span className="text-xl sm:text-2xl font-black text-red-600 tracking-wide">
                      {bn('আবেদন করুন', 'Apply Now')}
                    </span>
                    <ExternalLink className="w-5 h-5 text-red-600 shrink-0" />
                  </a>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      onClick={closeDetailPage}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-[#062317] hover:bg-[#10452f] border border-[#1e5c42] text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>{bn('তালিকায় ফিরে যান', 'Back to List')}</span>
                    </button>

                    {pageSourceUrl && pageSourceUrl !== pageApplyUrl && (
                      <a
                        href={pageSourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#062317] hover:bg-[#10452f] border border-[#1e5c42] text-indigo-200 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{bn('মূল বিজ্ঞপ্তি পাতা দেখুন', 'Open Circular Source')}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </>
              ) : (
                <div className="px-4 py-3 rounded-2xl bg-[#062317] border border-[#1e5c42] flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-slate-300">
                  <span>
                    {bn(
                      'এই বিজ্ঞপ্তিটির সরাসরি অনলাইন আবেদন লিংক এখনো যুক্ত করা হয়নি।',
                      'Direct online application link is not attached to this circular yet.'
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={closeDetailPage}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0b3624] hover:bg-[#10452f] border border-[#1e5c42] text-white font-bold whitespace-nowrap"
                  >
                    {bn('তালিকায় ফিরে যান', 'Back to List')}
                  </button>
                </div>
              )}
            </section>
          </div>
        </article>
      </div>
    );
  }

  return (
    <div className="space-y-5 my-4">
      {/* Page Header & Search */}
      <section className="rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-[#0d3e2a] via-[#114c34] to-[#0b3624] border border-[#1e5c42]/60 shadow-xl space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-purple-500/25 border border-purple-400/40 text-purple-200 flex items-center justify-center shrink-0">
            <Briefcase className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight text-balance">
              {bn('জব সার্কুলার ও নিয়োগ বিজ্ঞপ্তি', 'Job Circulars & Recruitment Notices')}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 tabular-nums mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>
                {bn(
                  `${ongoingCount} টি চলমান বিজ্ঞপ্তি · মোট ${jobCirculars.length} টি প্রকাশিত`,
                  `${ongoingCount} Ongoing · ${jobCirculars.length} Published`
                )}
              </span>
              <span className="text-slate-500" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                <Clock className="w-3.5 h-3.5" />
                {bn('প্রতিদিন সকাল ৮:০০ টায় অটো-আপডেট', 'Auto-updated daily 8:00 AM BST')}
                {lastSyncLabel ? ` (${lastSyncLabel})` : ''}
              </span>
              <span className="text-slate-500" aria-hidden="true">·</span>
              <span className="text-slate-300">
                {bn(
                  'যেকোনো সার্কুলারে চাপ দিলে ভেতরে বিস্তারিত ও সরাসরি আবেদন লিংক খুলবে',
                  'Tap any circular to open full details & direct apply link'
                )}
              </span>
            </p>
          </div>
        </div>

        {/* 4 Large Category Buttons */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {categoryCards.map((btn) => {
            const Icon = btn.icon;
            const isActive = kindFilter === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setKindFilter((prev) => (prev === btn.id ? 'all' : btn.id))}
                className={`group text-left rounded-2xl p-4 border transition-all flex flex-col justify-between gap-3 ${btn.cardClass} ${
                  isActive ? btn.activeRingClass : 'opacity-95 hover:opacity-100'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${btn.iconWrapClass}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-lg sm:text-xl font-extrabold text-white tabular-nums">
                    {btn.count}
                  </span>
                </div>
                <div>
                  <div className="text-sm sm:text-base font-extrabold text-white leading-snug">
                    {btn.title}
                  </div>
                  <div className="text-[11px] sm:text-xs text-slate-300 mt-0.5 leading-snug">
                    {btn.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Category Indicator */}
        {activeKindMeta && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[#062317]/90 border border-[#1e5c42]/70 text-xs">
            <div className="text-slate-200 font-semibold">
              {bn(
                `দেখানো হচ্ছে: ${activeKindMeta.title} (${scopedCount} টি)`,
                `Showing: ${activeKindMeta.title} (${scopedCount})`
              )}
            </div>
            <button
              type="button"
              onClick={() => setKindFilter('all')}
              className="text-amber-300 hover:text-amber-200 font-bold whitespace-nowrap"
            >
              {bn('সব ধরন দেখুন', 'Show All Types')}
            </button>
          </div>
        )}

        {/* Search & Ongoing/All Filter */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={bn(
                'পদের নাম, মন্ত্রণালয়, ব্যাংক বা যোগ্যতা লিখে খুঁজুন...',
                'Search post, ministry, bank, or qualification...'
              )}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#062317]/90 border border-[#1e5c42]/70 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-purple-400"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setStatusFilter('ongoing')}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold border whitespace-nowrap transition-colors ${
                statusFilter === 'ongoing'
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : 'bg-[#062317] border-[#1e5c42]/70 text-slate-300 hover:text-white'
              }`}
            >
              {bn(`চলমান আবেদন (${ongoingCount})`, `Ongoing (${ongoingCount})`)}
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold border whitespace-nowrap transition-colors ${
                statusFilter === 'all'
                  ? 'bg-purple-600 border-purple-500 text-white'
                  : 'bg-[#062317] border-[#1e5c42]/70 text-slate-300 hover:text-white'
              }`}
            >
              {bn(`সবগুলো (${scopedCount})`, `All (${scopedCount})`)}
            </button>
          </div>
        </div>

        {/* Department / Category Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {categoryTabs.map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-amber-400 border-amber-300 text-slate-950'
                    : 'bg-[#062317]/80 border-[#1e5c42]/70 text-slate-300 hover:text-white hover:border-[#2a7a58]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Circulars List (Display-Only; Tap Card to Open Full In-Page Detail View) */}
      {filteredCirculars.length === 0 ? (
        <section className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-8 text-center space-y-3">
          <Briefcase className="w-9 h-9 text-slate-500 mx-auto" />
          <h2 className="text-base font-extrabold text-white">
            {jobCirculars.length === 0
              ? bn('নতুন জব সার্কুলার লোড হচ্ছে বা এখনো প্রকাশিত হয়নি', 'No job circulars available right now')
              : bn('এই ফিল্টারে কোনো জব সার্কুলার পাওয়া যায়নি', 'No matching job circulars found')}
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-md mx-auto leading-relaxed">
            {jobCirculars.length === 0
              ? bn(
                  'প্রতিদিন সকাল ৮:০০ টায় অনুমোদিত জব সাইটগুলো থেকে নতুন সার্কুলার স্বয়ংক্রিয়ভাবে এখানে প্রকাশিত হয়।',
                  'New circulars from configured job sites publish here automatically every day at 8:00 AM BST.'
                )
              : bn(
                  'অন্য ধরন বা বিভাগ নির্বাচন করুন অথবা সার্চ কিওয়ার্ড পরিবর্তন করে দেখুন।',
                  'Try choosing another portal button, department filter, or clearing your search query.'
                )}
          </p>
          {kindFilter !== 'all' && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => {
                  setKindFilter('all');
                  setCategory('all');
                  setStatusFilter('all');
                  setSearchQuery('');
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold whitespace-nowrap"
              >
                {bn('সব ফিল্টার রিসেট করুন', 'Reset Filters')}
              </button>
            </div>
          )}
        </section>
      ) : (
        <div className="space-y-3.5">
          {filteredCirculars.map((item) => {
            const diff = getDeadlineDaysLeft(item.deadline);
            const isClosed = diff !== null && diff < 0;
            const isUrgent = diff !== null && diff >= 0 && diff <= 5;
            const cardDirectUrl = safeHttpUrl(item.applyUrl) || safeHttpUrl(item.sourceUrl);

            return (
              <article
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => openCircularDetail(item)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openCircularDetail(item);
                  }
                }}
                aria-label={`${item.title} — ${bn('বিস্তারিত দেখুন', 'View Details')}`}
                className={`group bg-[#0b3624] hover:bg-[#0e422c] border rounded-2xl p-4 sm:p-5 space-y-3 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  item.featured
                    ? 'border-amber-400/50 hover:border-amber-300'
                    : 'border-[#174a35]/85 hover:border-emerald-400/60'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    {/* Clean unboxed metadata row */}
                    <div className="text-xs font-semibold text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-emerald-300 font-bold">{getKindLabel(item.circularKind)}</span>
                      <span className="text-slate-500" aria-hidden="true">·</span>
                      <span className="text-purple-300 font-bold">{getCategoryLabel(item.category)}</span>
                      {item.featured && (
                        <>
                          <span className="text-slate-500" aria-hidden="true">·</span>
                          <span className="text-amber-300 font-bold">{bn('গুরুত্বপূর্ণ বিজ্ঞপ্তি', 'Featured')}</span>
                        </>
                      )}
                      {item.sourceName && (
                        <>
                          <span className="text-slate-500" aria-hidden="true">·</span>
                          <span className="text-slate-400">{item.sourceName}</span>
                        </>
                      )}
                      {Array.isArray(item.positions) && item.positions.length > 1 && (
                        <>
                          <span className="text-slate-500" aria-hidden="true">·</span>
                          <span className="text-amber-300 font-bold tabular-nums">
                            {bn(`${item.positions.length} টি পদ`, `${item.positions.length} Posts`)}
                          </span>
                        </>
                      )}
                      {(item.noticePdfUrl || isLikelyPdfUrl(item.sourceUrl)) && (
                        <>
                          <span className="text-slate-500" aria-hidden="true">·</span>
                          <span className="text-indigo-300 font-bold">PDF</span>
                        </>
                      )}
                    </div>

                    <h2 className="text-base sm:text-lg font-extrabold text-white group-hover:text-emerald-200 transition-colors leading-snug">
                      {item.title}
                    </h2>
                    <div className="text-xs sm:text-sm font-semibold text-emerald-300">
                      {item.organization}
                    </div>
                  </div>

                  {/* Deadline readout */}
                  <div
                    className={`text-xs font-extrabold tabular-nums shrink-0 sm:text-right ${
                      isClosed
                        ? 'text-slate-400'
                        : isUrgent
                          ? 'text-rose-300'
                          : 'text-amber-300'
                    }`}
                  >
                    <div className="text-[11px] font-semibold text-slate-400">
                      {item.circularKind === 'admit_card' || item.circularKind === 'notice'
                        ? bn('প্রকাশ / প্রযোজ্য তারিখ', 'Notice Date')
                        : bn('আবেদনের শেষ তারিখ', 'Deadline')}
                    </div>
                    <div>{formatDeadlineText(item)}</div>
                  </div>
                </div>

                {/* Key Attributes Grid */}
                {(item.vacancies || item.qualification || item.salaryGrade || item.applicationFee || item.startDate) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1 text-xs">
                    {item.vacancies && (
                      <div className="bg-[#062317]/80 border border-[#174a35]/70 rounded-xl px-3 py-2">
                        <div className="text-[11px] text-slate-400">{bn('পদসংখ্যা', 'Vacancies')}</div>
                        <div className="font-bold text-white mt-0.5 tabular-nums">{item.vacancies}</div>
                      </div>
                    )}
                    {item.qualification && (
                      <div className="bg-[#062317]/80 border border-[#174a35]/70 rounded-xl px-3 py-2">
                        <div className="text-[11px] text-slate-400">{bn('শিক্ষাগত যোগ্যতা / বিবরণ', 'Qualification / Details')}</div>
                        <div className="font-semibold text-slate-100 mt-0.5 line-clamp-2">{item.qualification}</div>
                      </div>
                    )}
                    {item.salaryGrade && (
                      <div className="bg-[#062317]/80 border border-[#174a35]/70 rounded-xl px-3 py-2">
                        <div className="text-[11px] text-slate-400">{bn('বেতন / গ্রেড', 'Salary / Grade')}</div>
                        <div className="font-semibold text-slate-100 mt-0.5">{item.salaryGrade}</div>
                      </div>
                    )}
                    {(item.applicationFee || item.startDate) && (
                      <div className="bg-[#062317]/80 border border-[#174a35]/70 rounded-xl px-3 py-2">
                        <div className="text-[11px] text-slate-400">
                          {item.applicationFee ? bn('আবেদন ফি', 'Application Fee') : bn('শুরুর তারিখ', 'Published / Start')}
                        </div>
                        <div className="font-semibold text-slate-100 mt-0.5">
                          {item.applicationFee || item.startDate}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Card Footer Prompt */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#174a35]/80 text-xs">
                  <span className="text-slate-300 truncate max-w-full sm:max-w-[60%]">
                    {cardDirectUrl
                      ? `${bn('আবেদন লিংক:', 'Apply Link:')} ${cardDirectUrl.replace(/^https?:\/\//, '')}`
                      : bn('বিস্তারিত তথ্য দেখতে চাপ দিন', 'Tap to view circular details')}
                  </span>

                  <span className="font-extrabold text-emerald-300 group-hover:text-emerald-200 inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                    <span>{bn('বিস্তারিত ও আবেদন করুন', 'View Details & Apply')}</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
