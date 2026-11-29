import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileSearch,
  Layers,
  Play,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type {
  AiBatchDiagnostic,
  ExtractionDiagnosticTrace,
  OptionKey,
  PdfColMode,
  PdfEngineMode,
  PdfOcrLang,
  PdfPageDiagnostic,
} from '../types';
import {
  evaluateExtractionQuality,
  extractTextFromUploadedFile,
  parseMcqsLocallyWithDiagnostics,
  requestAiExtractMcqs,
} from '../utils/pdfExtractor';

interface PdfDiagnosticPanelProps {
  trace: ExtractionDiagnosticTrace | null;
  onUpdateTrace: (next: ExtractionDiagnosticTrace) => void;
  pdfEngineMode: PdfEngineMode;
  pdfOcrLang: PdfOcrLang;
  pdfColMode: PdfColMode;
  onSyncEngineMode?: (mode: PdfEngineMode) => void;
  onSyncColMode?: (mode: PdfColMode) => void;
}

type StageView = 'all' | 'raw' | 'chunks' | 'mapped';
type ChunkFilter = 'all' | 'skipped' | 'mapped';
type MappedFilter = 'all' | 'issues' | 'clean';

export const PdfDiagnosticPanel: React.FC<PdfDiagnosticPanelProps> = ({
  trace,
  onUpdateTrace,
  pdfEngineMode,
  pdfOcrLang,
  pdfColMode,
  onSyncEngineMode,
  onSyncColMode,
}) => {
  const { bn, segments, showToast } = useApp();

  const [stageView, setStageView] = useState<StageView>('all');
  const [chunkFilter, setChunkFilter] = useState<ChunkFilter>('all');
  const [mappedFilter, setMappedFilter] = useState<MappedFilter>('all');
  const [showJsonInspector, setShowJsonInspector] = useState(false);
  const [expandedPage, setExpandedPage] = useState<number | null>(null);

  // Diagnostic Lab runner state
  const [labFile, setLabFile] = useState<File | null>(null);
  const [labDragging, setLabDragging] = useState(false);
  const [labPasteText, setLabPasteText] = useState('');
  const [runningLab, setRunningLab] = useState(false);
  const [labStatus, setLabStatus] = useState('');

  const summary = useMemo(() => {
    if (!trace) return null;
    const totalChunks = trace.chunks.length;
    const mappedChunks = trace.chunks.filter((c) => c.status !== 'skipped').length;
    const skippedChunks = trace.chunks.filter((c) => c.status === 'skipped').length;
    const unreadablePages = trace.pages.filter((p) => p.unreadable).length;
    const incompleteDrafts = trace.finalDrafts.filter(
      (d) => d.options.A === '-' || d.options.B === '-' || d.options.C === '-' || d.options.D === '-'
    ).length;
    const needsVerifyCount = trace.finalDrafts.filter((d) => d.needsVerify).length;
    const withExpCount = trace.finalDrafts.filter((d) => Boolean((d.explanation || '').trim())).length;

    return {
      totalChunks,
      mappedChunks,
      skippedChunks,
      unreadablePages,
      incompleteDrafts,
      needsVerifyCount,
      withExpCount,
    };
  }, [trace]);

  const filteredChunks = useMemo(() => {
    if (!trace) return [];
    if (chunkFilter === 'skipped') return trace.chunks.filter((c) => c.status === 'skipped');
    if (chunkFilter === 'mapped') return trace.chunks.filter((c) => c.status !== 'skipped');
    return trace.chunks;
  }, [trace, chunkFilter]);

  const filteredMapped = useMemo(() => {
    if (!trace) return [];
    return trace.finalDrafts
      .map((draft, idx) => ({ draft, idx }))
      .filter(({ draft }) => {
        const hasIssue =
          Boolean(draft.needsVerify) ||
          draft.options.A === '-' ||
          draft.options.B === '-' ||
          draft.options.C === '-' ||
          draft.options.D === '-';
        if (mappedFilter === 'issues') return hasIssue;
        if (mappedFilter === 'clean') return !hasIssue;
        return true;
      });
  }, [trace, mappedFilter]);

  const runDiagnosticTest = async (useAi: boolean) => {
    if (!labFile && !labPasteText.trim()) {
      showToast(
        bn('ডায়াগনস্টিক চালানোর জন্য PDF/ফাইল আপলোড করুন অথবা টেক্সট পেস্ট করুন।', 'Upload a file or paste text first.'),
        'error'
      );
      return;
    }

    setRunningLab(true);
    setLabStatus(bn('ডায়াগনস্টিক বিশ্লেষণ চলছে...', 'Running extraction diagnostics...'));
    const t0 = Date.now();
    let pages: PdfPageDiagnostic[] = [];
    let rawConcat = '';
    let pageMeta = { pageCount: 1, unreadablePages: 0 };
    let extractedText = labPasteText;
    let localErrMsg = '';
    const aiBatches: AiBatchDiagnostic[] = [];

    try {
      if (labFile) {
        try {
          extractedText = await extractTextFromUploadedFile(labFile, {
            pdfEngineMode,
            pdfOcrLang,
            pdfColMode,
            onProgress: setLabStatus,
            onMeta: (m) => {
              pageMeta = m;
            },
            onPageDiagnostics: (pgs, rawAll) => {
              pages = pgs;
              rawConcat = rawAll;
            },
          });
        } catch (fileErr) {
          localErrMsg = fileErr instanceof Error ? fileErr.message : 'PDF reading error';
        }
      }

      const rawSource = rawConcat || extractedText || labPasteText || '';
      const localRes = parseMcqsLocallyWithDiagnostics(extractedText || '', labFile?.name || 'Diagnostic Test');
      const quality = evaluateExtractionQuality(
        localRes.drafts,
        localRes.normalizedText,
        pageMeta.pageCount,
        pageMeta.unreadablePages
      );

      let finalDrafts = localRes.drafts;
      let normalizedInputText = localRes.normalizedText;
      let executionPath = useAi ? 'লোকাল পার্সার (AI প্রয়োজন হয়নি)' : 'শুধু লোকাল পার্সার';
      let runError = localErrMsg || undefined;

      if (useAi && (quality.isLowQuality || localRes.drafts.length === 0)) {
        setLabStatus(bn('AI স্মার্ট এক্সট্র্যাকশন টেস্ট চলছে...', 'Testing Gemini AI extraction...'));
        const isPdfOrImg =
          Boolean(labFile) &&
          (/\.pdf$/i.test(labFile!.name) ||
            labFile!.type === 'application/pdf' ||
            Boolean(labFile!.type?.startsWith('image/')));
        const hasReadableExtractedText =
          (extractedText || '').trim().length >= 120 &&
          pageMeta.unreadablePages === 0 &&
          !/[\uFFFD\uE000-\uF8FF]/.test(extractedText || '');
        const sendPreprocessedTextToAi = hasReadableExtractedText || (!isPdfOrImg && (extractedText || labPasteText).trim().length > 0);
        try {
          const aiRes = await requestAiExtractMcqs({
            file: !sendPreprocessedTextToAi && isPdfOrImg ? labFile! : undefined,
            text: sendPreprocessedTextToAi ? extractedText || labPasteText : undefined,
            examName: labFile?.name?.replace(/\.[^.]+$/, '') || 'Diagnostic Test',
            segments,
            onProgress: setLabStatus,
            onDiagnostic: (b) => aiBatches.push(b),
          });
          if (aiRes.drafts.length >= localRes.drafts.length && aiRes.drafts.length > 0) {
            finalDrafts = aiRes.drafts;
            if (aiRes.rawText) normalizedInputText = aiRes.rawText;
            executionPath = aiBatches.some((b) => b.mode === 'page_images')
              ? 'লোকাল দুর্বল -> AI ৩-পৃষ্ঠা JPEG ব্যাচ'
              : sendPreprocessedTextToAi
                ? 'প্রি-প্রসেসড টেক্সট -> AI এক্সট্র্যাক্ট'
                : 'লোকাল দুর্বল -> AI ডাইরেক্ট এক্সট্র্যাক্ট';
          } else {
            executionPath = 'লোকাল -> AI চেষ্টা করা হয়েছে (০টি নতুন প্রশ্ন)';
          }
        } catch (aiErr) {
          runError = aiErr instanceof Error ? aiErr.message : 'AI extraction error';
          executionPath = 'লোকাল -> AI ব্যর্থ';
        }
      } else if (!useAi && quality.isLowQuality) {
        executionPath = 'লোকাল পার্সার (মান দুর্বল চিহ্নিত)';
      }

      const nextTrace: ExtractionDiagnosticTrace = {
        id: `diag-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        sourceMode: 'diagnostic_lab',
        fileName: labFile?.name,
        fileSizeBytes: labFile?.size,
        mimeType: labFile?.type || (labFile ? 'application/pdf' : 'text/plain'),
        engineMode: pdfEngineMode,
        colMode: pdfColMode,
        ocrLang: pdfOcrLang,
        executionPath,
        durationMs: Date.now() - t0,
        rawInputText: rawSource,
        normalizedInputText,
        preprocessingStats: localRes.preprocessingStats,
        pages,
        answerKeyMap: localRes.answerKeyMap,
        chunks: localRes.chunks,
        aiBatches,
        qualityCheck: quality,
        finalDrafts,
        error: runError,
      };
      onUpdateTrace(nextTrace);
      showToast(
        bn(
          `ডায়াগনস্টিক সম্পন্ন: ${localRes.chunks.length} চাঙ্ক → ${finalDrafts.length} MCQ`,
          `Diagnostics ready: ${localRes.chunks.length} chunks → ${finalDrafts.length} MCQs`
        ),
        runError && finalDrafts.length === 0 ? 'error' : 'success'
      );
    } finally {
      setRunningLab(false);
      setLabStatus('');
    }
  };

  const handleCopyReport = async () => {
    if (!trace) return;
    const report = {
      timestamp: trace.timestamp,
      sourceMode: trace.sourceMode,
      fileName: trace.fileName,
      fileSizeBytes: trace.fileSizeBytes,
      engineMode: trace.engineMode,
      colMode: trace.colMode,
      executionPath: trace.executionPath,
      durationMs: trace.durationMs,
      error: trace.error,
      qualityCheck: trace.qualityCheck,
      pages: trace.pages,
      answerKeyMap: trace.answerKeyMap,
      chunks: trace.chunks,
      aiBatches: trace.aiBatches,
      finalDraftsCount: trace.finalDrafts.length,
      finalDraftsSample: trace.finalDrafts.slice(0, 25),
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
      showToast(bn('ডায়াগনস্টিক রিপোর্ট ক্লিপবোর্ডে কপি হয়েছে!', 'Diagnostic report copied!'), 'success');
    } catch {
      showToast(bn('কপি করা যায়নি। ডাউনলোড বাটন ব্যবহার করুন।', 'Could not copy; use Download.'), 'error');
    }
  };

  const handleDownloadReport = () => {
    if (!trace) return;
    const blob = new Blob([JSON.stringify(trace, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pdf-diagnostic-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatBytes = (bytes?: number) => {
    if (!bytes) return '-';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="space-y-5">
      {/* Diagnostic Lab Control Surface */}
      <div className="bg-[#0b3624] border border-[#174a35] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <FileSearch className="w-4 h-4 text-indigo-400" />
              <span>{bn('PDF ও টেক্সট এক্সট্র্যাকশন ডায়াগনস্টিক ল্যাব', 'PDF & MCQ Extraction Diagnostics')}</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              {bn(
                'এখানে র ইনপুট (পৃষ্ঠা-ভিত্তিক টেক্সট ও ফন্ট), প্রসেসড চাঙ্ক (কোন ব্লক ম্যাপ হয়েছে বা কেন বাদ পড়েছে) এবং চূড়ান্ত MCQ ম্যাপিং পাশাপাশি দেখতে পারবেন। "প্রশ্নপত্র তৈরি করুন" ট্যাবে যেকোনো ফাইল আপলোড বা পেস্ট করলে তার রিপোর্টও স্বয়ংক্রিয়ভাবে এখানে দেখা যাবে।',
                'Inspect raw input, page layers, processed chunks (including skip reasons), AI batches, and final MCQ mappings side-by-side.'
              )}
            </p>
          </div>
          {trace && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyReport}
                className="px-3 py-2 rounded-lg bg-[#062317] hover:bg-[#15573c] border border-[#1e5c42] text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{bn('রিপোর্ট কপি', 'Copy JSON')}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadReport}
                className="px-3 py-2 rounded-lg bg-[#062317] hover:bg-[#15573c] border border-[#1e5c42] text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{bn('ডাউনলোড JSON', 'Export JSON')}</span>
              </button>
            </div>
          )}
        </div>

        {/* Test Inputs */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-3 border-t border-[#174a35]/80">
          <div className="lg:col-span-5 space-y-3">
            <label className="block text-xs font-semibold text-slate-300">
              {bn('টেস্টের জন্য PDF / ইমেজ / TXT নির্বাচন করুন', 'Select PDF / Image / TXT to Diagnose')}
            </label>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setLabDragging(true);
              }}
              onDragLeave={() => setLabDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setLabDragging(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) {
                  setLabFile(dropped);
                  showToast(bn(`ডায়াগনস্টিক ফাইল সংযুক্ত হয়েছে: ${dropped.name}`, `Attached: ${dropped.name}`), 'info');
                }
              }}
              className={`relative flex items-center justify-between gap-2 min-h-[42px] px-3.5 py-2.5 rounded-xl border border-dashed text-xs transition-colors ${
                labDragging
                  ? 'bg-indigo-600/30 border-indigo-300 text-white'
                  : labFile
                    ? 'bg-emerald-950/35 border-emerald-500/50 text-emerald-200'
                    : 'bg-[#062317] hover:bg-[#082b1c] border-indigo-500/45 text-slate-200'
              }`}
            >
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,application/pdf,image/*,text/plain"
                aria-label={bn('ডায়াগনস্টিক ফাইল বেছে নিন', 'Choose file to diagnose')}
                onChange={(e) => {
                  const inputEl = e.currentTarget;
                  const f = inputEl.files?.[0] || null;
                  if (f) {
                    setLabFile(f);
                    showToast(bn(`ডায়াগনস্টিক ফাইল সংযুক্ত হয়েছে: ${f.name}`, `Attached: ${f.name}`), 'info');
                  }
                  inputEl.value = '';
                }}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
              />
              <span className="flex items-center gap-2 truncate">
                {labFile ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <Upload className="w-4 h-4 text-indigo-400 shrink-0" />
                )}
                <span className="truncate">
                  {labFile ? `${labFile.name} (${formatBytes(labFile.size)})` : bn('ফাইল বেছে নিন অথবা টেনে ছাড়ুন (.pdf, .png, .txt)', 'Choose or drop file...')}
                </span>
              </span>
              {labFile && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setLabFile(null);
                  }}
                  className="relative z-20 px-2 py-0.5 rounded bg-[#082b1c]/80 text-rose-300 hover:text-rose-200 text-[11px] font-semibold shrink-0"
                >
                  {bn('বাদ দিন', 'Clear')}
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">{bn('ইঞ্জিন মোড', 'Engine Mode')}</label>
                <select
                  value={pdfEngineMode}
                  onChange={(e) => onSyncEngineMode?.(e.target.value as PdfEngineMode)}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#062317] border border-[#1e5c42]/80 text-xs text-white"
                >
                  <option value="auto">{bn('অটো (স্মার্ট)', 'Auto')}</option>
                  <option value="ocr">{bn('ফোর্স OCR', 'Force OCR')}</option>
                  <option value="text">{bn('শুধু টেক্সট', 'Text Only')}</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">{bn('কলাম মোড', 'Columns')}</label>
                <select
                  value={pdfColMode}
                  onChange={(e) => onSyncColMode?.(e.target.value as PdfColMode)}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#062317] border border-[#1e5c42]/80 text-xs text-white"
                >
                  <option value="auto">{bn('অটো', 'Auto')}</option>
                  <option value="2col">{bn('২ কলাম', '2 Columns')}</option>
                  <option value="1col">{bn('১ কলাম', '1 Column')}</option>
                </select>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-2">
            <label className="block text-xs font-semibold text-slate-300">
              {bn('অথবা কাঁচা প্রশ্ন টেক্সট পেস্ট করে চাঙ্কিং যাচাই করুন', 'Or Paste Raw Text to Inspect Chunking & Mapping')}
            </label>
            <textarea
              rows={4}
              value={labPasteText}
              onChange={(e) => setLabPasteText(e.target.value)}
              placeholder={bn(
                'এখানে PDF থেকে কপি করা ভাঙা বা সাধারণ প্রশ্ন টেক্সট পেস্ট করুন...',
                'Paste raw PDF or question text here...'
              )}
              className="w-full px-3 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]/80 text-xs text-white font-mono focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={runningLab}
              onClick={() => runDiagnosticTest(false)}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{bn('লোকাল পার্সার ডায়াগনস্টিক চালান', 'Run Local Parser Diagnostics')}</span>
            </button>

            <button
              type="button"
              disabled={runningLab}
              onClick={() => runDiagnosticTest(true)}
              className="px-4 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/45 disabled:opacity-60 text-amber-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{bn('AI সহ পূর্ণ ডায়াগনস্টিক চালান', 'Run Full Diagnostics (with AI)')}</span>
            </button>
          </div>
          {labStatus && <div className="text-xs font-medium text-amber-300">{labStatus}</div>}
        </div>
      </div>

      {/* Empty State */}
      {!trace && (
        <div className="bg-[#0b3624] border border-[#174a35] rounded-2xl p-10 text-center space-y-2">
          <Layers className="w-8 h-8 text-slate-500 mx-auto" />
          <div className="text-sm font-semibold text-slate-200">
            {bn('এখনো কোনো এক্সট্র্যাকশন ট্রেস রেকর্ড হয়নি', 'No extraction trace captured yet')}
          </div>
          <p className="text-xs text-slate-400 max-w-xl mx-auto leading-relaxed">
            {bn(
              'উপর থেকে একটি PDF/টেক্সট দিয়ে ডায়াগনস্টিক চালান অথবা "প্রশ্নপত্র তৈরি করুন" ট্যাবে PDF আপলোড/এক্সট্র্যাক্ট করুন — প্রতিটি ধাপের র ইনপুট, প্রসেসড চাঙ্ক ও চূড়ান্ত MCQ ফলাফল এখানে চলে আসবে।',
              'Run a diagnostic above or upload/extract a PDF in Create Question Paper to inspect the full pipeline trace here.'
            )}
          </p>
        </div>
      )}

      {/* Trace Results */}
      {trace && summary && (
        <div className="space-y-4">
          {/* Pipeline Metrics Strip */}
          <div className="bg-[#0b3624] border border-[#174a35] rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 border-b border-[#174a35]/80 pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-white">{trace.fileName || bn('সরাসরি পেস্ট ইনপুট', 'Pasted Text Input')}</span>
                {trace.fileSizeBytes ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatBytes(trace.fileSizeBytes)}</span>
                  </>
                ) : null}
                <span aria-hidden="true">·</span>
                <span>{trace.executionPath}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{trace.durationMs} ms</span>
              </div>
              <div className="font-mono tabular-nums text-[11px] text-slate-500">
                {trace.timestamp} · {trace.engineMode}/{trace.colMode}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-[#062317] border border-[#174a35]/90">
                <div className="text-[11px] text-slate-400">{bn('১. র ইনপুট', '1. Raw Input')}</div>
                <div className="text-lg font-bold text-white font-mono tabular-nums mt-0.5">
                  {trace.rawInputText.length.toLocaleString()} <span className="text-xs font-normal text-slate-400">{bn('অক্ষর', 'chars')}</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
                  {trace.pages.length > 0
                    ? bn(`${trace.pages.length} পৃষ্ঠা (${summary.unreadablePages} অপাঠ্য)`, `${trace.pages.length} pages (${summary.unreadablePages} unreadable)`)
                    : bn(`${trace.rawInputText.split('\n').filter(Boolean).length} লাইন`, `${trace.rawInputText.split('\n').filter(Boolean).length} lines`)}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#062317] border border-[#174a35]/90">
                <div className="text-[11px] text-slate-400">{bn('২. প্রসেসড চাঙ্ক', '2. Processed Chunks')}</div>
                <div className="text-lg font-bold text-white font-mono tabular-nums mt-0.5">
                  {summary.totalChunks} <span className="text-xs font-normal text-slate-400">{bn('ব্লক', 'blocks')}</span>
                </div>
                <div className="text-[11px] mt-0.5 font-mono tabular-nums">
                  <span className="text-emerald-300">{summary.mappedChunks} {bn('ম্যাপ', 'mapped')}</span>
                  <span className="text-slate-600 mx-1">/</span>
                  <span className={summary.skippedChunks > 0 ? 'text-rose-300' : 'text-slate-400'}>
                    {summary.skippedChunks} {bn('বাদ', 'skipped')}
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#062317] border border-[#174a35]/90">
                <div className="text-[11px] text-slate-400">{bn('৩. চূড়ান্ত MCQ', '3. Final Mapped MCQs')}</div>
                <div className="text-lg font-bold text-emerald-300 font-mono tabular-nums mt-0.5">
                  {trace.finalDrafts.length} <span className="text-xs font-normal text-slate-400">{bn('প্রশ্ন', 'MCQs')}</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
                  {bn(`ব্যাখ্যা ${summary.withExpCount}টি · যাচাই ${summary.needsVerifyCount}টি`, `${summary.withExpCount} exp · ${summary.needsVerifyCount} verify`)}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#062317] border border-[#174a35]/90">
                <div className="text-[11px] text-slate-400">{bn('অসম্পূর্ণ অপশন / উত্তরমালা', 'Incomplete / Keys')}</div>
                <div className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${summary.incompleteDrafts > 0 ? 'text-amber-300' : 'text-white'}`}>
                  {summary.incompleteDrafts} <span className="text-xs font-normal text-slate-400">{bn('অসম্পূর্ণ', 'partial')}</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
                  {bn(`উত্তরমালা কী: ${Object.keys(trace.answerKeyMap).length}টি`, `Answer keys: ${Object.keys(trace.answerKeyMap).length}`)}
                </div>
              </div>
            </div>

            {trace.preprocessingStats && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#174a35]/80 text-[11px] text-slate-300 font-mono tabular-nums">
                <span className="font-sans font-semibold text-indigo-300">
                  {bn('টেক্সট প্রি-প্রসেসিং:', 'Text Normalization:')}
                </span>
                <span>{bn(`নম্বর-ডট: ${trace.preprocessingStats.numberDotsNormalized}`, `Number-dots: ${trace.preprocessingStats.numberDotsNormalized}`)}</span>
                <span>{bn(`লেটার-বুলেট: ${trace.preprocessingStats.letterBulletsNormalized}`, `Letter-bullets: ${trace.preprocessingStats.letterBulletsNormalized}`)}</span>
                <span>{bn(`ইনডেন্টেশন: ${trace.preprocessingStats.indentationLinesNormalized}`, `Indents: ${trace.preprocessingStats.indentationLinesNormalized}`)}</span>
                <span>{bn(`ইনলাইন-স্প্লিট: ${trace.preprocessingStats.inlineOptionsSplit}`, `Splits: ${trace.preprocessingStats.inlineOptionsSplit}`)}</span>
                <span>{bn(`র‍্যাপ-জয়েন: ${trace.preprocessingStats.wrappedMarkersJoined}`, `Joins: ${trace.preprocessingStats.wrappedMarkersJoined}`)}</span>
              </div>
            )}

            {/* Actionable Failure Diagnosis Reasons */}
            {(trace.error || trace.qualityCheck.reasons.length > 0 || summary.skippedChunks > 0) && (
              <div className="p-3.5 rounded-xl bg-amber-950/25 border border-amber-500/35 space-y-1.5">
                <div className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>{bn('ব্যর্থতা বা কম প্রশ্ন পাওয়ার সম্ভাব্য কারণসমূহ', 'Detected Extraction Issues')}</span>
                </div>
                <ul className="space-y-1 text-xs text-amber-100/90 pl-5 list-disc">
                  {trace.error && <li className="text-rose-300 font-medium">{trace.error}</li>}
                  {trace.qualityCheck.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                  {summary.skippedChunks > 0 && (
                    <li>
                      {bn(
                        `${summary.skippedChunks}টি চিহ্নিত ব্লকে পর্যাপ্ত অপশন ফরম্যাট (ক/খ/গ/ঘ বা A/B/C/D) না থাকায় বাদ পড়েছে — "প্রসেসড চাঙ্ক" অংশে বিস্তারিত দেখুন।`,
                        `${summary.skippedChunks} chunk(s) were skipped because valid option prefixes (A/B/C/D or ক/খ/গ/ঘ) were missing.`
                      )}
                    </li>
                  )}
                </ul>
              </div>
            )}

            {/* Stage Switcher */}
            <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#062317] border border-[#174a35] w-fit">
              {(
                [
                  { id: 'all', label: bn('সবগুলো একসাথে', 'Side-by-Side (All)') },
                  { id: 'raw', label: bn('১. র ইনপুট', '1. Raw Input') },
                  { id: 'chunks', label: bn(`২. প্রসেসড চাঙ্ক (${trace.chunks.length})`, `2. Chunks (${trace.chunks.length})`) },
                  { id: 'mapped', label: bn(`৩. চূড়ান্ত MCQ (${trace.finalDrafts.length})`, `3. Final MCQs (${trace.finalDrafts.length})`) },
                ] as Array<{ id: StageView; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStageView(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    stageView === tab.id ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Stage Panels Grid */}
          <div className={stageView === 'all' ? 'grid grid-cols-1 xl:grid-cols-3 gap-4 items-start' : 'space-y-4'}>
            {/* PANEL 1: RAW INPUT */}
            {(stageView === 'all' || stageView === 'raw') && (
              <section className="bg-[#0b3624] border border-[#174a35] rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-[#174a35] pb-2.5">
                  <h3 className="text-sm font-bold text-white">
                    {bn('১. র ইনপুট ও পেজ লেয়ার', '1. Raw Input & Pages')}
                  </h3>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">
                    {trace.rawInputText.length.toLocaleString()} {bn('অক্ষর', 'chars')}
                  </span>
                </div>

                {trace.pages.length > 0 && (
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {trace.pages.map((pg) => {
                      const isExp = expandedPage === pg.pageNumber;
                      return (
                        <div key={pg.pageNumber} className="rounded-xl bg-[#062317] border border-[#174a35] p-2.5 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 font-mono tabular-nums">
                              <span className="font-bold text-white">{bn(`পৃষ্ঠা ${pg.pageNumber}`, `Page ${pg.pageNumber}`)}</span>
                              <span className="text-slate-500">·</span>
                              <span className="text-slate-300">{pg.rawCharCount}→{pg.normalizedCharCount} chars</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setExpandedPage(isExp ? null : pg.pageNumber)}
                              className="text-[11px] text-indigo-300 hover:text-indigo-200 flex items-center gap-0.5"
                            >
                              <span>{isExp ? bn('সংক্ষিপ্ত', 'Less') : bn('বিস্তারিত', 'Inspect')}</span>
                              {isExp ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                            </button>
                          </div>
                          <div className={`text-[11px] ${pg.unreadable ? 'text-amber-300' : 'text-emerald-300'}`}>
                            {pg.reason}
                          </div>
                          {pg.fonts.length > 0 && (
                            <div className="text-[10px] font-mono text-slate-400 truncate">
                              Fonts: {pg.fonts.join(', ')}
                            </div>
                          )}
                          {isExp && (
                            <div className="pt-2 border-t border-[#174a35] space-y-2">
                              <div>
                                <div className="text-[10px] text-slate-400 mb-1">{bn('র টেক্সট (Raw)', 'Raw Sample')}</div>
                                <pre className="p-2 rounded-lg bg-[#04150e] text-[11px] font-mono text-slate-300 whitespace-pre-wrap break-words max-h-40 overflow-y-auto">
                                  {pg.rawSample || bn('(খালি — কোনো টেক্সট লেয়ার নেই)', '(Empty — no text layer)')}
                                </pre>
                              </div>
                              <div>
                                <div className="text-[10px] text-slate-400 mb-1">{bn('নরমালাইজড (Normalized)', 'Normalized Sample')}</div>
                                <pre className="p-2 rounded-lg bg-[#04150e] text-[11px] font-mono text-emerald-200/90 whitespace-pre-wrap break-words max-h-40 overflow-y-auto">
                                  {pg.normalizedSample || bn('(খালি)', '(Empty)')}
                                </pre>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div>
                  <div className="text-[11px] font-semibold text-slate-400 mb-1.5">
                    {bn('সম্পূর্ণ র টেক্সট প্রিভিউ', 'Full Raw Input Text')}
                  </div>
                  <pre className="p-3 rounded-xl bg-[#062317] border border-[#174a35] text-[11px] font-mono text-slate-200 whitespace-pre-wrap break-words max-h-[420px] overflow-y-auto leading-relaxed">
                    {trace.rawInputText || bn('(কোনো র টেক্সট পাওয়া যায়নি — ফাইলটি সম্পূর্ণ স্ক্যানড/ছবি হতে পারে)', '(No raw text extracted — likely image/scanned PDF)')}
                  </pre>
                </div>
              </section>
            )}

            {/* PANEL 2: PROCESSED CHUNKS */}
            {(stageView === 'all' || stageView === 'chunks') && (
              <section className="bg-[#0b3624] border border-[#174a35] rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#174a35] pb-2.5">
                  <h3 className="text-sm font-bold text-white">
                    {bn('২. প্রসেসড চাঙ্ক ও AI ব্যাচ', '2. Processed Chunks & Batches')}
                  </h3>
                  <div className="flex items-center gap-1">
                    {(['all', 'mapped', 'skipped'] as ChunkFilter[]).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setChunkFilter(f)}
                        className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors ${
                          chunkFilter === f ? 'bg-indigo-600 text-white' : 'bg-[#062317] text-slate-400 hover:text-white'
                        }`}
                      >
                        {f === 'all' ? bn('সব', 'All') : f === 'mapped' ? bn('ম্যাপড', 'Mapped') : bn('বাদ পড়া', 'Skipped')}
                      </button>
                    ))}
                  </div>
                </div>

                {/* AI Batches Log */}
                {trace.aiBatches.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-400">
                      {bn('AI এক্সট্র্যাকশন ব্যাচসমূহ', 'AI Processing Batches')}
                    </div>
                    {trace.aiBatches.map((b, i) => (
                      <div key={i} className="p-2.5 rounded-xl bg-[#062317] border border-[#174a35] text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white">{b.batchLabel}</span>
                          <span className={`font-mono tabular-nums text-[11px] ${b.status === 'success' ? 'text-emerald-300' : 'text-rose-300'}`}>
                            {b.status === 'success' ? `${b.questionsReturned} Qs · ${b.durationMs}ms` : 'FAILED'}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {b.mode} {b.modelUsed ? `· ${b.modelUsed}` : ''}
                        </div>
                        {b.error && <div className="text-[11px] text-rose-300">{b.error}</div>}
                      </div>
                    ))}
                  </div>
                )}

                {/* Answer Key Map */}
                {Object.keys(trace.answerKeyMap).length > 0 && (
                  <div className="p-2.5 rounded-xl bg-[#062317] border border-[#174a35] space-y-1">
                    <div className="text-[11px] font-semibold text-slate-400">
                      {bn(`শনাক্তকৃত উত্তরমালা টেবিল (${Object.keys(trace.answerKeyMap).length}টি)`, `Detected Answer Key Table (${Object.keys(trace.answerKeyMap).length})`)}
                    </div>
                    <div className="text-[11px] font-mono text-emerald-300 break-words leading-relaxed">
                      {(Object.entries(trace.answerKeyMap) as Array<[string, OptionKey]>)
                        .slice(0, 40)
                        .map(([k, v]) => `${k}:${v}`)
                        .join(' · ')}
                      {Object.keys(trace.answerKeyMap).length > 40 ? ' ...' : ''}
                    </div>
                  </div>
                )}

                {/* Normalized Text */}
                {trace.normalizedInputText && (
                  <details className="rounded-xl bg-[#062317] border border-[#174a35] p-2.5">
                    <summary className="text-[11px] font-semibold text-slate-300 cursor-pointer select-none">
                      {bn(`নরমালাইজড ও রি-অর্ডার্ড টেক্সট দেখুন (${trace.normalizedInputText.length} অক্ষর)`, `View Normalized Text (${trace.normalizedInputText.length} chars)`)}
                    </summary>
                    <pre className="mt-2 pt-2 border-t border-[#174a35] text-[11px] font-mono text-emerald-200/85 whitespace-pre-wrap break-words max-h-56 overflow-y-auto">
                      {trace.normalizedInputText}
                    </pre>
                  </details>
                )}

                {/* Chunks List */}
                <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                  {filteredChunks.length === 0 ? (
                    <div className="p-4 rounded-xl bg-[#062317] border border-[#174a35] text-xs text-slate-400 text-center">
                      {trace.chunks.length === 0
                        ? bn('লোকাল চাঙ্ক পাওয়া যায়নি (AI সরাসরি ডকুমেন্ট পড়েছে বা টেক্সট খালি ছিল)।', 'No local chunks produced (direct AI media extraction or empty input).')
                        : bn('এই ফিল্টারে কোনো চাঙ্ক নেই।', 'No chunks match this filter.')}
                    </div>
                  ) : (
                    filteredChunks.map((chk) => (
                      <div
                        key={chk.index}
                        className={`p-3 rounded-xl bg-[#062317] border space-y-2 ${
                          chk.status === 'skipped' ? 'border-rose-500/35' : 'border-[#174a35]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="font-mono tabular-nums font-bold text-white">
                            #{chk.index} {chk.hasNumber ? `(Q.${chk.num})` : '(Unnumbered)'}
                          </div>
                          <div className="font-mono tabular-nums text-[11px] text-slate-400">
                            {chk.lineCount}L · {chk.detectedOptionCount} opts ·{' '}
                            <span
                              className={
                                chk.status === 'skipped'
                                  ? 'text-rose-300 font-semibold'
                                  : chk.status === 'mapped_fallback'
                                    ? 'text-amber-300 font-semibold'
                                    : 'text-emerald-300 font-semibold'
                              }
                            >
                              {chk.status === 'skipped' ? 'SKIPPED' : chk.status === 'mapped_fallback' ? 'FALLBACK' : 'MAPPED'}
                            </span>
                          </div>
                        </div>

                        <div className={`text-[11px] ${chk.status === 'skipped' ? 'text-rose-200' : 'text-slate-300'}`}>
                          {chk.reason}
                        </div>

                        <pre className="p-2 rounded-lg bg-[#04150e] text-[11px] font-mono text-slate-300 whitespace-pre-wrap break-words max-h-32 overflow-y-auto">
                          {chk.rawBlock}
                        </pre>
                      </div>
                    ))
                  )}
                </div>
              </section>
            )}

            {/* PANEL 3: FINAL MCQ MAPPING RESULT */}
            {(stageView === 'all' || stageView === 'mapped') && (
              <section className="bg-[#0b3624] border border-[#174a35] rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#174a35] pb-2.5">
                  <h3 className="text-sm font-bold text-white">
                    {bn('৩. চূড়ান্ত MCQ ম্যাপিং ফলাফল', '3. Final MCQ Mapping')}
                  </h3>
                  <div className="flex items-center gap-1">
                    {(['all', 'issues', 'clean'] as MappedFilter[]).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setMappedFilter(f)}
                        className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors ${
                          mappedFilter === f ? 'bg-indigo-600 text-white' : 'bg-[#062317] text-slate-400 hover:text-white'
                        }`}
                      >
                        {f === 'all' ? bn('সব', 'All') : f === 'issues' ? bn('ত্রুটিযুক্ত', 'Issues') : bn('সঠিক', 'Clean')}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-400 font-mono tabular-nums">
                    {bn(`প্রদর্শিত: ${filteredMapped.length}/${trace.finalDrafts.length}`, `Showing: ${filteredMapped.length}/${trace.finalDrafts.length}`)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowJsonInspector((p) => !p)}
                    className="text-indigo-300 hover:text-indigo-200 font-semibold"
                  >
                    {showJsonInspector ? bn('কার্ড ভিউ দেখুন', 'Show Card View') : bn('কাঁচা JSON দেখুন', 'Show Raw JSON')}
                  </button>
                </div>

                {showJsonInspector ? (
                  <pre className="p-3 rounded-xl bg-[#062317] border border-[#174a35] text-[11px] font-mono text-sky-200 whitespace-pre-wrap break-words max-h-[520px] overflow-y-auto">
                    {JSON.stringify(
                      filteredMapped.map(({ draft }) => ({
                        question: draft.question,
                        options: draft.options,
                        correctAnswer: draft.correctAnswer,
                        needsVerify: draft.needsVerify,
                        explanation: draft.explanation,
                      })),
                      null,
                      2
                    )}
                  </pre>
                ) : (
                  <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                    {filteredMapped.length === 0 ? (
                      <div className="p-4 rounded-xl bg-[#062317] border border-[#174a35] text-xs text-slate-400 text-center">
                        {bn('ম্যাপ করা কোনো প্রশ্ন নেই।', 'No mapped MCQs in this view.')}
                      </div>
                    ) : (
                      filteredMapped.map(({ draft, idx }) => {
                        const missingKeys = (['A', 'B', 'C', 'D'] as OptionKey[]).filter((k) => draft.options[k] === '-');
                        return (
                          <div
                            key={draft.id}
                            className={`p-3 rounded-xl bg-[#062317] border space-y-2 ${
                              missingKeys.length > 0 || draft.needsVerify ? 'border-amber-500/40' : 'border-[#174a35]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                              <span className="font-bold text-indigo-300">Q#{idx + 1}</span>
                              <span className="flex items-center gap-1.5">
                                {missingKeys.length > 0 && (
                                  <span className="text-rose-300">{bn(`ফাঁকা: ${missingKeys.join(',')}`, `Missing: ${missingKeys.join(',')}`)}</span>
                                )}
                                {draft.needsVerify ? (
                                  <span className="text-amber-300">{bn('উত্তর অনির্ধারিত', 'Verify Ans')}</span>
                                ) : (
                                  <span className="text-emerald-300 inline-flex items-center gap-1">
                                    <CheckCircle2 className="w-3 h-3" /> Ans: {draft.correctAnswer}
                                  </span>
                                )}
                              </span>
                            </div>

                            <div className="text-xs text-white font-medium leading-relaxed">{draft.question}</div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                              {(['A', 'B', 'C', 'D'] as OptionKey[]).map((k) => {
                                const isAns = draft.correctAnswer === k;
                                const isBlank = draft.options[k] === '-';
                                return (
                                  <div
                                    key={k}
                                    className={`px-2 py-1 rounded-lg border ${
                                      isBlank
                                        ? 'border-rose-500/35 text-rose-300 bg-rose-950/20'
                                        : isAns
                                          ? 'border-emerald-500/40 text-emerald-200 bg-emerald-950/20'
                                          : 'border-[#174a35] text-slate-300 bg-[#04150e]'
                                    }`}
                                  >
                                    <span className="font-mono font-bold mr-1">{k})</span>
                                    <span>{draft.options[k]}</span>
                                  </div>
                                );
                              })}
                            </div>

                            {draft.explanation && (
                              <div className="text-[11px] text-emerald-200/85 pt-1 border-t border-[#174a35]/80 leading-relaxed">
                                <span className="font-semibold text-emerald-300 mr-1">{bn('ব্যাখ্যা:', 'Exp:')}</span>
                                {draft.explanation}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
