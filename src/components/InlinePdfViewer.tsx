import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Layers,
  Loader2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions && typeof pdfWorkerUrl === 'string') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

interface InlinePdfViewerProps {
  pdfUrl: string;
  title: string;
  knownPageCount?: number;
  isScanned?: boolean;
  bn: (bnText: string, enText: string) => string;
}

async function openRemotePdf(buf: ArrayBuffer): Promise<PDFDocumentProxy> {
  const baseCfg = {
    data: new Uint8Array(buf.slice(0)),
    cMapUrl: '/pdfjs/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: '/pdfjs/standard_fonts/',
    wasmUrl: '/pdfjs/wasm/',
    useSystemFonts: true,
  };
  try {
    return await pdfjsLib.getDocument(baseCfg).promise;
  } catch (err) {
    try {
      const workerMod = await import('pdfjs-dist/build/pdf.worker.min.mjs');
      (globalThis as Record<string, unknown>).pdfjsWorker = workerMod;
      return await pdfjsLib.getDocument({
        ...baseCfg,
        data: new Uint8Array(buf.slice(0)),
      }).promise;
    } catch {
      throw err;
    }
  }
}

interface PdfPageCanvasProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  containerWidth: number;
  zoom: number;
  label: string;
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  pdfDoc,
  pageNumber,
  containerWidth,
  zoom,
  label,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [rendering, setRendering] = useState(true);
  const [pageError, setPageError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let renderTask: RenderTask | null = null;
    setRendering(true);
    setPageError(false);

    (async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const canvas = canvasRef.current;
        if (!canvas) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const targetCssWidth = Math.max(240, (containerWidth - 16) * zoom);
        const cssScale = targetCssWidth / baseViewport.width;
        const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
        const viewport = page.getViewport({ scale: cssScale * dpr });

        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        canvas.style.width = `${Math.ceil(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.ceil(viewport.height / dpr)}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        renderTask = page.render({
          canvas,
          canvasContext: ctx,
          viewport,
        });
        await renderTask.promise;
        if (!cancelled) setRendering(false);
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        if (name === 'RenderingCancelledException' || cancelled) return;
        setPageError(true);
        setRendering(false);
      }
    })();

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore cancel errors
        }
      }
    };
  }, [pdfDoc, pageNumber, containerWidth, zoom]);

  return (
    <div className="relative flex flex-col items-center">
      <div className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-300 px-1 pb-1.5 tabular-nums">
        <span>{label}</span>
      </div>
      <div className="relative bg-white rounded-xl border border-slate-300/30 shadow-md overflow-hidden min-h-[160px] flex items-center justify-center max-w-full">
        {rendering && (
          <div className="absolute inset-0 bg-slate-100/80 flex items-center justify-center z-10">
            <Loader2 className="w-5 h-5 text-emerald-700 animate-spin" />
          </div>
        )}
        {pageError ? (
          <div className="p-6 text-xs text-slate-600 text-center">
            {label} — লোড করা যায়নি
          </div>
        ) : (
          <canvas ref={canvasRef} className="block" />
        )}
      </div>
    </div>
  );
};

export const InlinePdfViewer: React.FC<InlinePdfViewerProps> = ({
  pdfUrl,
  title,
  knownPageCount,
  isScanned,
  bn,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(knownPageCount || 0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'all' | 'single'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [maxAllPages, setMaxAllPages] = useState(8);
  const [containerWidth, setContainerWidth] = useState(680);

  const proxyUrl = `/api/job-circulars/pdf?url=${encodeURIComponent(pdfUrl)}`;

  const measureWidth = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const w = Math.floor(el.getBoundingClientRect().width);
    if (w > 120) {
      setContainerWidth(w);
    }
  }, []);

  useEffect(() => {
    measureWidth();
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measureWidth);
      return () => window.removeEventListener('resize', measureWidth);
    }
    const ro = new ResizeObserver(() => measureWidth());
    ro.observe(el);
    return () => ro.disconnect();
  }, [measureWidth]);

  useEffect(() => {
    let active = true;
    let loadedDoc: PDFDocumentProxy | null = null;
    const controller = new AbortController();

    setLoading(true);
    setErrorMsg(null);
    setPdfDoc(null);
    setCurrentPage(1);
    setMaxAllPages(8);

    (async () => {
      try {
        const res = await fetch(proxyUrl, { signal: controller.signal });
        if (!res.ok) {
          const payload = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(
            payload?.error ||
              bn('মূল PDF ফাইল সরাসরি লোড করা যায়নি।', 'Could not load original PDF inline.')
          );
        }
        const buf = await res.arrayBuffer();
        if (!active) return;
        const doc = await openRemotePdf(buf);
        if (!active) {
          await doc.cleanup?.().catch(() => undefined);
          return;
        }
        loadedDoc = doc;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
      } catch (err) {
        if (!active || (err instanceof Error && err.name === 'AbortError')) return;
        setErrorMsg(
          err instanceof Error && err.message
            ? err.message
            : bn('মূল PDF ফাইলটি সরাসরি দেখানো যায়নি।', 'Unable to preview the original PDF inline.')
        );
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      controller.abort();
      if (loadedDoc) {
        loadedDoc.cleanup?.().catch(() => undefined);
      }
    };
  }, [proxyUrl, bn]);

  const pagesToRender = pdfDoc
    ? viewMode === 'single'
      ? [Math.min(Math.max(1, currentPage), numPages)]
      : Array.from({ length: Math.min(numPages, maxAllPages) }, (_, i) => i + 1)
    : [];

  return (
    <div className="space-y-3">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="space-y-0.5 min-w-0">
          <h2 className="text-sm sm:text-base font-extrabold text-indigo-200 flex items-center gap-2">
            <FileText className="w-4 h-4 shrink-0" />
            <span>{bn('আসল নিয়োগ বিজ্ঞপ্তি (PDF)', 'Original Circular PDF')}</span>
          </h2>
          {numPages > 0 && (
            <div className="text-xs text-slate-300 tabular-nums flex flex-wrap items-center gap-x-2">
              <span>{bn(`মোট ${numPages} পৃষ্ঠা`, `${numPages} pages`)}</span>
              {isScanned && (
                <>
                  <span className="text-slate-500" aria-hidden="true">·</span>
                  <span>
                    {bn(
                      'স্ক্যান করা মূল কপি — নিচে জুম করে প্রতিটি পদের তথ্য পড়ুন',
                      'Scanned official notice — zoom in to inspect every post'
                    )}
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={proxyUrl}
            download="circular.pdf"
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#062317] hover:bg-[#10452f] border border-[#1e5c42] text-emerald-200 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>{bn('PDF ডাউনলোড', 'Download PDF')}</span>
          </a>

          <a
            href={pdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <span>{bn('আসল PDF খুলুন', 'Open Original PDF')}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Viewer Toolbar */}
      {pdfDoc && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]">
          <div className="flex items-center gap-1.5">
            {numPages > 1 && (
              <button
                type="button"
                onClick={() => setViewMode((m) => (m === 'all' ? 'single' : 'all'))}
                className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#0b3624] hover:bg-[#114c34] border border-[#1e5c42] text-xs font-bold text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Layers className="w-3.5 h-3.5 text-emerald-300" />
                <span>
                  {viewMode === 'all'
                    ? bn('একক পৃষ্ঠায় দেখুন', 'Single Page')
                    : bn('সব পৃষ্ঠা দেখুন', 'All Pages')}
                </span>
              </button>
            )}

            {viewMode === 'single' && numPages > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  aria-label={bn('পূর্ববর্তী পৃষ্ঠা', 'Previous page')}
                  className="min-h-[40px] min-w-[40px] rounded-lg bg-[#0b3624] hover:bg-[#114c34] border border-[#1e5c42] text-white inline-flex items-center justify-center disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2 text-xs font-bold text-slate-200 tabular-nums whitespace-nowrap">
                  {currentPage} / {numPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= numPages}
                  onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
                  aria-label={bn('পরবর্তী পৃষ্ঠা', 'Next page')}
                  className="min-h-[40px] min-w-[40px] rounded-lg bg-[#0b3624] hover:bg-[#114c34] border border-[#1e5c42] text-white inline-flex items-center justify-center disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={zoom <= 0.75}
              onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
              aria-label={bn('জুম কমান', 'Zoom out')}
              className="min-h-[40px] min-w-[40px] rounded-lg bg-[#0b3624] hover:bg-[#114c34] border border-[#1e5c42] text-white inline-flex items-center justify-center disabled:opacity-40"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="min-h-[40px] px-2.5 rounded-lg bg-[#0b3624] hover:bg-[#114c34] border border-[#1e5c42] text-xs font-bold text-emerald-200 tabular-nums whitespace-nowrap"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              disabled={zoom >= 2}
              onClick={() => setZoom((z) => Math.min(2, Number((z + 0.25).toFixed(2))))}
              aria-label={bn('জুম বাড়ান', 'Zoom in')}
              className="min-h-[40px] min-w-[40px] rounded-lg bg-[#0b3624] hover:bg-[#114c34] border border-[#1e5c42] text-white inline-flex items-center justify-center disabled:opacity-40"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Rendered PDF Pages Surface */}
      <div
        ref={containerRef}
        className="w-full rounded-2xl bg-[#041a11] border border-[#1e5c42] p-2 sm:p-3 overflow-x-auto"
      >
        {loading && (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-emerald-200">
            <Loader2 className="w-7 h-7 animate-spin" />
            <div className="text-xs sm:text-sm font-semibold text-center">
              {bn('আসল পিডিএফ বিজ্ঞপ্তি লোড হচ্ছে...', 'Loading original PDF circular...')}
            </div>
          </div>
        )}

        {!loading && errorMsg && (
          <div className="py-8 px-4 text-center space-y-3">
            <FileText className="w-9 h-9 text-amber-300 mx-auto" />
            <p className="text-xs sm:text-sm text-amber-100 max-w-md mx-auto leading-relaxed">
              {errorMsg}
            </p>
            <a
              href={pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 whitespace-nowrap"
            >
              <span>{bn('নতুন ট্যাবে আসল PDF দেখুন', 'Open Original PDF in New Tab')}</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        )}

        {!loading && !errorMsg && pdfDoc && (
          <div className="space-y-4">
            {pagesToRender.map((pageNo) => (
              <PdfPageCanvas
                key={`${pdfUrl}-${pageNo}`}
                pdfDoc={pdfDoc}
                pageNumber={pageNo}
                containerWidth={containerWidth}
                zoom={zoom}
                label={`${title} — ${bn(`পৃষ্ঠা ${pageNo} / ${numPages}`, `Page ${pageNo} of ${numPages}`)}`}
              />
            ))}

            {viewMode === 'all' && numPages > maxAllPages && (
              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => setMaxAllPages((n) => Math.min(numPages, n + 6))}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-extrabold whitespace-nowrap transition-colors"
                >
                  {bn(
                    `বাকি ${numPages - maxAllPages} টি পৃষ্ঠা দেখুন`,
                    `Load Remaining ${numPages - maxAllPages} Pages`
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
