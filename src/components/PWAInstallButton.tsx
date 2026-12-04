import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useApkDownload } from '../hooks/useApkDownload';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { bn, registerBackHandler } = useApp();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { hasApk, isServerApk, downloadUrl, sizeLabel } = useApkDownload();
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    if (!showModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    const unregisterBack = registerBackHandler('pwa-install-modal', () => {
      setShowModal(false);
      return true;
    });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      unregisterBack();
    };
  }, [showModal, registerBackHandler]);
  const [showTwaSetup, setShowTwaSetup] = useState(false);
  const [packageName, setPackageName] = useState('studio.ai.job_exam_pro_1.twa');
  const [sha256Input, setSha256Input] = useState(
    'A7:55:EB:1B:A9:9B:ED:77:74:1F:D0:A6:E2:9D:E2:08:3C:5C:B6:54:99:D5:4F:61:BF:20:DD:51:25:21:1C:E3'
  );
  const [copiedKey, setCopiedKey] = useState<'url' | 'json' | 'env' | null>(null);

  const currentOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://jobexampro.app';

  const normalizedFingerprints = useMemo(() => {
    return sha256Input
      .split(/[\s,]+/)
      .map((fp) => fp.trim().toUpperCase())
      .filter((fp) => /^[0-9A-F]{2}(:[0-9A-F]{2}){31}$/.test(fp));
  }, [sha256Input]);

  const assetLinksJson = useMemo(() => {
    return JSON.stringify(
      [
        {
          relation: ['delegate_permission/common.handle_all_urls'],
          target: {
            namespace: 'android_app',
            package_name: packageName.trim() || 'studio.ai.job_exam_pro_1.twa',
            sha256_cert_fingerprints: normalizedFingerprints,
          },
        },
      ],
      null,
      2
    );
  }, [packageName, normalizedFingerprints]);

  const handleCopy = async (text: string, key: 'url' | 'json' | 'env') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleDownloadAssetLinks = () => {
    const blob = new Blob([assetLinksJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'assetlinks.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isInstalled && !hasApk) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowModal(true)}
        aria-label="APK"
        className="h-9 px-2.5 sm:px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] sm:text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm transition-colors"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="tabular-nums">
          APK{hasApk && sizeLabel ? ` (${sizeLabel})` : ''}
        </span>
      </button>

      {showModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={bn('অ্যাপ ইনস্টল ও APK মেনু', 'App Install & APK Menu')}
            className="fixed inset-0 z-[9999] bg-[#04150e]/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowModal(false);
            }}
          >
            <div className="w-full max-w-md bg-[#0b3624] border border-emerald-400/50 rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4 my-auto max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-white">
                      {bn('JOB EXAM PRO — মোবাইল অ্যাপ', 'JOB EXAM PRO — Mobile App')}
                    </h2>
                    <p className="text-[11px] text-emerald-300/85">
                      {bn(
                        'কোনো লিংক বার ছাড়াই ফুল-স্ক্রিন অ্যাপ',
                        'Full-screen app without browser URL bar'
                      )}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  aria-label="Close"
                  className="w-8 h-8 rounded-lg bg-[#062317] border border-[#1e5c42]/60 text-slate-300 hover:text-white flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {hasApk && (
                <a
                  href={downloadUrl}
                  {...(isServerApk
                    ? { download: 'JOB-EXAM-PRO.apk' }
                    : { target: '_blank', rel: 'noopener noreferrer' })}
                  className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg transition-colors"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>
                    {bn('সরাসরি APK ডাউনলোড করুন', 'Download Direct APK')}
                    {sizeLabel ? ` (${sizeLabel})` : ''}
                  </span>
                </a>
              )}

              {!isInstalled && (
                <div className="rounded-xl bg-[#062317] border border-emerald-500/35 p-4 space-y-3">
                  <div className="rounded-xl bg-gradient-to-r from-emerald-500/20 via-teal-500/15 to-amber-500/20 border border-emerald-400/50 px-3.5 py-3 text-center">
                    <p className="text-lg sm:text-xl font-extrabold text-amber-200 leading-snug">
                      {bn(
                        'এই অ্যাপটি মাত্র কয়েক কেবি আর সম্পূর্ণ অফলাইনেই কাজ করে',
                        'This app is only a few KB and works 100% offline'
                      )}
                    </p>
                  </div>

                  <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>
                      {bn(
                        'ব্রাউজার থেকে ইনস্টল করুন (লিংক বার ছাড়াই ফুল-স্ক্রিন PWA)',
                        'Install via Browser (Full-Screen PWA Without URL Bar)'
                      )}
                    </span>
                  </div>

                  {isInstallable ? (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await install();
                        if (ok) setShowModal(false);
                      }}
                      className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-md transition-colors"
                    >
                      <Smartphone className="w-4 h-4" />
                      <span>{bn('এক ক্লিকে ইন্সটল করুন', 'Install App in 1 Click')}</span>
                    </button>
                  ) : (
                    <ol className="list-decimal pl-4 space-y-1.5 text-xs text-slate-300 leading-relaxed">
                      <li>
                        {bn(
                          'Android Chrome ব্রাউজারে উপরে ডানের ⋮ মেনুতে ট্যাপ করুন।',
                          'Open this site in Android Chrome and tap the ⋮ menu.'
                        )}
                      </li>
                      <li>
                        {bn(
                          '"Install app" (অথবা "Add to Home screen" → "Install") সিলেক্ট করুন।',
                          'Tap "Install app" (or "Add to Home screen" → "Install").'
                        )}
                      </li>
                    </ol>
                  )}
                </div>
              )}

            <div className="rounded-xl bg-[#062317] border border-[#1e5c42]/70 p-4 space-y-2.5">
              <button
                type="button"
                onClick={() => setShowTwaSetup((v) => !v)}
                className="w-full flex items-center justify-between text-left text-xs font-bold text-amber-300"
              >
                <span>
                  {bn(
                    'অ্যাডমিন / ডেভেলপার TWA (assetlinks.json) তথ্য',
                    'Admin / Developer TWA (assetlinks.json) Info'
                  )}
                </span>
                <span className="text-[11px] text-slate-300 underline">
                  {showTwaSetup ? bn('লুকান', 'Hide') : bn('দেখুন', 'Configure')}
                </span>
              </button>

              {showTwaSetup && (
                <div className="space-y-3 pt-1 text-xs text-slate-300">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={currentOrigin}
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#0b3624] border border-[#1e5c42] text-[11px] text-emerald-200 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => handleCopy(currentOrigin, 'url')}
                      className="px-2.5 py-1.5 rounded-lg bg-[#10452f] hover:bg-[#15573c] text-emerald-100 text-[11px] font-semibold flex items-center gap-1 shrink-0"
                    >
                      {copiedKey === 'url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'url' ? bn('কপি হয়েছে', 'Copied') : bn('URL কপি', 'Copy URL')}</span>
                    </button>
                    <a
                      href={`https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(currentOrigin)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold flex items-center gap-1 shrink-0"
                    >
                      <span>PWABuilder</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>

                  <div className="space-y-2">
                    <input
                      type="text"
                      value={packageName}
                      onChange={(e) => setPackageName(e.target.value)}
                      placeholder="studio.ai.job_exam_pro_1.twa"
                      className="w-full px-3 py-2 rounded-lg bg-[#0b3624] border border-[#1e5c42] text-xs text-white font-mono placeholder:text-slate-500"
                    />
                    <input
                      type="text"
                      value={sha256Input}
                      onChange={(e) => setSha256Input(e.target.value)}
                      placeholder="SHA-256 (e.g. AA:BB:CC:... 32 pairs)"
                      className="w-full px-3 py-2 rounded-lg bg-[#0b3624] border border-[#1e5c42] text-xs text-white font-mono placeholder:text-slate-500"
                    />
                  </div>

                  {normalizedFingerprints.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(normalizedFingerprints.join(','), 'env')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1"
                      >
                        {copiedKey === 'env' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{bn('Secret মান কপি করুন', 'Copy Secret Value')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopy(assetLinksJson, 'json')}
                        className="px-3 py-1.5 rounded-lg bg-[#10452f] hover:bg-[#15573c] text-emerald-100 text-[11px] font-semibold flex items-center gap-1"
                      >
                        {copiedKey === 'json' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{bn('JSON কপি', 'Copy JSON')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadAssetLinks}
                        className="px-3 py-1.5 rounded-lg bg-[#10452f] hover:bg-[#15573c] text-emerald-100 text-[11px] font-semibold flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>assetlinks.json</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {isIOS && (
              <div className="rounded-xl bg-[#062317] border border-[#174a35] p-3 text-xs text-slate-300 space-y-1">
                <div className="font-bold text-amber-300">
                  {bn('iPhone / iPad ব্যবহারকারীদের জন্য:', 'For iPhone / iPad Users:')}
                </div>
                <p>
                  {bn(
                    'iOS-এ .APK চলে না — Safari-তে Share বাটন চেপে "Add to Home Screen" ব্যবহার করুন।',
                    'iOS does not support .APK — tap Share in Safari and select "Add to Home Screen".'
                  )}
                </p>
              </div>
            )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
