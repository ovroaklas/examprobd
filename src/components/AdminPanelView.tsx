import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Database,
  Download,
  Edit3,
  Eraser,
  ExternalLink,
  FileSearch,
  FileText,
  Lightbulb,
  Loader2,
  LogOut,
  Plus,
  Radio,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type {
  AiBatchDiagnostic,
  BulkPaper,
  DraftQuestion,
  Exam,
  ExtractionDiagnosticTrace,
  OptionKey,
  PaperMeta,
  PdfColMode,
  PdfEngineMode,
  PdfOcrLang,
  PdfPageDiagnostic,
  Question,
} from '../types';
import {
  buildAutoExplanation,
  detectExamMetadata,
  evaluateExtractionQuality,
  extractTextFromUploadedFile,
  groupDraftsIntoBulkPapers,
  isLowQualityMcqExtraction,
  isPlaceholderExplanation,
  makeGoogleVerifyUrl,
  parseMcqsLocallyWithDiagnostics,
  parseNumericValue,
  parseTotalMarks,
  preprocessPdfTextForAi,
  requestAiExplanationsBatch,
  requestAiExtractMcqs,
  splitBulkPapers,
  stripLeadingQuestionNumber,
} from '../utils/pdfExtractor';
import { AdminApkManager } from './AdminApkManager';
import { AdminJobCircularManager } from './AdminJobCircularManager';
import { AdminNotificationManager } from './AdminNotificationManager';
import { AdminTeamManager } from './AdminTeamManager';
import { PdfDiagnosticPanel } from './PdfDiagnosticPanel';
import {
  AUTHORIZED_ADMIN_EMAILS,
  isBuiltInAdminEmail,
  MAX_TOTAL_ADMINS,
} from '../lib/firebase';
import {
  buildAppPath,
  parseAppLocation,
  pushAppUrl,
  type AdminCreateModeKey,
  type AdminTabKey,
} from '../utils/appRouter';

export const AdminPanelView: React.FC = () => {
  const {
    bn,
    user,
    isAdmin,
    authErrorHint,
    signInWithGoogle,
    signOutUser,
    navigate,
    segments,
    questions,
    exams,
    cloudSyncedCount,
    publishQuestionsAndExam,
    updateQuestion,
    deleteQuestion,
    updateExamAndQuestions,
    updateExamStatus,
    batchUpdateQuestionExplanations,
    adminEmails,
    allJobCirculars,
    seedDefaults,
    showToast,
  } = useApp();

  const [activeTab, setActiveTab] = useState<AdminTabKey>(() => {
    if (typeof window === 'undefined') return 'create';
    const parsed = parseAppLocation(window.location.pathname, window.location.search);
    return parsed.route === 'admin' && parsed.adminTab ? parsed.adminTab : 'create';
  });

  const selectAdminTab = (tab: AdminTabKey) => {
    setActiveTab(tab);
    pushAppUrl(buildAppPath('admin', { adminTab: tab }), { route: 'admin', adminTab: tab });
  };

  React.useEffect(() => {
    const onPopState = () => {
      const parsed = parseAppLocation(window.location.pathname, window.location.search);
      if (parsed.route === 'admin') {
        setActiveTab(parsed.adminTab || 'create');
        if (parsed.adminTab === 'create' && parsed.adminCreateMode) {
          setCreateMode(parsed.adminCreateMode);
        }
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const [createMode, setCreateMode] = useState<AdminCreateModeKey>(() => {
    if (typeof window === 'undefined') return 'single';
    const parsed = parseAppLocation(window.location.pathname, window.location.search);
    return parsed.route === 'admin' && parsed.adminTab === 'create' && parsed.adminCreateMode
      ? parsed.adminCreateMode
      : 'single';
  });

  const selectCreateMode = (mode: AdminCreateModeKey) => {
    setCreateMode(mode);
    pushAppUrl(buildAppPath('admin', { adminTab: 'create', adminCreateMode: mode }), {
      route: 'admin',
      adminTab: 'create',
      adminCreateMode: mode,
    });
  };
  const [lastDiagnostic, setLastDiagnostic] = useState<ExtractionDiagnosticTrace | null>(null);

  // Shared PDF/OCR engine settings
  const [pdfEngineMode, setPdfEngineMode] = useState<PdfEngineMode>('auto');
  const [pdfOcrLang, setPdfOcrLang] = useState<PdfOcrLang>('ben+eng');
  const [pdfColMode, setPdfColMode] = useState<PdfColMode>('auto');
  const [extractProgress, setExtractProgress] = useState('');

  // Single Converter State
  const [singleSourceName, setSingleSourceName] = useState('');
  const [singleRawText, setSingleRawText] = useState('');
  const [singleDrafts, setSingleDrafts] = useState<DraftQuestion[]>([]);
  const [singleMeta, setSingleMeta] = useState<PaperMeta>({
    segmentId: 'seg-bcs',
    examName: '',
    durationMinutes: 60,
    marksDistribution: 'মোট নম্বর: 100',
    totalMarks: 100,
    negativeMark: 0.25,
  });
  const [singleIncludeExp, setSingleIncludeExp] = useState(false);
  const [appendPasteDrafts, setAppendPasteDrafts] = useState(false);
  const [singleUploadedFile, setSingleUploadedFile] = useState<File | null>(null);
  const [singleDragging, setSingleDragging] = useState(false);
  const [singleAiLoading, setSingleAiLoading] = useState(false);
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [verifyStatus, setVerifyStatus] = useState<'live' | 'practice' | 'upcoming'>('live');
  const [publishingSingle, setPublishingSingle] = useState(false);

  // Bulk Converter State
  const [bulkRawText, setBulkRawText] = useState('');
  const [bulkFallbackTitle, setBulkFallbackTitle] = useState('');
  const [bulkUploadedFile, setBulkUploadedFile] = useState<File | null>(null);
  const [bulkDragging, setBulkDragging] = useState(false);
  const [bulkPapers, setBulkPapers] = useState<BulkPaper[]>([]);
  const [bulkAiLoading, setBulkAiLoading] = useState(false);
  const [publishingBulk, setPublishingBulk] = useState(false);
  const [publishingPaperId, setPublishingPaperId] = useState<string | null>(null);
  const [uploadingTarget, setUploadingTarget] = useState<'single' | 'bulk' | null>(null);

  // Edit Existing Papers State
  const [editSegFilter, setEditSegFilter] = useState('all');
  const [editSourceFilter, setEditSourceFilter] = useState('all');
  const [editSearch, setEditSearch] = useState('');
  const [editingQId, setEditingQId] = useState<string | null>(null);
  const [editQForm, setEditQForm] = useState<Question | null>(null);
  const [regenExistingAi, setRegenExistingAi] = useState(false);
  const [editBatchAiLoading, setEditBatchAiLoading] = useState(false);
  const [singleQAiLoading, setSingleQAiLoading] = useState(false);
  const [editVisibleCount, setEditVisibleCount] = useState(50);

  // Inline Exam Metadata edit when specific source paper selected
  const [examEditMeta, setExamEditMeta] = useState<{
    titleBn: string;
    segmentId: string;
    durationMinutes: number;
    marksDistribution: string;
    negativeMarkPerWrong: number;
    status: Exam['status'];
  } | null>(null);

  // Live Exam Control Manager State
  const [examManageSearch, setExamManageSearch] = useState('');
  const [examManageSeg, setExamManageSeg] = useState('all');
  const [examManageStatus, setExamManageStatus] = useState<'all' | Exam['status']>('all');
  const [examManageLimit, setExamManageLimit] = useState(30);
  const [updatingExamId, setUpdatingExamId] = useState<string | null>(null);

  const liveExamCount = useMemo(() => exams.filter((e) => e.status === 'live').length, [exams]);

  const filteredManageExams = useMemo(() => {
    const q = examManageSearch.trim().toLowerCase();
    return exams.filter((ex) => {
      if (examManageSeg !== 'all' && ex.segmentId !== examManageSeg) return false;
      if (examManageStatus !== 'all' && ex.status !== examManageStatus) return false;
      if (q && !`${ex.titleBn} ${ex.titleEn} ${ex.id}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [exams, examManageSeg, examManageStatus, examManageSearch]);

  React.useEffect(() => {
    setExamManageLimit(30);
  }, [examManageSeg, examManageStatus, examManageSearch]);

  const singleWithExpCount = useMemo(
    () => singleDrafts.filter((d) => Boolean((d.explanation || '').trim())).length,
    [singleDrafts]
  );

  const uniqueSourceNames = useMemo(() => {
    const set = new Set<string>();
    questions.forEach((q) => {
      if (q.sourceName) set.add(q.sourceName);
    });
    return Array.from(set).sort();
  }, [questions]);

  const filteredQuestions = useMemo(() => {
    const s = editSearch.trim().toLowerCase();
    return questions.filter((q) => {
      if (editSegFilter !== 'all' && q.segmentId !== editSegFilter) return false;
      if (editSourceFilter !== 'all' && q.sourceName !== editSourceFilter) return false;
      if (s && !`${q.question} ${q.sourceName || ''} ${q.explanation || ''}`.toLowerCase().includes(s)) return false;
      return true;
    });
  }, [questions, editSegFilter, editSourceFilter, editSearch]);

  React.useEffect(() => {
    setEditVisibleCount(50);
  }, [editSegFilter, editSourceFilter, editSearch]);

  const matchedExamForSource = useMemo(() => {
    if (editSourceFilter === 'all') return null;
    return (
      exams.find(
        (ex) =>
          ex.titleBn === editSourceFilter ||
          ex.titleEn === editSourceFilter
      ) || null
    );
  }, [exams, editSourceFilter]);

  React.useEffect(() => {
    if (matchedExamForSource) {
      setExamEditMeta({
        titleBn: matchedExamForSource.titleBn,
        segmentId: matchedExamForSource.segmentId,
        durationMinutes: matchedExamForSource.durationMinutes,
        marksDistribution: matchedExamForSource.marksDistribution || String(matchedExamForSource.totalMarks),
        negativeMarkPerWrong: matchedExamForSource.negativeMarkPerWrong,
        status: matchedExamForSource.status,
      });
    } else {
      setExamEditMeta(null);
    }
  }, [matchedExamForSource]);

  // --- Auth Gate (Separate Admin Login — Strictly Max 2 Admins) ---
  if (!user || !isAdmin) {
    return (
      <div className="max-w-lg mx-auto py-8">
        <div className="bg-[#0b3624] border border-[#1e5c42]/70 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-5 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 flex items-center justify-center">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-white">
              {bn('অ্যাডমিন প্যানেল লগইন', 'Admin Panel Sign-In')}
            </h1>
            <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
              {bn(
                `অ্যাডমিন অ্যাক্সেস শুধুমাত্র সর্বোচ্চ ${MAX_TOTAL_ADMINS} জন অনুমোদিত ব্যক্তির জন্য সীমাবদ্ধ। প্রশ্নপত্র ও লাইভ এক্সাম পরিচালনার জন্য অনুমোদিত অ্যাডমিন Google অ্যাকাউন্ট দিয়ে লগইন করুন।`,
                `Admin access is strictly limited to ${MAX_TOTAL_ADMINS} authorized accounts. Sign in with an authorized Admin Google account to manage exams and questions.`
              )}
            </p>
          </div>

          {user && !isAdmin && (
            <div className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200 text-left space-y-2">
              <div>
                {bn(
                  `বর্তমান অ্যাকাউন্ট (${user.email}) শিক্ষার্থী হিসেবে লগইন করা আছে, অ্যাডমিন অনুমোদিত নয়।`,
                  `Signed in as ${user.email}, which is a student account without Admin privileges.`
                )}
              </div>
              <button
                type="button"
                onClick={() => navigate('dashboard')}
                className="underline font-bold text-indigo-300 hover:text-indigo-200"
              >
                {bn('শিক্ষার্থী ড্যাশবোর্ডে ফিরে যান →', 'Go to Student Dashboard →')}
              </button>
            </div>
          )}

          {authErrorHint && (
            <div className="p-3.5 rounded-xl bg-amber-950/40 border border-amber-500/40 text-xs text-amber-200 text-left leading-relaxed">
              {authErrorHint}
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => signInWithGoogle(Boolean(user), 'admin')}
              className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-sm flex items-center justify-center gap-3 transition-colors"
            >
              <span>{bn('Google দিয়ে অ্যাডমিন লগইন করুন', 'Continue with Google (Admin)')}</span>
            </button>
            <button
              type="button"
              onClick={() => signInWithGoogle(true, 'admin')}
              className="w-full py-2.5 px-4 rounded-xl bg-[#10452f] hover:bg-[#15573c] border border-[#1e5c42]/70 text-slate-200 font-semibold text-xs transition-colors"
            >
              {bn('অন্য Google অ্যাকাউন্ট নির্বাচন করুন', 'Switch Google Account')}
            </button>
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="w-full py-2 px-4 rounded-xl bg-[#062317] hover:bg-[#0d3b27] border border-[#1e5c42]/60 text-emerald-300 font-semibold text-xs transition-colors"
            >
              {bn('শিক্ষার্থী লগইন ও প্রোফাইলে যান (সীমাহীন)', 'Go to Student Login & Profile (Unlimited)')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const formatUploadSize = (bytes: number) => {
    if (!bytes) return '0 KB';
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  // --- Handlers: Single Converter ---
  const processSingleUploadedFile = async (file: File) => {
    if (file.size === 0) {
      showToast(bn('নির্বাচিত ফাইলটি খালি (0 KB)। অনুগ্রহ করে সঠিক PDF/ফাইল বেছে নিন।', 'Selected file is empty (0 KB).'), 'error');
      return;
    }
    setSingleUploadedFile(file);
    setUploadingTarget('single');
    const cleanTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    const targetTitle = singleSourceName.trim() || cleanTitle;
    if (!singleSourceName) setSingleSourceName(cleanTitle);
    showToast(
      bn(
        `ফাইল সংযুক্ত হয়েছে: ${file.name} (${formatUploadSize(file.size)}) — পড়া ও কনভার্ট চলছে...`,
        `File attached: ${file.name} — extracting...`
      ),
      'info'
    );
    setExtractProgress(bn('PDF/ফাইল বিশ্লেষণ ও কনভার্ট হচ্ছে...', 'Reading & converting file...'));

    const t0 = Date.now();
    let txt = '';
    let rawConcat = '';
    let pageDiags: PdfPageDiagnostic[] = [];
    let metaInfo = { pageCount: 1, unreadablePages: 0 };
    let readErrMsg = '';
    const aiBatches: AiBatchDiagnostic[] = [];
    try {
      try {
        txt = await extractTextFromUploadedFile(file, {
          pdfEngineMode,
          pdfOcrLang,
          pdfColMode,
          onProgress: setExtractProgress,
          onMeta: (info) => {
            metaInfo = info;
          },
          onPageDiagnostics: (pgs, rawAll) => {
            pageDiags = pgs;
            rawConcat = rawAll;
          },
        });
      } catch (readErr) {
        readErrMsg = readErr instanceof Error ? readErr.message : 'PDF reading error';
        console.warn('Local PDF extractor warning, trying AI rescue:', readErr);
      }

      if (txt) {
        setSingleRawText(txt);
      }

      const localMetaPre = detectExamMetadata(txt, targetTitle, 0, segments);
      const localDiag = txt
        ? parseMcqsLocallyWithDiagnostics(txt, localMetaPre.examName)
        : {
            drafts: [] as DraftQuestion[],
            normalizedText: '',
            answerKeyMap: {} as Record<string, OptionKey>,
            chunks: [],
            preprocessingStats: preprocessPdfTextForAi('').stats,
          };
      const localParsed = localDiag.drafts;
      const quality = evaluateExtractionQuality(
        localParsed,
        txt,
        metaInfo.pageCount,
        metaInfo.unreadablePages
      );
      const shouldTryAi = pdfEngineMode !== 'text' && quality.isLowQuality;

      if (localParsed.length > 0 && !shouldTryAi) {
        const finalMeta = detectExamMetadata(txt, localMetaPre.examName, localParsed.length, segments);
        const withExpCount = localParsed.filter((d) => Boolean((d.explanation || '').trim())).length;
        setSingleMeta(finalMeta);
        setSingleDrafts(localParsed);
        if (withExpCount > 0) setSingleIncludeExp(true);
        setLastDiagnostic({
          id: `diag-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString(),
          sourceMode: 'single_upload',
          fileName: file.name,
          fileSizeBytes: file.size,
          mimeType: file.type || 'application/pdf',
          engineMode: pdfEngineMode,
          colMode: pdfColMode,
          ocrLang: pdfOcrLang,
          executionPath: 'লোকাল PDF পার্সার',
          durationMs: Date.now() - t0,
          rawInputText: rawConcat || txt,
          normalizedInputText: localDiag.normalizedText,
          preprocessingStats: localDiag.preprocessingStats,
          pages: pageDiags,
          answerKeyMap: localDiag.answerKeyMap,
          chunks: localDiag.chunks,
          aiBatches,
          qualityCheck: quality,
          finalDrafts: localParsed,
          error: readErrMsg || undefined,
        });
        showToast(
          withExpCount > 0
            ? bn(
                `${localParsed.length} টি প্রশ্ন PDF থেকে কনভার্ট হয়েছে (${withExpCount} টিতে ব্যাখ্যা যুক্ত)!`,
                `${localParsed.length} MCQs converted (${withExpCount} with explanations)!`
              )
            : bn(`${localParsed.length} টি প্রশ্ন PDF থেকে স্বয়ংক্রিয়ভাবে কনভার্ট হয়েছে!`, `${localParsed.length} MCQs converted automatically!`),
          'success'
        );
        return;
      }

      // Automatic AI fallback if PDF is scanned / image-based / complex layout / custom Bengali encoding
      try {
        setExtractProgress(bn('AI দিয়ে স্মার্ট PDF কনভার্সন চলছে...', 'Running Gemini AI PDF extraction...'));
        const isPdfOrImg =
          /\.pdf$/i.test(file.name) || file.type === 'application/pdf' || file.type?.startsWith('image/');
        const hasReadableExtractedText =
          txt.trim().length >= 120 && metaInfo.unreadablePages === 0 && !/[\uFFFD\uE000-\uF8FF]/.test(txt);
        const sendPreprocessedTextToAi = hasReadableExtractedText || (!isPdfOrImg && txt.trim().length >= 20);
        const aiRes = await requestAiExtractMcqs({
          file: !sendPreprocessedTextToAi && isPdfOrImg ? file : undefined,
          text: sendPreprocessedTextToAi ? txt : undefined,
          examName: targetTitle,
          segments,
          onProgress: setExtractProgress,
          onDiagnostic: (b) => aiBatches.push(b),
        });
        if (aiRes.rawText) setSingleRawText(aiRes.rawText);
        const chosenDrafts = aiRes.drafts.length >= localParsed.length && aiRes.drafts.length > 0 ? aiRes.drafts : localParsed;
        setLastDiagnostic({
          id: `diag-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString(),
          sourceMode: 'single_upload',
          fileName: file.name,
          fileSizeBytes: file.size,
          mimeType: file.type || 'application/pdf',
          engineMode: pdfEngineMode,
          colMode: pdfColMode,
          ocrLang: pdfOcrLang,
          executionPath: aiBatches.some((b) => b.mode === 'page_images')
            ? 'লোকাল দুর্বল -> AI ৩-পৃষ্ঠা JPEG ব্যাচ'
            : sendPreprocessedTextToAi
              ? 'প্রি-প্রসেসড টেক্সট -> AI এক্সট্র্যাক্ট'
              : 'লোকাল দুর্বল -> AI ডাইরেক্ট এক্সট্র্যাক্ট',
          durationMs: Date.now() - t0,
          rawInputText: rawConcat || txt,
          normalizedInputText: aiRes.rawText || localDiag.normalizedText,
          preprocessingStats: localDiag.preprocessingStats,
          pages: pageDiags,
          answerKeyMap: localDiag.answerKeyMap,
          chunks: localDiag.chunks,
          aiBatches,
          qualityCheck: quality,
          finalDrafts: chosenDrafts,
          error: readErrMsg || undefined,
        });
        if (aiRes.drafts.length >= localParsed.length && aiRes.drafts.length > 0) {
          setSingleDrafts(aiRes.drafts);
          setSingleMeta(aiRes.meta);
          if (!singleSourceName) setSingleSourceName(aiRes.meta.examName);
          const withExpCount = aiRes.drafts.filter((d) => Boolean((d.explanation || '').trim())).length;
          if (withExpCount > 0) setSingleIncludeExp(true);
          showToast(
            bn(`AI দিয়ে ${aiRes.drafts.length} টি প্রশ্ন কনভার্ট হয়েছে!`, `AI converted ${aiRes.drafts.length} MCQs!`),
            'success'
          );
        } else if (localParsed.length > 0) {
          const finalMeta = detectExamMetadata(txt, localMetaPre.examName, localParsed.length, segments);
          setSingleMeta(finalMeta);
          setSingleDrafts(localParsed);
          showToast(bn(`${localParsed.length} টি প্রশ্ন PDF থেকে কনভার্ট হয়েছে!`, `${localParsed.length} MCQs converted!`), 'success');
        } else {
          showToast(
            bn('ফাইলটি সংযুক্ত ও পড়া হয়েছে, কিন্তু কোনো MCQ ফরম্যাট পাওয়া যায়নি। ডায়াগনস্টিক ট্যাবে বিস্তারিত দেখুন।', 'File read, but no MCQs detected.'),
            'error'
          );
        }
      } catch (aiErr) {
        const errMsg = aiErr instanceof Error ? aiErr.message : bn('PDF কনভার্ট করতে সমস্যা হয়েছে।', 'Failed to convert PDF.');
        setLastDiagnostic({
          id: `diag-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString(),
          sourceMode: 'single_upload',
          fileName: file.name,
          fileSizeBytes: file.size,
          mimeType: file.type || 'application/pdf',
          engineMode: pdfEngineMode,
          colMode: pdfColMode,
          ocrLang: pdfOcrLang,
          executionPath: 'লোকাল -> AI ব্যর্থ',
          durationMs: Date.now() - t0,
          rawInputText: rawConcat || txt,
          normalizedInputText: localDiag.normalizedText,
          pages: pageDiags,
          answerKeyMap: localDiag.answerKeyMap,
          chunks: localDiag.chunks,
          aiBatches,
          qualityCheck: quality,
          finalDrafts: localParsed,
          error: errMsg,
        });
        if (localParsed.length > 0) {
          const finalMeta = detectExamMetadata(txt, localMetaPre.examName, localParsed.length, segments);
          setSingleMeta(finalMeta);
          setSingleDrafts(localParsed);
          showToast(bn(`${localParsed.length} টি প্রশ্ন PDF থেকে কনভার্ট হয়েছে!`, `${localParsed.length} MCQs converted!`), 'success');
        } else {
          showToast(errMsg, 'error');
        }
      }
    } finally {
      setUploadingTarget((prev) => (prev === 'single' ? null : prev));
      setExtractProgress('');
    }
  };

  const handleSingleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    try {
      await processSingleUploadedFile(file);
    } finally {
      inputEl.value = '';
    }
  };

  const handleInsertSamplePaste = () => {
    const sample = `১. বাংলাদেশের সংবিধান কবে কার্যকর হয়?
ক) ৪ নভেম্বর ১৯৭২
খ) ১৬ ডিসেম্বর ১৯৭২
গ) ২৬ মার্চ ১৯৭১
ঘ) ১০ জানুয়ারি ১৯৭২
উত্তর: খ
ব্যাখ্যা: ১৯৭২ সালের ৪ নভেম্বর গণপরিষদে বাংলাদেশের সংবিধান গৃহীত হয় এবং ১৬ ডিসেম্বর ১৯৭২ (প্রথম বিজয় দিবস) থেকে কার্যকর হয়।

2. Choose the correct passive form of "Who taught you English?"
A) By whom you were taught English?
B) By whom were you taught English?
C) Who was taught you English?
D) Whom were you taught English?
Ans: B
Explanation: Interrogative 'Who' changes to 'By whom', followed by auxiliary 'were' before the subject 'you' and past participle 'taught'.

3. If x + y = 10 and xy = 21, what is the value of x² + y²? (∠A = 90°, √16 = 4)
a) 48  b) 58  c) 79  d) 100
উত্তর: b। ব্যাখ্যা: x² + y² = (x + y)² - 2xy = 10² - 2 × 21 = 100 - 42 = 58।`;
    setSingleRawText(sample);
    if (!singleSourceName.trim()) {
      setSingleSourceName('বিসিএস ও জব প্রস্তুতি নমুনা সেট (বাংলা + English + Math)');
    }
    showToast(bn('নমুনা বাংলা, ইংরেজি ও গণিত MCQ বসানো হয়েছে — এখন "প্রশ্ন ও ব্যাখ্যা এক্সট্র্যাক্ট করুন" চাপুন।', 'Sample MCQs inserted.'), 'info');
  };

  const applyExtractedDrafts = (incoming: DraftQuestion[], meta: PaperMeta, viaAi = false) => {
    const incomingWithExp = incoming.filter((d) => Boolean((d.explanation || '').trim())).length;
    if (appendPasteDrafts && singleDrafts.length > 0) {
      const mergedCount = singleDrafts.length + incoming.length;
      setSingleDrafts((prev) => [...prev, ...incoming]);
      setSingleMeta((prev) => ({
        ...prev,
        totalMarks: mergedCount,
        marksDistribution: `মোট নম্বর: ${mergedCount}`,
      }));
    } else {
      setSingleMeta(meta);
      if (!singleSourceName) setSingleSourceName(meta.examName);
      setSingleDrafts(incoming);
    }
    if (incomingWithExp > 0) {
      setSingleIncludeExp(true);
    }
    const modePrefix = viaAi ? 'AI দিয়ে ' : '';
    if (incomingWithExp > 0) {
      showToast(
        bn(
          `${modePrefix}${incoming.length} টি প্রশ্ন এক্সট্র্যাক্ট হয়েছে (${incomingWithExp} টিতে ব্যাখ্যা সরাসরি যুক্ত হয়েছে)!`,
          `${incoming.length} MCQs extracted (${incomingWithExp} with explanations linked)!`
        ),
        'success'
      );
    } else {
      showToast(
        bn(`${modePrefix}${incoming.length} টি প্রশ্ন এক্সট্র্যাক্ট হয়েছে!`, `${incoming.length} questions extracted!`),
        'success'
      );
    }
  };

  const handleExtractSingleMcqs = async () => {
    if (!singleRawText.trim() && !singleUploadedFile) {
      showToast(bn('আগে টেক্সট পেস্ট করুন অথবা PDF আপলোড করুন।', 'Paste text or upload a PDF first.'), 'error');
      return;
    }
    if (!singleRawText.trim() && singleUploadedFile) {
      await processSingleUploadedFile(singleUploadedFile);
      return;
    }
    const t0 = Date.now();
    const metaPre = detectExamMetadata(singleRawText, singleSourceName, 0, segments);
    const diagRes = parseMcqsLocallyWithDiagnostics(singleRawText, metaPre.examName);
    const parsed = diagRes.drafts;
    const quality = evaluateExtractionQuality(parsed, diagRes.normalizedText, 1, 0);
    if (parsed.length > 0) {
      setLastDiagnostic({
        id: `diag-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        sourceMode: 'single_paste',
        fileName: singleUploadedFile?.name,
        fileSizeBytes: singleUploadedFile?.size,
        mimeType: singleUploadedFile?.type || 'text/plain',
        engineMode: pdfEngineMode,
        colMode: pdfColMode,
        ocrLang: pdfOcrLang,
        executionPath: 'পেস্ট টেক্সট -> লোকাল পার্সার',
        durationMs: Date.now() - t0,
        rawInputText: singleRawText,
        normalizedInputText: diagRes.normalizedText,
        preprocessingStats: diagRes.preprocessingStats,
        pages: [],
        answerKeyMap: diagRes.answerKeyMap,
        chunks: diagRes.chunks,
        aiBatches: [],
        qualityCheck: quality,
        finalDrafts: parsed,
      });
      const meta = detectExamMetadata(singleRawText, metaPre.examName, parsed.length, segments);
      applyExtractedDrafts(parsed, meta, false);
      return;
    }
    // Fallback to Gemini AI text extraction if local parser found 0
    await handleAiSmartExtractSingle();
  };

  const handleAiSmartExtractSingle = async () => {
    const canUseFile =
      Boolean(singleUploadedFile) &&
      (/\.pdf$/i.test(singleUploadedFile!.name) ||
        singleUploadedFile!.type === 'application/pdf' ||
        singleUploadedFile!.type?.startsWith('image/'));

    if (!singleRawText.trim() && !canUseFile) {
      showToast(bn('আগে টেক্সট পেস্ট করুন অথবা PDF আপলোড করুন।', 'Paste text or upload a PDF first.'), 'error');
      return;
    }
    setExtractProgress(bn('AI দিয়ে স্মার্ট প্রশ্ন এক্সট্র্যাক্ট হচ্ছে...', 'Extracting MCQs with Gemini AI...'));
    const t0 = Date.now();
    const aiBatches: AiBatchDiagnostic[] = [];
    const localDiag = singleRawText.trim()
      ? parseMcqsLocallyWithDiagnostics(singleRawText, singleSourceName || 'AI Smart Extract')
      : {
          drafts: [],
          normalizedText: '',
          answerKeyMap: {} as Record<string, OptionKey>,
          chunks: [],
          preprocessingStats: preprocessPdfTextForAi('').stats,
        };
    const quality = evaluateExtractionQuality(localDiag.drafts, localDiag.normalizedText, 1, 0);

    try {
      const hasReadableBoxText =
        singleRawText.trim().length >= 120 && !/[\uFFFD\uE000-\uF8FF]/.test(singleRawText);
      const preferFile = canUseFile && !hasReadableBoxText;
      const aiRes = await requestAiExtractMcqs({
        file: preferFile ? singleUploadedFile! : undefined,
        text: preferFile ? undefined : localDiag.normalizedText || singleRawText.trim() || undefined,
        examName: singleSourceName,
        segments,
        onProgress: setExtractProgress,
        onDiagnostic: (b) => aiBatches.push(b),
      });
      if (aiRes.rawText && (!singleRawText.trim() || canUseFile)) {
        setSingleRawText(aiRes.rawText);
      }
      setLastDiagnostic({
        id: `diag-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        sourceMode: canUseFile ? 'single_upload' : 'single_paste',
        fileName: singleUploadedFile?.name,
        fileSizeBytes: singleUploadedFile?.size,
        mimeType: singleUploadedFile?.type || 'text/plain',
        engineMode: pdfEngineMode,
        colMode: pdfColMode,
        ocrLang: pdfOcrLang,
        executionPath: preferFile ? 'ম্যানুয়াল AI স্মার্ট কনভার্ট (ফাইল)' : 'প্রি-প্রসেসড টেক্সট -> AI স্মার্ট কনভার্ট',
        durationMs: Date.now() - t0,
        rawInputText: singleRawText,
        normalizedInputText: aiRes.rawText || localDiag.normalizedText,
        preprocessingStats: localDiag.preprocessingStats,
        pages: [],
        answerKeyMap: localDiag.answerKeyMap,
        chunks: localDiag.chunks,
        aiBatches,
        qualityCheck: quality,
        finalDrafts: aiRes.drafts,
      });
      if (aiRes.drafts.length > 0) {
        applyExtractedDrafts(aiRes.drafts, aiRes.meta, true);
      } else {
        showToast(bn('কোনো MCQ পাওয়া যায়নি।', 'No MCQs found.'), 'error');
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'AI extraction failed';
      setLastDiagnostic({
        id: `diag-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        sourceMode: canUseFile ? 'single_upload' : 'single_paste',
        fileName: singleUploadedFile?.name,
        fileSizeBytes: singleUploadedFile?.size,
        mimeType: singleUploadedFile?.type || 'text/plain',
        engineMode: pdfEngineMode,
        colMode: pdfColMode,
        ocrLang: pdfOcrLang,
        executionPath: 'AI স্মার্ট কনভার্ট ব্যর্থ',
        durationMs: Date.now() - t0,
        rawInputText: singleRawText,
        normalizedInputText: localDiag.normalizedText,
        pages: [],
        answerKeyMap: localDiag.answerKeyMap,
        chunks: localDiag.chunks,
        aiBatches,
        qualityCheck: quality,
        finalDrafts: [],
        error: errMsg,
      });
      showToast(errMsg, 'error');
    } finally {
      setExtractProgress('');
    }
  };

  const handleAddEmptyDraft = () => {
    const examTitle = singleSourceName || singleMeta.examName || 'চাকরি পরীক্ষার প্রশ্নপত্র';
    const draft: DraftQuestion = {
      id: `q-manual-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      segmentId: singleMeta.segmentId || 'seg-bcs',
      question: '',
      options: { A: '', B: '', C: '', D: '' },
      correctAnswer: 'A',
      explanation: '',
      autoExplanation: '',
      showExp: true,
      sourceName: examTitle,
      googleSearchUrl: 'https://www.google.com',
      needsVerify: false,
      publicationStatus: 'published',
    };
    setSingleDrafts((prev) => [...prev, draft]);
  };

  const handleToggleAllDraftExp = () => {
    const allOpen = singleDrafts.length > 0 && singleDrafts.every((d) => d.showExp);
    const nextState = !allOpen;
    setSingleIncludeExp(nextState);
    setSingleDrafts((prev) =>
      prev.map((d) => ({
        ...d,
        showExp: nextState,
        explanation:
          nextState && !(d.explanation || '').trim()
            ? d.autoExplanation || buildAutoExplanation(d, singleMeta.examName || singleSourceName)
            : d.explanation,
      }))
    );
  };

  const handleGenerateSingleAiExplanations = async () => {
    if (!singleDrafts.length) return;
    const targets = singleDrafts.filter(
      (d) => !(d.explanation || '').trim() || isPlaceholderExplanation(d.explanation)
    );
    if (!targets.length) {
      setSingleDrafts((prev) => prev.map((d) => ({ ...d, showExp: true })));
      showToast(
        bn(
          'সব প্রশ্নেই আপনার পেস্ট করা/লিখিত ব্যাখ্যা আগে থেকেই যুক্ত আছে!',
          'All questions already have pasted/custom explanations!'
        ),
        'info'
      );
      return;
    }
    setSingleAiLoading(true);
    try {
      const results = await requestAiExplanationsBatch(
        targets.map((d) => ({
          id: d.id,
          question: d.question,
          options: d.options,
          correctAnswer: d.correctAnswer,
          examName: singleMeta.examName || singleSourceName,
        }))
      );
      const map = new Map(results.map((r) => [r.id, r.explanation]));
      setSingleDrafts((prev) =>
        prev.map((d) => {
          const aiExp = map.get(d.id);
          return aiExp ? { ...d, explanation: aiExp, showExp: true } : d;
        })
      );
      setSingleIncludeExp(true);
      showToast(
        bn(
          `${results.length} টি ফাঁকা প্রশ্নের AI ব্যাখ্যা তৈরি হয়েছে (পেস্ট করা ব্যাখ্যা সুরক্ষিত আছে)!`,
          `Generated ${results.length} AI explanations!`
        ),
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'AI explanation failed', 'error');
    } finally {
      setSingleAiLoading(false);
    }
  };

  const handlePublishSingleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    const validDrafts = singleDrafts.filter((d) => d.question.trim().length >= 2);
    if (!validDrafts.length) {
      showToast(bn('প্রকাশের জন্য কমপক্ষে ১টি বৈধ প্রশ্ন থাকতে হবে।', 'Need at least 1 valid question.'), 'error');
      return;
    }
    setPublishingSingle(true);
    try {
      const examTitle = singleMeta.examName.trim() || singleSourceName.trim() || 'মডেল টেস্ট';
      const totalMarks = parseTotalMarks(singleMeta.marksDistribution, validDrafts.length);
      const passingMarks = Math.max(1, Math.min(totalMarks, Math.round(totalMarks * 0.4)));
      const nowIso = new Date().toISOString();

      const validSegId = segments.some((s) => s.id === singleMeta.segmentId) ? singleMeta.segmentId : 'seg-other';
      const finalQuestions: Question[] = validDrafts.map((d) => {
        const cleanQuestionText = stripLeadingQuestionNumber(d.question.trim()) || d.question.trim();
        const expText =
          (d.explanation || '').trim() ||
          (d.showExp ? d.autoExplanation || buildAutoExplanation(d, examTitle) : '');
        return {
          id: d.id,
          segmentId: validSegId,
          question: cleanQuestionText,
          options: {
            A: d.options.A.trim() || '-',
            B: d.options.B.trim() || '-',
            C: d.options.C.trim() || '-',
            D: d.options.D.trim() || '-',
          },
          correctAnswer: d.correctAnswer,
          explanation: expText,
          hideExplanation: !expText,
          marksDistribution: singleMeta.marksDistribution,
          sourceName: examTitle,
          sourceUrl: d.googleSearchUrl || makeGoogleVerifyUrl(d.question, d.options),
          googleSearchUrl: d.googleSearchUrl || makeGoogleVerifyUrl(d.question, d.options),
          createdAt: nowIso,
          publicationStatus: 'published',
          isPreviousYear: validSegId === 'seg-previous',
        };
      });

      const baseExamId = `exam-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      let allPublishedOk = true;
      for (let start = 0; start < finalQuestions.length; start += 500) {
        const qChunk = finalQuestions.slice(start, start + 500);
        const partIdx = Math.floor(start / 500) + 1;
        const partTitle = finalQuestions.length > 500 ? `${examTitle} (অংশ ${partIdx})` : examTitle;
        const chunkMarks =
          finalQuestions.length > 500 ? qChunk.length : Math.min(1000, totalMarks);
        const chunkPass = Math.max(1, Math.min(chunkMarks, Math.round(chunkMarks * 0.4)));
        const newExam: Exam = {
          id: partIdx === 1 ? baseExamId : `${baseExamId}-p${partIdx}`,
          titleBn: partTitle,
          titleEn: partTitle,
          segmentId: validSegId,
          questionIds: qChunk.map((q) => q.id),
          totalQuestions: qChunk.length,
          totalMarks: chunkMarks,
          marksDistribution: finalQuestions.length > 500 ? `মোট নম্বর: ${chunkMarks}` : singleMeta.marksDistribution,
          durationMinutes: Math.max(1, Math.min(600, Number(singleMeta.durationMinutes) || 60)),
          negativeMarkPerWrong: Math.max(0, Math.min(10, Number(singleMeta.negativeMark) || 0)),
          passingMarks: chunkPass,
          randomQuestionOrder: false,
          randomOptionOrder: false,
          maxAttempts: 10,
          instructionsBn: `মোট প্রশ্ন: ${qChunk.length}টি। সময়: ${singleMeta.durationMinutes} মিনিট। নেগেটিভ মার্ক: ${singleMeta.negativeMark}।`,
          instructionsEn: `Total questions: ${qChunk.length}. Duration: ${singleMeta.durationMinutes} min. Negative mark: ${singleMeta.negativeMark}.`,
          status: verifyStatus,
          featured: true,
        };
        const ok = await publishQuestionsAndExam(qChunk, newExam);
        if (!ok) {
          allPublishedOk = false;
          break;
        }
      }
      if (allPublishedOk) {
        setVerifyModalOpen(false);
        setSingleDrafts([]);
        setSingleRawText('');
        setSingleUploadedFile(null);
        showToast(bn(`${finalQuestions.length}টি প্রশ্ন ও পরীক্ষা ক্লাউডে প্রকাশিত হয়েছে!`, 'Published to Firebase!'), 'success');
      }
    } finally {
      setPublishingSingle(false);
    }
  };

  // --- Handlers: Bulk Converter ---
  const processBulkUploadedFile = async (file: File) => {
    if (file.size === 0) {
      showToast(bn('নির্বাচিত ফাইলটি খালি (0 KB)। অনুগ্রহ করে সঠিক PDF/ফাইল বেছে নিন।', 'Selected file is empty (0 KB).'), 'error');
      return;
    }
    setBulkUploadedFile(file);
    setUploadingTarget('bulk');
    const cleanTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    const targetTitle = bulkFallbackTitle.trim() || cleanTitle;
    if (!bulkFallbackTitle) setBulkFallbackTitle(cleanTitle);
    showToast(
      bn(
        `বাল্ক ফাইল সংযুক্ত হয়েছে: ${file.name} (${formatUploadSize(file.size)}) — কনভার্ট চলছে...`,
        `Bulk file attached: ${file.name} — extracting...`
      ),
      'info'
    );
    setExtractProgress(bn('বাল্ক PDF প্রসেস ও কনভার্ট হচ্ছে...', 'Reading & splitting bulk PDF...'));

    const t0 = Date.now();
    let txt = '';
    let rawConcat = '';
    let pageDiags: PdfPageDiagnostic[] = [];
    let metaInfo = { pageCount: 1, unreadablePages: 0 };
    let readErrMsg = '';
    const aiBatches: AiBatchDiagnostic[] = [];
    try {
      try {
        txt = await extractTextFromUploadedFile(file, {
          pdfEngineMode,
          pdfOcrLang,
          pdfColMode,
          onProgress: setExtractProgress,
          onMeta: (info) => {
            metaInfo = info;
          },
          onPageDiagnostics: (pgs, rawAll) => {
            pageDiags = pgs;
            rawConcat = rawAll;
          },
        });
      } catch (err) {
        readErrMsg = err instanceof Error ? err.message : 'Bulk PDF reading warning';
        console.warn('Bulk local PDF warning, trying AI rescue:', err);
      }

      if (txt) setBulkRawText(txt);

      const localDiag = txt
        ? parseMcqsLocallyWithDiagnostics(txt, targetTitle)
        : {
            drafts: [],
            normalizedText: '',
            answerKeyMap: {} as Record<string, OptionKey>,
            chunks: [],
            preprocessingStats: preprocessPdfTextForAi('').stats,
          };
      const papers = txt ? splitBulkPapers(txt, targetTitle, segments) : [];
      const totalLocalBulkQs = papers.flatMap((p) => p.questions);
      const quality = evaluateExtractionQuality(
        totalLocalBulkQs,
        txt,
        metaInfo.pageCount,
        metaInfo.unreadablePages
      );
      const localHasStrongMulti =
        papers.length > 0 &&
        totalLocalBulkQs.length >= 10 &&
        metaInfo.unreadablePages === 0 &&
        !/[\uFFFD\uE000-\uF8FF]/.test(txt);
      const shouldTryAi = pdfEngineMode !== 'text' && !localHasStrongMulti && (papers.length === 0 || quality.isLowQuality);

      if (papers.length > 0 && !shouldTryAi) {
        setBulkPapers(papers);
        setLastDiagnostic({
          id: `diag-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString(),
          sourceMode: 'bulk_upload',
          fileName: file.name,
          fileSizeBytes: file.size,
          mimeType: file.type || 'application/pdf',
          engineMode: pdfEngineMode,
          colMode: pdfColMode,
          ocrLang: pdfOcrLang,
          executionPath: `বাল্ক লোকাল পার্সার (${papers.length} সেট)`,
          durationMs: Date.now() - t0,
          rawInputText: rawConcat || txt,
          normalizedInputText: localDiag.normalizedText,
          preprocessingStats: localDiag.preprocessingStats,
          pages: pageDiags,
          answerKeyMap: localDiag.answerKeyMap,
          chunks: localDiag.chunks,
          aiBatches,
          qualityCheck: quality,
          finalDrafts: totalLocalBulkQs,
          error: readErrMsg || undefined,
        });
        showToast(bn(`${papers.length} টি প্রশ্নপত্র আলাদা হয়েছে!`, `${papers.length} papers converted!`), 'success');
        return;
      }

      try {
        setExtractProgress(bn('AI দিয়ে বাল্ক PDF থেকে সম্পূর্ণ প্রশ্নপত্র আলাদা হচ্ছে...', 'Extracting all bulk papers via AI...'));
        const isPdfOrImg =
          /\.pdf$/i.test(file.name) || file.type === 'application/pdf' || file.type?.startsWith('image/');
        const hasReadableExtractedText =
          txt.trim().length >= 120 && metaInfo.unreadablePages === 0 && !/[\uFFFD\uE000-\uF8FF]/.test(txt);
        const sendPreprocessedTextToAi = hasReadableExtractedText || (!isPdfOrImg && txt.trim().length >= 20);
        const aiRes = await requestAiExtractMcqs({
          file: !sendPreprocessedTextToAi && isPdfOrImg ? file : undefined,
          text: sendPreprocessedTextToAi ? txt : undefined,
          examName: targetTitle,
          segments,
          bulkMode: true,
          onProgress: setExtractProgress,
          onDiagnostic: (b) => aiBatches.push(b),
        });
        if (aiRes.rawText) setBulkRawText(aiRes.rawText);

        const aiPapers =
          aiRes.papers && aiRes.papers.length > 0
            ? aiRes.papers
            : aiRes.drafts.length > 0
              ? groupDraftsIntoBulkPapers(aiRes.drafts, targetTitle, segments, aiRes.rawText)
              : [];

        const keepLocalInstead =
          papers.length > 0 &&
          totalLocalBulkQs.length > aiRes.drafts.length * 1.15 &&
          metaInfo.unreadablePages === 0 &&
          !/[\uFFFD\uE000-\uF8FF]/.test(txt);

        const chosenPapers = keepLocalInstead ? papers : aiPapers.length > 0 ? aiPapers : papers;
        const chosenDrafts = keepLocalInstead
          ? totalLocalBulkQs
          : aiRes.drafts.length > 0
            ? aiRes.drafts
            : totalLocalBulkQs;

        setLastDiagnostic({
          id: `diag-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString(),
          sourceMode: 'bulk_upload',
          fileName: file.name,
          fileSizeBytes: file.size,
          mimeType: file.type || 'application/pdf',
          engineMode: pdfEngineMode,
          colMode: pdfColMode,
          ocrLang: pdfOcrLang,
          executionPath: keepLocalInstead
            ? `বাল্ক লোকাল সংরক্ষিত (${papers.length} সেট, ${totalLocalBulkQs.length} প্রশ্ন)`
            : sendPreprocessedTextToAi
              ? `প্রি-প্রসেসড টেক্সট -> বাল্ক AI (${chosenPapers.length} সেট)`
              : `বাল্ক AI পেজ-ইমেজ (${chosenPapers.length} সেট)`,
          durationMs: Date.now() - t0,
          rawInputText: rawConcat || txt,
          normalizedInputText: aiRes.rawText || localDiag.normalizedText,
          preprocessingStats: localDiag.preprocessingStats,
          pages: pageDiags,
          answerKeyMap: localDiag.answerKeyMap,
          chunks: localDiag.chunks,
          aiBatches,
          qualityCheck: quality,
          finalDrafts: chosenDrafts,
          error: readErrMsg || undefined,
        });

        if (chosenPapers.length > 0) {
          setBulkPapers(chosenPapers);
          const totalOut = chosenPapers.reduce((acc, p) => acc + p.questions.length, 0);
          showToast(
            bn(
              `${chosenPapers.length} টি প্রশ্নপত্র (মোট ${totalOut}টি প্রশ্ন) আলাদা করা হয়েছে!`,
              `Separated ${chosenPapers.length} question papers (${totalOut} MCQs)!`
            ),
            'success'
          );
        } else {
          showToast(bn('ফাইলটি সংযুক্ত হয়েছে, কিন্তু কোনো প্রশ্নপত্র আলাদা করা যায়নি।', 'Could not detect question papers.'), 'error');
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Bulk extraction error';
        setLastDiagnostic({
          id: `diag-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString(),
          sourceMode: 'bulk_upload',
          fileName: file.name,
          fileSizeBytes: file.size,
          mimeType: file.type || 'application/pdf',
          engineMode: pdfEngineMode,
          colMode: pdfColMode,
          ocrLang: pdfOcrLang,
          executionPath: 'বাল্ক AI ব্যর্থ',
          durationMs: Date.now() - t0,
          rawInputText: rawConcat || txt,
          normalizedInputText: localDiag.normalizedText,
          pages: pageDiags,
          answerKeyMap: localDiag.answerKeyMap,
          chunks: localDiag.chunks,
          aiBatches,
          qualityCheck: quality,
          finalDrafts: totalLocalBulkQs,
          error: errMsg,
        });
        if (papers.length > 0) {
          setBulkPapers(papers);
          showToast(bn(`${papers.length} টি প্রশ্নপত্র কনভার্ট হয়েছে!`, `${papers.length} papers converted!`), 'success');
        } else {
          showToast(errMsg, 'error');
        }
      }
    } finally {
      setUploadingTarget((prev) => (prev === 'bulk' ? null : prev));
      setExtractProgress('');
    }
  };

  const handleBulkFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    try {
      await processBulkUploadedFile(file);
    } finally {
      inputEl.value = '';
    }
  };

  const handleSplitBulk = async () => {
    if (!bulkRawText.trim() && !bulkUploadedFile) {
      showToast(bn('বাল্ক টেক্সট লিখুন বা PDF আপলোড করুন।', 'Paste text or upload a PDF first.'), 'error');
      return;
    }
    if (!bulkRawText.trim() && bulkUploadedFile) {
      await processBulkUploadedFile(bulkUploadedFile);
      return;
    }
    const t0 = Date.now();
    const localDiag = bulkRawText.trim()
      ? parseMcqsLocallyWithDiagnostics(bulkRawText, bulkFallbackTitle || 'Bulk')
      : { drafts: [], normalizedText: '', answerKeyMap: {} as Record<string, OptionKey>, chunks: [] };
    const papers = bulkRawText.trim() ? splitBulkPapers(bulkRawText, bulkFallbackTitle, segments) : [];
    const allQs = papers.flatMap((p) => p.questions);
    const quality = evaluateExtractionQuality(allQs, localDiag.normalizedText, 1, 0);
    if (papers.length > 0) {
      setBulkPapers(papers);
      setLastDiagnostic({
        id: `diag-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        sourceMode: 'bulk_paste',
        fileName: bulkUploadedFile?.name,
        fileSizeBytes: bulkUploadedFile?.size,
        mimeType: bulkUploadedFile?.type || 'text/plain',
        engineMode: pdfEngineMode,
        colMode: pdfColMode,
        ocrLang: pdfOcrLang,
        executionPath: `বাল্ক টেক্সট স্প্লিট (${papers.length} সেট)`,
        durationMs: Date.now() - t0,
        rawInputText: bulkRawText,
        normalizedInputText: localDiag.normalizedText,
        pages: [],
        answerKeyMap: localDiag.answerKeyMap,
        chunks: localDiag.chunks,
        aiBatches: [],
        qualityCheck: quality,
        finalDrafts: allQs,
      });
      showToast(bn(`${papers.length} টি প্রশ্নপত্র আলাদা করা হয়েছে!`, `${papers.length} question papers detected!`), 'success');
      return;
    }
    await handleBulkAiSmartExtract();
  };

  const handleBulkAiSmartExtract = async () => {
    const canUseFile =
      Boolean(bulkUploadedFile) &&
      (/\.pdf$/i.test(bulkUploadedFile!.name) ||
        bulkUploadedFile!.type === 'application/pdf' ||
        bulkUploadedFile!.type?.startsWith('image/'));
    if (!bulkRawText.trim() && !canUseFile) {
      showToast(bn('বাল্ক টেক্সট লিখুন বা PDF আপলোড করুন।', 'Paste text or upload a PDF first.'), 'error');
      return;
    }
    setExtractProgress(bn('AI দিয়ে বাল্ক প্রশ্নপত্র আলাদা হচ্ছে...', 'Extracting bulk papers with Gemini AI...'));
    const t0 = Date.now();
    const aiBatches: AiBatchDiagnostic[] = [];
    const localDiag = bulkRawText.trim()
      ? parseMcqsLocallyWithDiagnostics(bulkRawText, bulkFallbackTitle || 'Bulk')
      : {
          drafts: [],
          normalizedText: '',
          answerKeyMap: {} as Record<string, OptionKey>,
          chunks: [],
          preprocessingStats: preprocessPdfTextForAi('').stats,
        };
    const existingQs = bulkPapers.flatMap((p) => p.questions);
    const quality = evaluateExtractionQuality(existingQs, localDiag.normalizedText, 1, 0);

    try {
      const hasReadableBoxText =
        bulkRawText.trim().length >= 120 && !/[\uFFFD\uE000-\uF8FF]/.test(bulkRawText);
      const preferFile = canUseFile && !hasReadableBoxText;
      const aiRes = await requestAiExtractMcqs({
        file: preferFile ? bulkUploadedFile! : undefined,
        text: preferFile ? undefined : localDiag.normalizedText || bulkRawText.trim() || undefined,
        examName: bulkFallbackTitle,
        segments,
        bulkMode: true,
        onProgress: setExtractProgress,
        onDiagnostic: (b) => aiBatches.push(b),
      });
      if (aiRes.rawText && (!bulkRawText.trim() || canUseFile)) setBulkRawText(aiRes.rawText);

      const aiPapers =
        aiRes.papers && aiRes.papers.length > 0
          ? aiRes.papers
          : aiRes.drafts.length > 0
            ? groupDraftsIntoBulkPapers(aiRes.drafts, bulkFallbackTitle, segments, aiRes.rawText)
            : [];

      setLastDiagnostic({
        id: `diag-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        sourceMode: canUseFile ? 'bulk_upload' : 'bulk_paste',
        fileName: bulkUploadedFile?.name,
        fileSizeBytes: bulkUploadedFile?.size,
        mimeType: bulkUploadedFile?.type || 'text/plain',
        engineMode: pdfEngineMode,
        colMode: pdfColMode,
        ocrLang: pdfOcrLang,
        executionPath: preferFile
          ? `বাল্ক AI স্মার্ট কনভার্ট (${aiPapers.length} সেট)`
          : `প্রি-প্রসেসড টেক্সট -> বাল্ক AI (${aiPapers.length} সেট)`,
        durationMs: Date.now() - t0,
        rawInputText: bulkRawText,
        normalizedInputText: aiRes.rawText || localDiag.normalizedText,
        preprocessingStats: localDiag.preprocessingStats,
        pages: [],
        answerKeyMap: localDiag.answerKeyMap,
        chunks: localDiag.chunks,
        aiBatches,
        qualityCheck: quality,
        finalDrafts: aiRes.drafts,
      });

      if (aiPapers.length > 0) {
        setBulkPapers(aiPapers);
        const totalOut = aiPapers.reduce((acc, p) => acc + p.questions.length, 0);
        showToast(
          bn(
            `AI দিয়ে ${aiPapers.length} টি প্রশ্নপত্র (মোট ${totalOut}টি প্রশ্ন) আলাদা হয়েছে!`,
            `AI extracted ${aiPapers.length} papers (${totalOut} MCQs)!`
          ),
          'success'
        );
      } else {
        showToast(bn('কোনো প্রশ্নপত্র আলাদা করা যায়নি।', 'Could not detect question papers.'), 'error');
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Bulk AI extraction error';
      setLastDiagnostic({
        id: `diag-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        sourceMode: canUseFile ? 'bulk_upload' : 'bulk_paste',
        fileName: bulkUploadedFile?.name,
        fileSizeBytes: bulkUploadedFile?.size,
        mimeType: bulkUploadedFile?.type || 'text/plain',
        engineMode: pdfEngineMode,
        colMode: pdfColMode,
        ocrLang: pdfOcrLang,
        executionPath: 'বাল্ক AI স্মার্ট কনভার্ট ব্যর্থ',
        durationMs: Date.now() - t0,
        rawInputText: bulkRawText,
        normalizedInputText: localDiag.normalizedText,
        pages: [],
        answerKeyMap: localDiag.answerKeyMap,
        chunks: localDiag.chunks,
        aiBatches,
        qualityCheck: quality,
        finalDrafts: [],
        error: errMsg,
      });
      showToast(errMsg, 'error');
    } finally {
      setExtractProgress('');
    }
  };

  const handleBulkAiAll = async () => {
    const allItems = bulkPapers.flatMap((p) =>
      p.questions
        .filter((q) => !(q.explanation || '').trim() || isPlaceholderExplanation(q.explanation))
        .map((q) => ({
          id: q.id,
          question: q.question,
          options: q.options,
          correctAnswer: q.correctAnswer,
          examName: p.examName,
        }))
    );
    if (!allItems.length) {
      showToast(bn('বাল্ক প্রশ্নপত্রের সব প্রশ্নেই আগে থেকে ব্যাখ্যা যুক্ত আছে!', 'All bulk questions already have explanations!'), 'info');
      return;
    }
    setBulkAiLoading(true);
    try {
      const res = await requestAiExplanationsBatch(allItems);
      const map = new Map(res.map((r) => [r.id, r.explanation]));
      setBulkPapers((prev) =>
        prev.map((p) => ({
          ...p,
          includeExp: true,
          questions: p.questions.map((q) => {
            const aiExp = map.get(q.id);
            return aiExp ? { ...q, explanation: aiExp, showExp: true } : q;
          }),
        }))
      );
      showToast(bn(`${res.length} টি প্রশ্নে AI ব্যাখ্যা যুক্ত হয়েছে!`, `${res.length} AI explanations added!`), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Bulk AI failed', 'error');
    } finally {
      setBulkAiLoading(false);
    }
  };

  const publishSingleBulkPaper = async (paper: BulkPaper) => {
    const valid = paper.questions.filter((q) => q.question.trim().length >= 2);
    if (!valid.length) {
      showToast(bn('প্রকাশ করার মতো কোনো বৈধ প্রশ্ন নেই।', 'No valid questions to publish.'), 'error');
      return false;
    }
    const wasPublished = Boolean(paper.published);
    setPublishingPaperId(paper.id);
    try {
      const validSegId = segments.some((s) => s.id === paper.segmentId)
        ? paper.segmentId
        : segments[0]?.id || 'seg-other';
      const totalMarks = parseTotalMarks(paper.marksDistribution, valid.length);
      const passingMarks = Math.max(1, Math.min(totalMarks, Math.round(totalMarks * 0.4)));
      const nowIso = new Date().toISOString();

      const qs: Question[] = valid.map((d) => {
        const cleanQuestionText = stripLeadingQuestionNumber(d.question.trim()) || d.question.trim();
        const exp =
          (d.explanation || '').trim() ||
          (paper.includeExp ? d.autoExplanation || buildAutoExplanation(d, paper.examName) : '');
        return {
          id: d.id,
          segmentId: validSegId,
          question: cleanQuestionText,
          options: {
            A: d.options.A.trim() || '-',
            B: d.options.B.trim() || '-',
            C: d.options.C.trim() || '-',
            D: d.options.D.trim() || '-',
          },
          correctAnswer: d.correctAnswer,
          explanation: exp,
          hideExplanation: !exp,
          marksDistribution: paper.marksDistribution,
          sourceName: paper.examName,
          sourceUrl: d.googleSearchUrl,
          googleSearchUrl: d.googleSearchUrl,
          createdAt: nowIso,
          publicationStatus: 'published',
          isPreviousYear: validSegId === 'seg-previous',
        };
      });

      const examId = paper.publishedExamId || `exam-bulk-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const exam: Exam = {
        id: examId,
        titleBn: paper.examName,
        titleEn: paper.examName,
        segmentId: validSegId,
        questionIds: qs.map((q) => q.id),
        totalQuestions: qs.length,
        totalMarks,
        marksDistribution: paper.marksDistribution,
        durationMinutes: Math.max(1, Number(paper.durationMinutes) || 60),
        negativeMarkPerWrong: Math.max(0, Number(paper.negativeMark) || 0),
        passingMarks,
        randomQuestionOrder: false,
        randomOptionOrder: false,
        maxAttempts: 10,
        instructionsBn: `মোট প্রশ্ন: ${qs.length}টি। সময়: ${paper.durationMinutes} মিনিট।`,
        instructionsEn: `Total questions: ${qs.length}. Duration: ${paper.durationMinutes} min.`,
        status: paper.publishStatus || 'live',
        featured: true,
      };

      const ok = await publishQuestionsAndExam(qs, exam, { isRepublish: wasPublished });
      if (ok) {
        setBulkPapers((prev) =>
          prev.map((p) =>
            p.id === paper.id
              ? { ...p, segmentId: validSegId, published: true, publishedExamId: exam.id }
              : p
          )
        );
      }
      return ok;
    } finally {
      setPublishingPaperId((prev) => (prev === paper.id ? null : prev));
    }
  };

  const handlePublishAllBulk = async () => {
    const pending = bulkPapers.filter((p) => !p.published);
    if (!pending.length) return;
    setPublishingBulk(true);
    let successCount = 0;
    try {
      for (const p of pending) {
        const ok = await publishSingleBulkPaper(p);
        if (ok) successCount++;
      }
      showToast(bn(`${successCount} টি প্রশ্নপত্র প্রকাশিত হয়েছে!`, `Published ${successCount} papers!`), 'success');
    } finally {
      setPublishingBulk(false);
    }
  };

  // --- Handlers: Edit Existing ---
  const handleBatchAiEditTab = async () => {
    const targets = filteredQuestions.filter((q) =>
      regenExistingAi ? true : isPlaceholderExplanation(q.explanation)
    );
    if (!targets.length) {
      showToast(bn('AI ব্যাখ্যা দেওয়ার মতো নতুন কোনো প্রশ্ন নেই।', 'No questions needing AI explanation in current filter.'), 'info');
      return;
    }
    setEditBatchAiLoading(true);
    try {
      const results = await requestAiExplanationsBatch(
        targets.map((q) => ({
          id: q.id,
          question: q.question,
          options: q.options,
          correctAnswer: q.correctAnswer,
          examName: q.sourceName,
        }))
      );
      const map = new Map(results.map((r) => [r.id, r.explanation]));
      const updated = targets
        .filter((q) => map.has(q.id))
        .map((q) => ({
          ...q,
          explanation: map.get(q.id)!,
          hideExplanation: false,
        }));
      if (updated.length) {
        const ok = await batchUpdateQuestionExplanations(updated);
        if (ok) {
          showToast(bn(`${updated.length} টি প্রশ্নের AI ব্যাখ্যা ক্লাউডে সংরক্ষিত হয়েছে!`, `Updated ${updated.length} AI explanations!`), 'success');
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Batch AI failed', 'error');
    } finally {
      setEditBatchAiLoading(false);
    }
  };

  const handleGenerateSingleExistingAi = async () => {
    if (!editQForm) return;
    setSingleQAiLoading(true);
    try {
      const res = await requestAiExplanationsBatch([
        {
          id: editQForm.id,
          question: editQForm.question,
          options: editQForm.options,
          correctAnswer: editQForm.correctAnswer,
          examName: editQForm.sourceName,
        },
      ]);
      if (res[0]?.explanation) {
        setEditQForm({ ...editQForm, explanation: res[0].explanation, hideExplanation: false });
        showToast(bn('AI ব্যাখ্যা তৈরি হয়েছে!', 'AI explanation generated!'), 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'AI error', 'error');
    } finally {
      setSingleQAiLoading(false);
    }
  };

  const handleSaveExamMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchedExamForSource || !examEditMeta) return;
    const totalMarks = parseTotalMarks(examEditMeta.marksDistribution, matchedExamForSource.totalQuestions);
    const updatedExam: Exam = {
      ...matchedExamForSource,
      titleBn: examEditMeta.titleBn,
      titleEn: examEditMeta.titleBn,
      segmentId: examEditMeta.segmentId,
      durationMinutes: Math.max(1, Number(examEditMeta.durationMinutes) || 60),
      marksDistribution: examEditMeta.marksDistribution,
      totalMarks,
      passingMarks: Math.max(1, Math.min(totalMarks, Math.round(totalMarks * 0.4))),
      negativeMarkPerWrong: Math.max(0, Number(examEditMeta.negativeMarkPerWrong) || 0),
      status: examEditMeta.status,
      featured: examEditMeta.status === 'live' ? true : matchedExamForSource.featured,
    };
    const affectedQs = questions
      .filter((q) => q.sourceName === editSourceFilter)
      .map((q) => ({
        ...q,
        segmentId: examEditMeta.segmentId,
        sourceName: examEditMeta.titleBn,
        marksDistribution: examEditMeta.marksDistribution,
      }));
    const ok = await updateExamAndQuestions(updatedExam, affectedQs);
    if (ok) setEditSourceFilter(examEditMeta.titleBn);
  };

  const handleExportBackupJson = () => {
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), segments, exams, questions }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `job-exam-pro-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Top Admin Status Bar */}
      <section className="bg-[#0b3624] border border-indigo-500/35 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-extrabold text-white">
                {bn('অ্যাডমিন প্যানেল', 'Admin Panel')}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/35">
                {bn(`সর্বোচ্চ ${MAX_TOTAL_ADMINS} অ্যাডমিন · ক্লাউড লাইভ`, `Max ${MAX_TOTAL_ADMINS} Admins · Cloud Live`)}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {bn(`ক্লাউড প্রশ্ন: ${cloudSyncedCount.questions} | ক্লাউড পরীক্ষা: ${cloudSyncedCount.exams}`, `Cloud Questions: ${cloudSyncedCount.questions} | Cloud Exams: ${cloudSyncedCount.exams}`)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => seedDefaults()}
            className="px-3.5 py-2 rounded-xl bg-indigo-600/25 hover:bg-indigo-600/40 border border-indigo-500/40 text-indigo-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
          >
            <Database className="w-3.5 h-3.5" />
            <span>{bn('ডিফল্ট ডেটা সিড করুন', 'Seed Defaults to Cloud')}</span>
          </button>

          <button
            type="button"
            onClick={handleExportBackupJson}
            className="px-3.5 py-2 rounded-xl bg-[#10452f] hover:bg-[#15573c] border border-[#1e5c42]/70 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{bn('JSON ব্যাকআপ', 'JSON Backup')}</span>
          </button>

          <button
            type="button"
            onClick={() => signOutUser()}
            className="px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{bn('সাইন-আউট', 'Sign Out')}</span>
          </button>
        </div>
      </section>

      {/* Main Admin Navigation Tabs */}
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => selectAdminTab('create')}
          className={`px-4 py-2.5 rounded-xl text-sm font-bold border transition-colors flex items-center gap-2 ${
            activeTab === 'create'
              ? 'bg-indigo-600 border-indigo-500 text-white'
              : 'bg-[#0b3624] border-[#174a35] text-slate-300 hover:text-white'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>{bn('প্রশ্নপত্র তৈরি করুন', 'Create Question Paper')}</span>
        </button>

        <button
          type="button"
          onClick={() => selectAdminTab('live_exams')}
          className={`px-4 py-2.5 rounded-xl text-sm font-bold border transition-colors flex items-center gap-2 ${
            activeTab === 'live_exams'
              ? 'bg-red-600 border-red-500 text-white'
              : 'bg-[#0b3624] border-[#174a35] text-slate-300 hover:text-white'
          }`}
        >
          <Radio className="w-4 h-4" />
          <span>{bn(`লাইভ এক্সাম কন্ট্রোল (${liveExamCount})`, `Live Exam Control (${liveExamCount})`)}</span>
        </button>

        <button
          type="button"
          onClick={() => selectAdminTab('edit')}
          className={`px-4 py-2.5 rounded-xl text-sm font-bold border transition-colors flex items-center gap-2 ${
            activeTab === 'edit'
              ? 'bg-indigo-600 border-indigo-500 text-white'
              : 'bg-[#0b3624] border-[#174a35] text-slate-300 hover:text-white'
          }`}
        >
          <Edit3 className="w-4 h-4" />
          <span>{bn(`প্রশ্নপত্র এডিট করুন (${questions.length})`, `Edit Question Papers (${questions.length})`)}</span>
        </button>

        <button
          type="button"
          onClick={() => selectAdminTab('diagnostics')}
          className={`px-4 py-2.5 rounded-xl text-sm font-bold border transition-colors flex items-center gap-2 ${
            activeTab === 'diagnostics'
              ? 'bg-indigo-600 border-indigo-500 text-white'
              : 'bg-[#0b3624] border-[#174a35] text-slate-300 hover:text-white'
          }`}
        >
          <FileSearch className="w-4 h-4" />
          <span>
            {lastDiagnostic
              ? bn(`PDF ডায়াগনস্টিক (${lastDiagnostic.finalDrafts.length})`, `PDF Diagnostics (${lastDiagnostic.finalDrafts.length})`)
              : bn('PDF ডায়াগনস্টিক', 'PDF Diagnostics')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => selectAdminTab('circulars')}
          className={`px-4 py-2.5 rounded-xl text-sm font-bold border transition-colors flex items-center gap-2 ${
            activeTab === 'circulars'
              ? 'bg-purple-600 border-purple-500 text-white'
              : 'bg-[#0b3624] border-[#174a35] text-slate-300 hover:text-white'
          }`}
        >
          <Briefcase className="w-4 h-4" />
          <span>{bn(`জব সার্কুলার (${allJobCirculars.length})`, `Job Circulars (${allJobCirculars.length})`)}</span>
        </button>

        <button
          type="button"
          onClick={() => selectAdminTab('notifications')}
          className={`px-4 py-2.5 rounded-xl text-sm font-bold border transition-colors flex items-center gap-2 ${
            activeTab === 'notifications'
              ? 'bg-amber-500 border-amber-400 text-slate-950'
              : 'bg-[#0b3624] border-[#174a35] text-slate-300 hover:text-white'
          }`}
        >
          <Bell className="w-4 h-4" />
          <span>{bn('নোটিফিকেশন পাঠান', 'Send Notifications')}</span>
        </button>

        <button
          type="button"
          onClick={() => selectAdminTab('apk')}
          className={`px-4 py-2.5 rounded-xl text-sm font-bold border transition-colors flex items-center gap-2 ${
            activeTab === 'apk'
              ? 'bg-emerald-600 border-emerald-500 text-white'
              : 'bg-[#0b3624] border-[#174a35] text-slate-300 hover:text-white'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          <span>{bn('APK আপলোড', 'Upload APK')}</span>
        </button>

        <button
          type="button"
          onClick={() => selectAdminTab('admins')}
          className={`px-4 py-2.5 rounded-xl text-sm font-bold border transition-colors flex items-center gap-2 ${
            activeTab === 'admins'
              ? 'bg-emerald-600 border-emerald-500 text-white'
              : 'bg-[#0b3624] border-[#174a35] text-slate-300 hover:text-white'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>
            {(() => {
              const coCount = adminEmails.filter(
                (a) => !isBuiltInAdminEmail(a.email)
              ).length;
              const total = AUTHORIZED_ADMIN_EMAILS.length + coCount;
              return bn(`অ্যাডমিন টিম (${total}/${MAX_TOTAL_ADMINS})`, `Admin Team (${total}/${MAX_TOTAL_ADMINS})`);
            })()}
          </span>
        </button>
      </div>

      {/* TAB 1: CREATE QUESTION PAPER */}
      {activeTab === 'create' && (
        <div className="space-y-5">
          {/* Sub-mode switcher + PDF Engine Toolbar */}
          <div className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => selectCreateMode('single')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
                    createMode === 'single'
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : 'bg-[#062317] border-[#1e5c42]/70 text-slate-300'
                  }`}
                >
                  {bn('১. সিঙ্গেল প্রশ্নপত্র কনভার্টার', '1. Single Converter')}
                </button>
                <button
                  type="button"
                  onClick={() => selectCreateMode('bulk')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
                    createMode === 'bulk'
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : 'bg-[#062317] border-[#1e5c42]/70 text-slate-300'
                  }`}
                >
                  {bn('২. বাল্ক প্রশ্নপত্র কনভার্টার (একাধিক সেট)', '2. Bulk Converter')}
                </button>
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                {extractProgress && (
                  <div className="text-xs font-semibold text-amber-300">{extractProgress}</div>
                )}
                {lastDiagnostic && (
                  <button
                    type="button"
                    onClick={() => selectAdminTab('diagnostics')}
                    className="px-3 py-1.5 rounded-lg bg-[#062317] hover:bg-[#15573c] border border-indigo-500/40 text-indigo-300 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <FileSearch className="w-3.5 h-3.5" />
                    <span>{bn('সর্বশেষ ডায়াগনস্টিক দেখুন', 'Inspect Last Trace')}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#174a35]/80">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  {bn('PDF রিডিং ইঞ্জিন', 'PDF Engine')}
                </label>
                <select
                  value={pdfEngineMode}
                  onChange={(e) => setPdfEngineMode(e.target.value as PdfEngineMode)}
                  className="w-full px-3 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-white"
                >
                  <option value="auto">{bn('অটো (স্মার্ট বিজয় + OCR)', 'Auto (Smart Bijoy + OCR)')}</option>
                  <option value="ocr">{bn('হাই-অ্যাকুরেসি বাংলা OCR (স্ক্যানড PDF)', 'Force OCR (Scanned PDF)')}</option>
                  <option value="text">{bn('শুধু দ্রুত টেক্সট এক্সট্র্যাক্ট', 'Fast Text Only')}</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  {bn('OCR ভাষা', 'OCR Language')}
                </label>
                <select
                  value={pdfOcrLang}
                  onChange={(e) => setPdfOcrLang(e.target.value as PdfOcrLang)}
                  className="w-full px-3 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-white"
                >
                  <option value="ben+eng">বাংলা + English</option>
                  <option value="ben">শুধু বাংলা</option>
                  <option value="eng">English Only</option>
                  <option value="ben+ara+eng">বাংলা + আরবি + English</option>
                  <option value="ben+hin+eng">বাংলা + হিন্দি + English</option>
                  <option value="ben+urd+eng">বাংলা + উর্দু + English</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  {bn('কলাম লেআউট', 'Column Layout')}
                </label>
                <select
                  value={pdfColMode}
                  onChange={(e) => setPdfColMode(e.target.value as PdfColMode)}
                  className="w-full px-3 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-white"
                >
                  <option value="auto">{bn('অটো কলাম ডিটেক্ট', 'Auto Detect Columns')}</option>
                  <option value="2col">{bn('২ কলাম প্রশ্নপত্র', 'Force 2 Columns')}</option>
                  <option value="1col">{bn('১ কলাম প্রশ্নপত্র', 'Force 1 Column')}</option>
                </select>
              </div>
            </div>
          </div>

          {/* SINGLE CONVERTER */}
          {createMode === 'single' && (
            <div className="space-y-4">
              <div className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      {bn('পরীক্ষার নাম / সোর্স শিরোনাম', 'Exam / Paper Title')}
                    </label>
                    <input
                      type="text"
                      value={singleSourceName}
                      onChange={(e) => setSingleSourceName(e.target.value)}
                      placeholder={bn('যেমন: ৪৬তম বিসিএস প্রিলিমিনারি', 'e.g. 46th BCS Preliminary')}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      {bn('PDF / ছবি / TXT ফাইল আপলোড করুন', 'Upload PDF / Image / TXT')}
                    </label>
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setSingleDragging(true);
                      }}
                      onDragLeave={() => setSingleDragging(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setSingleDragging(false);
                        const dropped = e.dataTransfer.files?.[0];
                        if (dropped) void processSingleUploadedFile(dropped);
                      }}
                      className={`relative flex items-center justify-between gap-2 w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-dashed text-xs font-bold transition-colors ${
                        singleDragging
                          ? 'bg-indigo-600/35 border-indigo-300 text-white'
                          : singleUploadedFile
                            ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200'
                            : 'bg-indigo-600/20 hover:bg-indigo-600/30 border-indigo-400/50 text-indigo-200'
                      }`}
                    >
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,application/pdf,image/*,text/plain"
                        onChange={handleSingleFileUpload}
                        aria-label={bn('PDF বা ফাইল আপলোড করুন', 'Upload PDF or file')}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                      />
                      <div className="flex items-center gap-2 min-w-0">
                        {uploadingTarget === 'single' ? (
                          <Loader2 className="w-4 h-4 animate-spin text-amber-300 shrink-0" />
                        ) : singleUploadedFile ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <Upload className="w-4 h-4 shrink-0" />
                        )}
                        <span className="truncate">
                          {singleUploadedFile
                            ? `${singleUploadedFile.name} (${formatUploadSize(singleUploadedFile.size)})`
                            : bn('PDF/ফাইল বেছে নিন অথবা এখানে টেনে ছাড়ুন (.pdf, .png, .txt)', 'Choose or drop file (.pdf, image, .txt)')}
                        </span>
                      </div>
                      {singleUploadedFile && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setSingleUploadedFile(null);
                          }}
                          title={bn('ফাইল সরান', 'Remove file')}
                          className="relative z-20 p-1 rounded-lg bg-[#082b1c]/80 hover:bg-rose-500/30 text-slate-300 hover:text-rose-200 transition-colors shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    {singleUploadedFile && uploadingTarget === 'single' && extractProgress && (
                      <div className="mt-1.5 text-[11px] font-medium text-amber-300 truncate">
                        {extractProgress}
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                      <ClipboardPaste className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{bn('স্মার্ট MCQ পেস্ট বক্স (ব্যাখ্যাসহ সরাসরি পেস্ট করুন)', 'Smart MCQ Paste Box (Supports Explanations)')}</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleInsertSamplePaste}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-200 text-[11px] font-bold transition-colors"
                      >
                        {bn('নমুনা ফরম্যাট বসান', 'Insert Sample')}
                      </button>
                      {(singleRawText.trim().length > 0 || singleUploadedFile !== null) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSingleRawText('');
                            setSingleUploadedFile(null);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#10452f] hover:bg-[#15573c] border border-[#1e5c42] text-slate-300 text-[11px] font-semibold flex items-center gap-1 transition-colors"
                        >
                          <Eraser className="w-3 h-3" />
                          <span>{bn('মুছুন', 'Clear')}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-emerald-950/30 border border-emerald-500/25 text-[11px] text-emerald-200/90 leading-relaxed">
                    {bn(
                      'টিপস: বাংলা, English ও গাণিতিক চিহ্নসহ (², ³, √, ×, ÷, ±, °, π, ∠, %) আনলিমিটেড প্রশ্ন পেস্ট করুন। প্রতিটি প্রশ্নের নিচে "ব্যাখ্যা:", "সমাধান:", "বিস্তারিত:", "Explanation:", "Note:" বা সরাসরি "উত্তর:"-এর নিচের লাইনটি এক্সট্র্যাক্ট করার সাথে সাথেই "ব্যাখ্যা যুক্ত করুন / এডিট করুন" বক্সে সরাসরি যুক্ত হয়ে যাবে।',
                      'Tip: Paste unlimited Bengali, English, and Math MCQs (including ², ³, √, ×, ÷, ±, °, π). Explanations (ব্যাখ্যা:, সমাধান:, Explanation:, Note:, or lines right under Ans:) attach directly into each question explanation box.'
                    )}
                  </div>

                  <textarea
                    rows={9}
                    value={singleRawText}
                    onChange={(e) => setSingleRawText(e.target.value)}
                    placeholder={bn(
                      '১. বাংলাদেশের সংবিধান কবে কার্যকর হয়?\nক) ৪ নভেম্বর ১৯৭২  খ) ১৬ ডিসেম্বর ১৯৭২  গ) ২৬ মার্চ ১৯৭১  ঘ) ৭ মার্চ ১৯৭১\nউত্তর: খ\nব্যাখ্যা: ৪ নভেম্বর ১৯৭২ গৃহীত হয় এবং ১৬ ডিসেম্বর ১৯৭২ থেকে কার্যকর হয়।\n\n২. এক লাইনেও উত্তর ও ব্যাখ্যা দিতে পারেন:\nক) ... খ) ... গ) ... ঘ) ...\nউত্তর: ক। ব্যাখ্যা: এখানে বিস্তারিত ব্যাখ্যা লিখুন...',
                      '1. Question text...\nA) Opt 1  B) Opt 2  C) Opt 3  D) Opt 4\nAns: A\nExplanation: Write multi-line explanation here...'
                    )}
                    className="w-full px-3.5 py-3 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleExtractSingleMcqs}
                      className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-2 transition-colors"
                    >
                      <FileText className="w-4 h-4" />
                      <span>{bn('প্রশ্ন ও ব্যাখ্যা এক্সট্র্যাক্ট করুন', 'Extract Questions & Explanations')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleAiSmartExtractSingle}
                      className="px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/45 text-amber-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>{bn('AI স্মার্ট কনভার্ট', 'AI Smart Extract')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleAddEmptyDraft}
                      className="px-4 py-2.5 rounded-xl bg-[#10452f] hover:bg-[#15573c] border border-[#1e5c42]/70 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{bn('নতুন প্রশ্ন যোগ করুন', 'Add Manual Question')}</span>
                    </button>
                  </div>

                  {singleDrafts.length > 0 && (
                    <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={appendPasteDrafts}
                        onChange={(e) => setAppendPasteDrafts(e.target.checked)}
                        className="rounded border-[#267052] text-emerald-500 focus:ring-emerald-500"
                      />
                      <span>{bn('আগের ড্রাফটের সাথে যোগ করুন (Append)', 'Append to existing drafts')}</span>
                    </label>
                  )}
                </div>
              </div>

              {/* Extracted Drafts List */}
              {singleDrafts.length > 0 && (
                <div className="space-y-4">
                  <div className="bg-[#0b3624] border border-indigo-500/35 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <div className="text-sm font-extrabold text-white">
                        {bn(`এক্সট্র্যাক্টকৃত প্রশ্ন: ${singleDrafts.length} টি`, `Extracted Drafts: ${singleDrafts.length}`)}
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                          singleWithExpCount > 0
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : 'bg-[#10452f] text-slate-400 border-[#1e5c42]'
                        }`}
                      >
                        {bn(`ব্যাখ্যা সংযুক্ত: ${singleWithExpCount}/${singleDrafts.length} টি`, `Explanations: ${singleWithExpCount}/${singleDrafts.length}`)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleToggleAllDraftExp}
                        className="px-3 py-2 rounded-xl bg-[#10452f] border border-[#1e5c42]/70 text-slate-200 text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Lightbulb className="w-3.5 h-3.5 text-amber-300" />
                        <span>
                          {singleDrafts.every((d) => d.showExp)
                            ? bn('সব ব্যাখ্যা বক্স লুকান', 'Hide Explanations')
                            : bn('ব্যাখ্যা যুক্ত করুন / দেখুন', 'Include & View Explanations')}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={singleAiLoading}
                        onClick={handleGenerateSingleAiExplanations}
                        className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/45 text-amber-200 text-xs font-bold flex items-center gap-1.5 disabled:opacity-60 transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>
                          {singleAiLoading
                            ? bn('Gemini AI লিখছে...', 'Generating AI...')
                            : bn('বাকিগুলোতে AI ব্যাখ্যা তৈরি করুন', 'AI Fill Missing Explanations')}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setVerifyModalOpen(true)}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 transition-colors"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{bn('প্রকাশ করুন (Verify Segment)', 'Publish (Verify Segment)')}</span>
                      </button>
                    </div>
                  </div>

                  {singleDrafts.map((draft, idx) => {
                    const hasExp = Boolean((draft.explanation || '').trim());
                    return (
                    <div
                      key={draft.id}
                      className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-extrabold text-indigo-300 tabular-nums">
                            {bn(`প্রশ্ন #${idx + 1}`, `Question #${idx + 1}`)}
                          </span>
                          {hasExp && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                              <CheckCircle2 className="w-3 h-3" />
                              {bn('ব্যাখ্যা সংযুক্ত', 'Explanation Linked')}
                            </span>
                          )}
                          {draft.needsVerify && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                              <AlertTriangle className="w-3 h-3" />
                              {bn('উত্তর যাচাই করুন', 'Verify Answer')}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <a
                            href={draft.googleSearchUrl || makeGoogleVerifyUrl(draft.question, draft.options)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded-lg bg-[#10452f] border border-[#1e5c42]/70 text-xs text-sky-300 hover:text-white inline-flex items-center gap-1"
                          >
                            <span>Google Verify</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                          <button
                            type="button"
                            onClick={() => setSingleDrafts((prev) => prev.filter((d) => d.id !== draft.id))}
                            className="p-1.5 rounded-lg bg-rose-500/15 text-rose-300 hover:bg-rose-500/25"
                            title={bn('মুছুন', 'Remove')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <textarea
                        rows={2}
                        value={draft.question}
                        onChange={(e) =>
                          setSingleDrafts((prev) =>
                            prev.map((d) => (d.id === draft.id ? { ...d, question: e.target.value } : d))
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white"
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {(['A', 'B', 'C', 'D'] as OptionKey[]).map((key) => (
                          <div key={key} className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setSingleDrafts((prev) =>
                                  prev.map((d) =>
                                    d.id === draft.id ? { ...d, correctAnswer: key, needsVerify: false } : d
                                  )
                                )
                              }
                              className={`w-8 h-8 rounded-lg font-bold text-xs shrink-0 border transition-colors ${
                                draft.correctAnswer === key
                                  ? 'bg-emerald-600 border-emerald-500 text-white'
                                  : 'bg-[#062317] border-[#1e5c42]/70 text-slate-400 hover:text-white'
                              }`}
                            >
                              {key}
                            </button>
                            <input
                              type="text"
                              value={draft.options[key]}
                              onChange={(e) =>
                                setSingleDrafts((prev) =>
                                  prev.map((d) =>
                                    d.id === draft.id
                                      ? { ...d, options: { ...d.options, [key]: e.target.value } }
                                      : d
                                  )
                                )
                              }
                              className="w-full px-3 py-1.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-white"
                            />
                          </div>
                        ))}
                      </div>

                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() =>
                            setSingleDrafts((prev) =>
                              prev.map((d) => (d.id === draft.id ? { ...d, showExp: !d.showExp } : d))
                            )
                          }
                          className="text-xs font-semibold text-indigo-300 hover:text-indigo-200 flex items-center gap-1.5"
                        >
                          <Lightbulb className={`w-3.5 h-3.5 ${hasExp ? 'text-emerald-400' : 'text-amber-300'}`} />
                          <span>
                            {draft.showExp
                              ? bn('ব্যাখ্যা লুকান', 'Hide Explanation')
                              : hasExp
                                ? bn('ব্যাখ্যা দেখুন / এডিট করুন', 'View / Edit Explanation')
                                : bn('ব্যাখ্যা যুক্ত করুন', 'Add Explanation')}
                          </span>
                        </button>
                        {draft.showExp && (
                          <textarea
                            rows={draft.explanation.includes('\n') || draft.explanation.length > 110 ? 3 : 2}
                            value={draft.explanation}
                            onChange={(e) =>
                              setSingleDrafts((prev) =>
                                prev.map((d) => (d.id === draft.id ? { ...d, explanation: e.target.value } : d))
                              )
                            }
                            placeholder={bn('সংক্ষিপ্ত ও নির্ভুল ব্যাখ্যা লিখুন...', 'Enter concise explanation...')}
                            className="w-full px-3 py-2 rounded-xl bg-[#062317] border border-emerald-500/35 text-xs text-emerald-100 leading-relaxed"
                          />
                        )}
                      </div>
                    </div>
                  )})}

                  {/* Bottom Sticky Publish Bar */}
                  <div className="bg-[#0b3624] border border-emerald-500/35 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-slate-300">
                      {bn(
                        `মোট ${singleDrafts.length} টি প্রশ্ন প্রস্তুত। এখনই বিভাগ যাচাই করে পরীক্ষা প্রকাশ করুন।`,
                        `${singleDrafts.length} MCQs ready. Verify segment and publish exam.`
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setVerifyModalOpen(true)}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 transition-colors"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{bn(`প্রশ্নপত্র প্রকাশ করুন (${singleDrafts.length} টি)`, `Publish Exam (${singleDrafts.length})`)}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* BULK CONVERTER */}
          {createMode === 'bulk' && (
            <div className="space-y-4">
              <div className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      {bn('ডিফল্ট শিরোনাম উপসর্গ (ঐচ্ছিক)', 'Fallback Title Prefix (Optional)')}
                    </label>
                    <input
                      type="text"
                      value={bulkFallbackTitle}
                      onChange={(e) => setBulkFallbackTitle(e.target.value)}
                      placeholder={bn('যেমন: প্রাইমারি মডেল টেস্ট', 'e.g. Primary Model Test')}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      {bn('মাল্টি-সেট PDF / টেক্সট আপলোড', 'Upload Multi-Paper PDF / TXT')}
                    </label>
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setBulkDragging(true);
                      }}
                      onDragLeave={() => setBulkDragging(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setBulkDragging(false);
                        const dropped = e.dataTransfer.files?.[0];
                        if (dropped) void processBulkUploadedFile(dropped);
                      }}
                      className={`relative flex items-center justify-between gap-2 w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-dashed text-xs font-bold transition-colors ${
                        bulkDragging
                          ? 'bg-indigo-600/35 border-indigo-300 text-white'
                          : bulkUploadedFile
                            ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200'
                            : 'bg-indigo-600/20 hover:bg-indigo-600/30 border-indigo-400/50 text-indigo-200'
                      }`}
                    >
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,application/pdf,image/*,text/plain"
                        onChange={handleBulkFileUpload}
                        aria-label={bn('মাল্টি-সেট PDF বা ফাইল আপলোড করুন', 'Upload Multi-Paper PDF or file')}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                      />
                      <div className="flex items-center gap-2 min-w-0">
                        {uploadingTarget === 'bulk' ? (
                          <Loader2 className="w-4 h-4 animate-spin text-amber-300 shrink-0" />
                        ) : bulkUploadedFile ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <Upload className="w-4 h-4 shrink-0" />
                        )}
                        <span className="truncate">
                          {bulkUploadedFile
                            ? `${bulkUploadedFile.name} (${formatUploadSize(bulkUploadedFile.size)})`
                            : bn('PDF/ফাইল বেছে নিন অথবা টেনে ছাড়ুন', 'Choose or drop file')}
                        </span>
                      </div>
                      {bulkUploadedFile && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setBulkUploadedFile(null);
                          }}
                          title={bn('ফাইল সরান', 'Remove file')}
                          className="relative z-20 p-1 rounded-lg bg-[#082b1c]/80 hover:bg-rose-500/30 text-slate-300 hover:text-rose-200 transition-colors shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <textarea
                  rows={8}
                  value={bulkRawText}
                  onChange={(e) => setBulkRawText(e.target.value)}
                  placeholder={bn(
                    'একাধিক প্রশ্নপত্রের টেক্সট এখানে পেস্ট করুন (১ নম্বর থেকে পুনরায় শুরু হলে বা ---- ডিভাইডার থাকলে স্বয়ংক্রিয়ভাবে আলাদা হবে)...',
                    'Paste multiple question papers here...'
                  )}
                  className="w-full px-3.5 py-3 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white font-mono"
                />

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleSplitBulk}
                    className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors"
                  >
                    {bn('প্রশ্নপত্রগুলো আলাদা করুন', 'Extract Question Papers')}
                  </button>

                  <button
                    type="button"
                    onClick={handleBulkAiSmartExtract}
                    className="px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/45 text-amber-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{bn('AI স্মার্ট কনভার্ট', 'AI Smart Extract')}</span>
                  </button>

                  {bulkPapers.length > 0 && (
                    <>
                      <button
                        type="button"
                        disabled={bulkAiLoading}
                        onClick={handleBulkAiAll}
                        className="px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/45 text-amber-200 text-xs font-bold flex items-center gap-1.5 disabled:opacity-60"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{bulkAiLoading ? bn('AI ব্যাখ্যা তৈরি হচ্ছে...', 'Running AI...') : bn('সবগুলোতে 1-Click AI ব্যাখ্যা', '1-Click AI for All')}</span>
                      </button>

                      <button
                        type="button"
                        disabled={publishingBulk}
                        onClick={handlePublishAllBulk}
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold disabled:opacity-60"
                      >
                        {publishingBulk ? bn('প্রকাশ হচ্ছে...', 'Publishing...') : bn('সবগুলো সম্পূর্ণ প্রকাশ করুন', 'Publish All Completely')}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {bulkPapers.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <p className="text-sm font-bold text-white">
                    {bn(
                      `আলাদা করা প্রশ্নপত্র (${bulkPapers.length}টি সেট · মোট ${bulkPapers.reduce((acc, p) => acc + p.questions.length, 0)}টি প্রশ্ন)`,
                      `Separated Question Papers (${bulkPapers.length} sets · ${bulkPapers.reduce((acc, p) => acc + p.questions.length, 0)} MCQs)`
                    )}
                  </p>
                  <p className="text-xs text-slate-400">
                    {bn(
                      'প্রতিটি প্রশ্নপত্রের নিচে সেগমেন্ট বাছাই করে আলাদাভাবে প্রকাশ করুন।',
                      'Choose the segment and publish each question paper from its bottom bar.'
                    )}
                  </p>
                </div>
              )}

              {bulkPapers.map((paper, pIdx) => {
                const expCount = paper.questions.filter((q) => Boolean((q.explanation || '').trim())).length;
                const isPublishingThis = publishingPaperId === paper.id;
                const selectedSegObj = segments.find((s) => s.id === paper.segmentId);

                return (
                  <div
                    key={paper.id}
                    className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-4 sm:p-5 space-y-4"
                  >
                    {/* Card Header */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm sm:text-base font-extrabold text-white">
                            {bn(`প্রশ্নপত্র #${pIdx + 1}`, `Paper #${pIdx + 1}`)}
                          </h3>
                          <span className="text-xs font-semibold text-slate-300">
                            {bn(
                              `${paper.questions.length}টি প্রশ্ন · ব্যাখ্যা ${expCount}/${paper.questions.length}`,
                              `${paper.questions.length} MCQs · Exp ${expCount}/${paper.questions.length}`
                            )}
                          </span>
                          {paper.published && (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {bn('প্রকাশিত ✓', 'Published ✓')}
                            </span>
                          )}
                        </div>
                        {selectedSegObj && (
                          <p className="text-xs text-indigo-300 font-medium">
                            {bn(`সেগমেন্ট: ${selectedSegObj.nameBn}`, `Segment: ${selectedSegObj.nameEn}`)}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setBulkPapers((prev) =>
                              prev.map((p) => (p.id === paper.id ? { ...p, expanded: !p.expanded } : p))
                            )
                          }
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#10452f] hover:bg-[#15573c] border border-[#1e5c42]/70 text-xs font-semibold text-slate-200 flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                        >
                          <span>
                            {paper.expanded
                              ? bn(`প্রশ্ন লুকান (${paper.questions.length})`, `Hide Questions (${paper.questions.length})`)
                              : bn(`প্রশ্ন দেখুন (${paper.questions.length})`, `View Questions (${paper.questions.length})`)}
                          </span>
                          {paper.expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setBulkPapers((prev) => prev.filter((p) => p.id !== paper.id))
                          }
                          title={bn('প্রশ্নপত্রটি তালিকা থেকে সরান', 'Remove paper')}
                          aria-label={bn('প্রশ্নপত্রটি তালিকা থেকে সরান', 'Remove paper')}
                          className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-semibold text-rose-300 flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Editable Exam Metadata Row */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                          {bn('প্রশ্নপত্রের নাম / শিরোনাম', 'Question Paper Title')}
                        </label>
                        <input
                          type="text"
                          value={paper.examName}
                          onChange={(e) =>
                            setBulkPapers((prev) =>
                              prev.map((p) => (p.id === paper.id ? { ...p, examName: e.target.value } : p))
                            )
                          }
                          className="w-full px-3 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                          placeholder={bn('পরীক্ষার নাম', 'Exam Title')}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                          {bn('সময় (মিনিট)', 'Duration (Minutes)')}
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={paper.durationMinutes}
                          onChange={(e) =>
                            setBulkPapers((prev) =>
                              prev.map((p) =>
                                p.id === paper.id ? { ...p, durationMinutes: Number(e.target.value) || 60 } : p
                              )
                            )
                          }
                          className="w-full px-3 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                          placeholder={bn('সময় (মিনিট)', 'Minutes')}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                          {bn('নেগেটিভ মার্ক (প্রতি ভুল)', 'Negative Mark')}
                        </label>
                        <input
                          type="number"
                          step="0.05"
                          min={0}
                          value={paper.negativeMark}
                          onChange={(e) =>
                            setBulkPapers((prev) =>
                              prev.map((p) =>
                                p.id === paper.id ? { ...p, negativeMark: Number(e.target.value) || 0 } : p
                              )
                            )
                          }
                          className="w-full px-3 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                          placeholder={bn('নেগেটিভ মার্ক', 'Negative Mark')}
                        />
                      </div>
                    </div>

                    {/* Separated Questions List (No Double Numbering) */}
                    {paper.expanded && (
                      <div className="pt-3 border-t border-[#174a35] space-y-2.5 max-h-96 overflow-y-auto pr-1">
                        {paper.questions.map((q, qi) => {
                          const displayStem = stripLeadingQuestionNumber(q.question) || q.question;
                          return (
                            <div
                              key={q.id}
                              className="p-3 rounded-xl bg-[#062317] border border-[#174a35]/90 text-xs space-y-1.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="font-bold text-white whitespace-pre-line leading-relaxed">
                                  {qi + 1}. {displayStem}
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setBulkPapers((prev) =>
                                      prev.map((p) =>
                                        p.id === paper.id
                                          ? { ...p, questions: p.questions.filter((item) => item.id !== q.id) }
                                          : p
                                      )
                                    )
                                  }
                                  title={bn('প্রশ্নটি বাদ দিন', 'Remove question')}
                                  className="text-slate-500 hover:text-rose-400 shrink-0 p-0.5"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="text-slate-300 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5">
                                <span>A) {q.options.A}</span>
                                <span>B) {q.options.B}</span>
                                <span>C) {q.options.C}</span>
                                <span>D) {q.options.D}</span>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                                <div className="text-emerald-400 font-semibold whitespace-pre-line">
                                  {bn('সঠিক উত্তর:', 'Ans:')} {q.correctAnswer}
                                  {q.explanation ? ` — ${q.explanation}` : ''}
                                </div>
                                <select
                                  aria-label={bn('সঠিক উত্তর পরিবর্তন করুন', 'Change correct answer')}
                                  value={q.correctAnswer}
                                  onChange={(e) => {
                                    const nextAns = e.target.value as OptionKey;
                                    setBulkPapers((prev) =>
                                      prev.map((p) =>
                                        p.id === paper.id
                                          ? {
                                              ...p,
                                              questions: p.questions.map((item) =>
                                                item.id === q.id ? { ...item, correctAnswer: nextAns } : item
                                              ),
                                            }
                                          : p
                                      )
                                    );
                                  }}
                                  className="px-2 py-1 rounded-lg bg-[#10452f] border border-[#1e5c42] text-[11px] text-white"
                                >
                                  <option value="A">উত্তর: A</option>
                                  <option value="B">উত্তর: B</option>
                                  <option value="C">উত্তর: C</option>
                                  <option value="D">উত্তর: D</option>
                                </select>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Dedicated Bottom Footer: Segment Selection + Publish Button for THIS Paper */}
                    <div className="pt-3.5 border-t border-[#174a35]/90">
                      <div className="bg-[#062317] border border-[#174a35] rounded-xl p-3 sm:p-3.5 flex flex-col lg:flex-row lg:items-end justify-between gap-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
                          <div>
                            <label
                              htmlFor={`bulk-seg-${paper.id}`}
                              className="block text-xs font-bold text-indigo-300 mb-1.5"
                            >
                              {bn('সেগমেন্ট / বিভাগ বাছাই করুন', 'Select Segment Before Publishing')}
                            </label>
                            <select
                              id={`bulk-seg-${paper.id}`}
                              value={paper.segmentId}
                              onChange={(e) =>
                                setBulkPapers((prev) =>
                                  prev.map((p) => (p.id === paper.id ? { ...p, segmentId: e.target.value } : p))
                                )
                              }
                              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0b3624] border border-indigo-500/40 text-xs sm:text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                            >
                              {segments.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {bn(s.nameBn, s.nameEn)}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor={`bulk-status-${paper.id}`}
                              className="block text-xs font-bold text-slate-300 mb-1.5"
                            >
                              {bn('প্রকাশের ধরন', 'Exam Status')}
                            </label>
                            <select
                              id={`bulk-status-${paper.id}`}
                              value={paper.publishStatus || 'live'}
                              onChange={(e) =>
                                setBulkPapers((prev) =>
                                  prev.map((p) =>
                                    p.id === paper.id
                                      ? { ...p, publishStatus: e.target.value as 'live' | 'practice' | 'upcoming' }
                                      : p
                                  )
                                )
                              }
                              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0b3624] border border-[#1e5c42]/80 text-xs sm:text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                            >
                              <option value="live">{bn('লাইভ পরীক্ষা (Live)', 'Live Exam')}</option>
                              <option value="practice">{bn('প্র্যাকটিস সেট (Practice)', 'Practice Mode')}</option>
                              <option value="upcoming">{bn('আপকামিং (Upcoming)', 'Upcoming')}</option>
                            </select>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={isPublishingThis || publishingBulk || paper.questions.length === 0}
                          onClick={async () => {
                            const wasAlreadyPublished = Boolean(paper.published);
                            const ok = await publishSingleBulkPaper(paper);
                            if (ok) {
                              const segName =
                                segments.find((s) => s.id === paper.segmentId)?.nameBn || paper.segmentId;
                              showToast(
                                bn(
                                  wasAlreadyPublished
                                    ? `"${paper.examName}" (${segName}) সফলভাবে পুনরায় প্রকাশিত (আপডেট) হয়েছে!`
                                    : `"${paper.examName}" (${segName}) সফলভাবে প্রকাশিত হয়েছে!`,
                                  wasAlreadyPublished
                                    ? `"${paper.examName}" republished!`
                                    : `"${paper.examName}" published!`
                                ),
                                'success'
                              );
                            }
                          }}
                          className={`min-h-[44px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:opacity-60 ${
                            paper.published
                              ? 'bg-emerald-950/60 hover:bg-emerald-900/70 border border-emerald-500/50 text-emerald-200'
                              : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          }`}
                        >
                          {isPublishingThis ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>{bn('প্রকাশ হচ্ছে...', 'Publishing...')}</span>
                            </>
                          ) : paper.published ? (
                            <>
                              <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                              <span>{bn('প্রকাশিত ✓ (পুনরায় প্রকাশ করুন)', 'Published ✓ (Republish)')}</span>
                            </>
                          ) : (
                            <span>{bn('এই প্রশ্নপত্রটি প্রকাশ করুন', 'Publish This Question Paper')}</span>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 1B: LIVE EXAM CONTROL MANAGER */}
      {activeTab === 'live_exams' && (
        <div className="space-y-4">
          <div className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
                  <Radio className="w-5 h-5 text-red-400" />
                  <span>{bn('যেকোনো পরীক্ষা লাইভ এক্সাম হিসেবে ঘোষণা করুন', 'Declare Any Exam as a Live Exam')}</span>
                </h2>
                <p className="text-xs text-slate-300 mt-1">
                  {bn(
                    'এখান থেকে যেকোনো মডেল টেস্ট বা প্রকাশিত পরীক্ষাকে "লাইভ এক্সাম" ঘোষণা করলে সাথে সাথে হোমপেজ, লাইভ এক্সাম সেকশন এবং গ্লোবাল লিডারবোর্ডে যুক্ত হবে।',
                    'Declare any Model Test or published paper as Live Exam to feature it immediately in Live Exams and allow Global Leaderboard scoring.'
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs font-bold">
                <span className="px-3 py-1.5 rounded-xl bg-red-500/20 border border-red-500/40 text-red-200 tabular-nums">
                  {bn(`চলমান লাইভ: ${liveExamCount} টি`, `Live Now: ${liveExamCount}`)}
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-[#062317] border border-[#1e5c42] text-slate-300 tabular-nums">
                  {bn(`মোট পরীক্ষা: ${exams.length} টি`, `Total Exams: ${exams.length}`)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={examManageSearch}
                  onChange={(e) => setExamManageSearch(e.target.value)}
                  placeholder={bn('পরীক্ষার নাম বা আইডি খুঁজুন...', 'Search exam title or ID...')}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-white"
                />
              </div>

              <select
                value={examManageSeg}
                onChange={(e) => setExamManageSeg(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-white"
              >
                <option value="all">{bn('সব বিভাগ', 'All Segments')}</option>
                {segments.map((s) => (
                  <option key={s.id} value={s.id}>
                    {bn(s.nameBn, s.nameEn)}
                  </option>
                ))}
              </select>

              <select
                value={examManageStatus}
                onChange={(e) => setExamManageStatus(e.target.value as 'all' | Exam['status'])}
                className="px-3 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-white"
              >
                <option value="all">{bn('সকল অবস্থা', 'All Statuses')}</option>
                <option value="live">{bn('শুধুমাত্র লাইভ এক্সাম (Live)', 'Live Exams Only')}</option>
                <option value="practice">{bn('প্র্যাকটিস (Practice)', 'Practice Only')}</option>
                <option value="upcoming">{bn('আসন্ন (Upcoming)', 'Upcoming')}</option>
                <option value="archived">{bn('আর্কাইভ (Archived)', 'Archived')}</option>
              </select>
            </div>
          </div>

          <div className="space-y-2.5">
            {filteredManageExams.length === 0 ? (
              <div className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-8 text-center text-xs text-slate-400">
                {bn('ফিল্টারের সাথে মিলে এমন কোনো পরীক্ষা পাওয়া যায়নি।', 'No matching exams found.')}
              </div>
            ) : (
              filteredManageExams.slice(0, examManageLimit).map((ex) => {
                const seg = segments.find((s) => s.id === ex.segmentId);
                const isLive = ex.status === 'live';
                const isBusy = updatingExamId === ex.id;
                return (
                  <div
                    key={ex.id}
                    className={`rounded-2xl p-4 border flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition-colors ${
                      isLive
                        ? 'bg-emerald-950/35 border-emerald-500/50'
                        : 'bg-[#0b3624] border-[#174a35]/80'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide border ${
                            ex.status === 'live'
                              ? 'bg-red-500/20 border-red-400/60 text-red-200'
                              : ex.status === 'upcoming'
                                ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                                : ex.status === 'archived'
                                  ? 'bg-slate-700/60 border-slate-500/50 text-slate-300'
                                  : 'bg-indigo-500/20 border-indigo-400/40 text-indigo-200'
                          }`}
                        >
                          {ex.status === 'live' ? bn('লাইভ এক্সাম', 'LIVE EXAM') : ex.status}
                        </span>
                        {seg && (
                          <span className="text-[11px] font-semibold text-emerald-300">
                            {bn(seg.nameBn, seg.nameEn)}
                          </span>
                        )}
                        {ex.fromFirestore && (
                          <span className="text-[10px] text-cyan-300 font-semibold">
                            · {bn('ক্লাউড সিংকড', 'Cloud Synced')}
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm sm:text-base font-bold text-white truncate">
                        {bn(ex.titleBn, ex.titleEn)}
                      </h3>
                      <div className="text-[11px] text-slate-400 tabular-nums flex items-center gap-2 flex-wrap">
                        <span>{ex.totalQuestions} {bn('টি প্রশ্ন', 'Qs')}</span>
                        <span>·</span>
                        <span>{ex.durationMinutes} {bn('মিনিট', 'min')}</span>
                        <span>·</span>
                        <span>-{ex.negativeMarkPerWrong}</span>
                        <span className="text-slate-500">· ID: {ex.id}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      <select
                        value={ex.status}
                        disabled={isBusy}
                        onChange={async (e) => {
                          const nextSt = e.target.value as Exam['status'];
                          if (nextSt === ex.status) return;
                          setUpdatingExamId(ex.id);
                          try {
                            await updateExamStatus(ex, nextSt);
                          } finally {
                            setUpdatingExamId(null);
                          }
                        }}
                        className="px-3 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs font-semibold text-white disabled:opacity-60"
                      >
                        <option value="live">{bn('লাইভ (Live)', 'Live')}</option>
                        <option value="practice">{bn('প্র্যাকটিস (Practice)', 'Practice')}</option>
                        <option value="upcoming">{bn('আসন্ন (Upcoming)', 'Upcoming')}</option>
                        <option value="archived">{bn('আর্কাইভ (Archived)', 'Archived')}</option>
                      </select>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setUpdatingExamId(ex.id);
                          try {
                            await updateExamStatus(ex, isLive ? 'practice' : 'live');
                          } finally {
                            setUpdatingExamId(null);
                          }
                        }}
                        className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-colors disabled:opacity-60 ${
                          isLive
                            ? 'bg-slate-700 hover:bg-slate-600 border border-slate-500/60 text-slate-100'
                            : 'bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-950/40'
                        }`}
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Radio className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isLive
                            ? bn('লাইভ বন্ধ করুন (Practice)', 'Move to Practice')
                            : bn('লাইভ এক্সাম ঘোষণা করুন', 'Declare Live Exam')}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}

            {examManageLimit < filteredManageExams.length && (
              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  onClick={() => setExamManageLimit((prev) => prev + 30)}
                  className="px-5 py-2.5 rounded-xl bg-[#10452f] hover:bg-[#15573c] border border-indigo-500/40 text-xs font-bold text-indigo-200 transition-colors"
                >
                  {bn(
                    `আরও পরীক্ষা দেখুন (${examManageLimit}/${filteredManageExams.length})`,
                    `Load More Exams (${examManageLimit}/${filteredManageExams.length})`
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: EDIT EXISTING PAPERS & QUESTIONS */}
      {activeTab === 'edit' && (
        <div className="space-y-4">
          <div className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={editSearch}
                  onChange={(e) => setEditSearch(e.target.value)}
                  placeholder={bn('প্রশ্ন বা বিষয় খুঁজুন...', 'Search questions...')}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-white"
                />
              </div>
              <select
                value={editSegFilter}
                onChange={(e) => setEditSegFilter(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-white"
              >
                <option value="all">{bn('সব বিভাগ', 'All Segments')}</option>
                {segments.map((s) => (
                  <option key={s.id} value={s.id}>
                    {bn(s.nameBn, s.nameEn)}
                  </option>
                ))}
              </select>
              <select
                value={editSourceFilter}
                onChange={(e) => setEditSourceFilter(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-white"
              >
                <option value="all">{bn('সব প্রশ্নপত্র', 'All Question Papers')}</option>
                {uniqueSourceNames.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#174a35]">
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={regenExistingAi}
                  onChange={(e) => setRegenExistingAi(e.target.checked)}
                  className="rounded border-[#267052]"
                />
                <span>{bn('আগে থেকে থাকা ব্যাখ্যাও নতুন করে লিখুন', 'Overwrite existing explanations')}</span>
              </label>

              <button
                type="button"
                disabled={editBatchAiLoading}
                onClick={handleBatchAiEditTab}
                className="px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/45 text-amber-200 text-xs font-bold flex items-center gap-1.5 disabled:opacity-60 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {editBatchAiLoading
                    ? bn('AI ব্যাখ্যা আপডেট হচ্ছে...', 'Updating AI Explanations...')
                    : bn(`1-Click AI ব্যাখ্যা (${filteredQuestions.length} প্রশ্ন)`, `1-Click AI (${filteredQuestions.length} Qs)`)}
                </span>
              </button>
            </div>
          </div>

          {/* Exam Metadata Editor if a specific source matches an Exam */}
          {matchedExamForSource && examEditMeta && (
            <form
              onSubmit={handleSaveExamMeta}
              className="bg-indigo-950/35 border border-indigo-500/40 rounded-2xl p-4 space-y-3"
            >
              <div className="text-xs font-extrabold text-indigo-200">
                {bn('নির্বাচিত প্রশ্নপত্র ও পরীক্ষার তথ্য সম্পাদনা', 'Edit Selected Paper & Exam Metadata')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                <input
                  type="text"
                  value={examEditMeta.titleBn}
                  onChange={(e) => setExamEditMeta({ ...examEditMeta, titleBn: e.target.value })}
                  className="px-3 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-white lg:col-span-2"
                />
                <select
                  value={examEditMeta.segmentId}
                  onChange={(e) => setExamEditMeta({ ...examEditMeta, segmentId: e.target.value })}
                  className="px-3 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-white"
                >
                  {segments.map((s) => (
                    <option key={s.id} value={s.id}>
                      {bn(s.nameBn, s.nameEn)}
                    </option>
                  ))}
                </select>
                <select
                  value={examEditMeta.status}
                  onChange={(e) => setExamEditMeta({ ...examEditMeta, status: e.target.value as Exam['status'] })}
                  className="px-3 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs font-bold text-white"
                >
                  <option value="live">{bn('লাইভ এক্সাম (Live)', 'Live Exam')}</option>
                  <option value="practice">{bn('প্র্যাকটিস (Practice)', 'Practice')}</option>
                  <option value="upcoming">{bn('আসন্ন (Upcoming)', 'Upcoming')}</option>
                  <option value="archived">{bn('আর্কাইভ (Archived)', 'Archived')}</option>
                </select>
                <input
                  type="number"
                  min={1}
                  value={examEditMeta.durationMinutes}
                  onChange={(e) =>
                    setExamEditMeta({ ...examEditMeta, durationMinutes: Number(e.target.value) || 60 })
                  }
                  className="px-3 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-white"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
                >
                  {bn('পরীক্ষার তথ্য সেভ করুন', 'Save Exam Info')}
                </button>
              </div>
            </form>
          )}

          {/* Filtered Questions List */}
          <div className="space-y-3">
            {filteredQuestions.slice(0, editVisibleCount).map((q, idx) => {
              const isEditing = editingQId === q.id && editQForm;
              return (
                <div key={q.id} className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-4 space-y-3">
                  {isEditing ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-indigo-300">{bn('প্রশ্ন সম্পাদনা', 'Edit Question')}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingQId(null);
                            setEditQForm(null);
                          }}
                          className="text-xs text-slate-400 hover:text-white"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <textarea
                        rows={2}
                        value={editQForm.question}
                        onChange={(e) => setEditQForm({ ...editQForm, question: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white"
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {(['A', 'B', 'C', 'D'] as OptionKey[]).map((key) => (
                          <div key={key} className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setEditQForm({ ...editQForm, correctAnswer: key })}
                              className={`w-8 h-8 rounded-lg text-xs font-bold shrink-0 border ${
                                editQForm.correctAnswer === key
                                  ? 'bg-emerald-600 border-emerald-500 text-white'
                                  : 'bg-[#062317] border-[#1e5c42]/70 text-slate-400'
                              }`}
                            >
                              {key}
                            </button>
                            <input
                              type="text"
                              value={editQForm.options[key]}
                              onChange={(e) =>
                                setEditQForm({
                                  ...editQForm,
                                  options: { ...editQForm.options, [key]: e.target.value },
                                })
                              }
                              className="w-full px-3 py-1.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-white"
                            />
                          </div>
                        ))}
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-semibold text-slate-300">{bn('ব্যাখ্যা', 'Explanation')}</label>
                          <button
                            type="button"
                            disabled={singleQAiLoading}
                            onClick={handleGenerateSingleExistingAi}
                            className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-200 text-[11px] font-bold flex items-center gap-1"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>{singleQAiLoading ? '...' : bn('AI ব্যাখ্যা তৈরি', 'Generate AI')}</span>
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={editQForm.explanation || ''}
                          onChange={(e) => setEditQForm({ ...editQForm, explanation: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-emerald-100"
                        />
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await updateQuestion(editQForm);
                            if (ok) {
                              setEditingQId(null);
                              setEditQForm(null);
                            }
                          }}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                        >
                          {bn('আপডেট সংরক্ষণ করুন', 'Save Changes')}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="text-[11px] text-indigo-300 font-semibold flex items-center gap-2 flex-wrap">
                          <span>#{idx + 1}</span>
                          <span>·</span>
                          <span>{q.sourceName || q.segmentId}</span>
                          <span className="text-emerald-400">
                            ({bn('সঠিক:', 'Ans:')} {q.correctAnswer})
                          </span>
                        </div>
                        <div className="text-sm font-bold text-white whitespace-pre-line">{q.question}</div>
                        {q.explanation && (
                          <div className="text-xs text-slate-400 line-clamp-2 whitespace-pre-line">{q.explanation}</div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingQId(q.id);
                            setEditQForm({ ...q, options: { ...q.options } });
                          }}
                          className="p-2 rounded-lg bg-[#10452f] hover:bg-indigo-600/30 border border-[#1e5c42]/70 text-slate-200"
                          title={bn('সম্পাদনা', 'Edit')}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteQuestion(q.id)}
                          className="p-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/35 text-rose-300"
                          title={bn('মুছুন', 'Delete')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {editVisibleCount < filteredQuestions.length && (
              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  onClick={() => setEditVisibleCount((prev) => prev + 50)}
                  className="px-5 py-2.5 rounded-xl bg-[#10452f] hover:bg-[#15573c] border border-indigo-500/40 text-xs font-bold text-indigo-200 transition-colors"
                >
                  {bn(
                    `আরও প্রশ্ন দেখুন (${editVisibleCount}/${filteredQuestions.length})`,
                    `Load More Questions (${editVisibleCount}/${filteredQuestions.length})`
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: PDF EXTRACTION DIAGNOSTICS */}
      {activeTab === 'diagnostics' && (
        <PdfDiagnosticPanel
          trace={lastDiagnostic}
          onUpdateTrace={setLastDiagnostic}
          pdfEngineMode={pdfEngineMode}
          pdfOcrLang={pdfOcrLang}
          pdfColMode={pdfColMode}
          onSyncEngineMode={setPdfEngineMode}
          onSyncColMode={setPdfColMode}
        />
      )}

      {/* TAB 4: JOB CIRCULARS */}
      {activeTab === 'circulars' && <AdminJobCircularManager />}

      {/* TAB 5: NOTIFICATIONS BROADCAST */}
      {activeTab === 'notifications' && <AdminNotificationManager />}

      {/* TAB 6: APK UPLOAD & DOWNLOAD SETTINGS */}
      {activeTab === 'apk' && <AdminApkManager />}

      {/* TAB 7: ADMIN TEAM MANAGEMENT */}
      {activeTab === 'admins' && <AdminTeamManager />}

      {/* Verify Segment & Publish Modal */}
      {verifyModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#04150e]/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setVerifyModalOpen(false);
          }}
        >
          <form
            onSubmit={handlePublishSingleConfirm}
            className="w-full max-w-lg bg-[#0b3624] border border-[#1e5c42]/70 rounded-2xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-white">
                {bn('বিভাগ ও পরীক্ষার তথ্য নিশ্চিত করুন', 'Verify Segment & Exam Info')}
              </h2>
              <button
                type="button"
                onClick={() => setVerifyModalOpen(false)}
                className="w-8 h-8 rounded-lg bg-[#062317] text-slate-300 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  {bn('বিভাগ (Segment)', 'Target Segment')}
                </label>
                <select
                  value={singleMeta.segmentId}
                  onChange={(e) => setSingleMeta({ ...singleMeta, segmentId: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white"
                >
                  {segments.map((s) => (
                    <option key={s.id} value={s.id}>
                      {bn(s.nameBn, s.nameEn)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  {bn('পরীক্ষার নাম', 'Exam Name')}
                </label>
                <input
                  type="text"
                  required
                  value={singleMeta.examName}
                  onChange={(e) => setSingleMeta({ ...singleMeta, examName: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    {bn('সময় (মিনিট)', 'Minutes')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={singleMeta.durationMinutes}
                    onChange={(e) =>
                      setSingleMeta({ ...singleMeta, durationMinutes: Number(e.target.value) || 60 })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    {bn('নেগেটিভ মার্ক', 'Negative')}
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    min={0}
                    value={singleMeta.negativeMark}
                    onChange={(e) =>
                      setSingleMeta({ ...singleMeta, negativeMark: parseNumericValue(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    {bn('স্ট্যাটাস', 'Status')}
                  </label>
                  <select
                    value={verifyStatus}
                    onChange={(e) => setVerifyStatus(e.target.value as 'live' | 'practice' | 'upcoming')}
                    className="w-full px-3 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white"
                  >
                    <option value="live">{bn('লাইভ', 'Live')}</option>
                    <option value="practice">{bn('প্র্যাকটিস', 'Practice')}</option>
                    <option value="upcoming">{bn('আসন্ন', 'Upcoming')}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  {bn('মানবণ্টন / পূর্ণমান', 'Marks Distribution')}
                </label>
                <input
                  type="text"
                  value={singleMeta.marksDistribution}
                  onChange={(e) => setSingleMeta({ ...singleMeta, marksDistribution: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setVerifyModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-[#10452f] text-slate-200 text-xs font-semibold"
              >
                {bn('বাতিল', 'Cancel')}
              </button>
              <button
                type="submit"
                disabled={publishingSingle}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold disabled:opacity-60"
              >
                {publishingSingle
                  ? bn('প্রকাশ হচ্ছে...', 'Publishing...')
                  : bn(`সম্পূর্ণ প্রকাশ করুন (${singleDrafts.length} প্রশ্ন)`, `Publish (${singleDrafts.length} Qs)`)}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
