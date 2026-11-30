import React, { useState } from 'react';
import { Check, Copy, Download, ExternalLink, Smartphone, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { bn } = useApp();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showModal, setShowModal] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled) {
    return null;
  }

  const liveUrl =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://ais-pre-pipnoundce7wrn4iziqurs-470970332038.asia-southeast1.run.app';

  const handlePrimaryClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowModal(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(liveUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handlePrimaryClick}
        className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm transition-colors"
        title={bn('অ্যান্ড্রয়েড অ্যাপ ও APK ডাউনলোড', 'Install Android App / APK')}
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden md:inline">
          {isInstallable
            ? bn('অ্যাপ ইনস্টল করুন', 'Install App')
            : bn('অ্যান্ড্রয়েড অ্যাপ', 'Android App')}
        </span>
      </button>

      {showModal && (
        <div
          className="fixed inset-0 z-50 bg-[#04150e]/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowModal(false);
          }}
        >
          <div className="w-full max-w-md bg-[#0b3624] border border-[#1e5c42]/80 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-white">
                    {bn('অ্যান্ড্রয়েড অ্যাপ ও APK ইনস্টল', 'Install Android App & APK')}
                  </h2>
                  <p className="text-[11px] text-emerald-300/80">
                    {bn('অফলাইন প্রশ্নব্যাংকসহ ফুল-স্ক্রিন অ্যাপ মোড', 'Full-screen standalone app with offline support')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close"
                className="w-8 h-8 rounded-lg bg-[#062317] border border-[#1e5c42]/60 text-slate-300 hover:text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInstallable && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await install();
                  if (ok) setShowModal(false);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>{bn('এখনই ফোনে ইনস্টল করুন (১ ক্লিক)', 'Install Directly on Phone')}</span>
              </button>
            )}

            <div className="rounded-xl bg-[#062317] border border-[#174a35] p-3.5 space-y-2 text-xs text-slate-300">
              <div className="font-bold text-emerald-300">
                {isIOS
                  ? bn('১. iPhone / iPad-এ ইনস্টল নিয়ম:', '1. Install on iPhone / iPad:')
                  : bn('১. Android ফোনে সরাসরি অ্যাপ ইনস্টল:', '1. Direct Android Phone Install:')}
              </div>
              {isIOS ? (
                <ol className="list-decimal pl-4 space-y-1 text-slate-300">
                  <li>{bn('Safari ব্রাউজারের নিচে Share আইকনে ট্যাপ করুন।', 'Tap the Share button in Safari toolbar.')}</li>
                  <li>{bn('নিচে স্ক্রল করে "Add to Home Screen"-এ ট্যাপ করুন।', 'Scroll down and tap "Add to Home Screen".')}</li>
                </ol>
              ) : (
                <ol className="list-decimal pl-4 space-y-1 text-slate-300">
                  <li>
                    {bn(
                      'অ্যান্ড্রয়েড Chrome ব্রাউজারে এই ওয়েবসাইটটি খুলুন।',
                      'Open this website in Google Chrome on Android.'
                    )}
                  </li>
                  <li>
                    {bn(
                      'উপরের ডানে ⋮ মেনু থেকে "Install app" বা "Add to Home screen" চাপুন — ফোনে আসল অ্যাপের মতো ইনস্টল হবে।',
                      'Tap the ⋮ menu and select "Install app" or "Add to Home screen" to install as a standalone app.'
                    )}
                  </li>
                </ol>
              )}
            </div>

            <div className="rounded-xl bg-[#062317] border border-[#174a35] p-3.5 space-y-2.5 text-xs text-slate-300">
              <div className="font-bold text-amber-300">
                {bn('২. ডাউনলোডযোগ্য .APK ফাইল তৈরি করতে:', '2. Generate Downloadable .APK Package:')}
              </div>
              <p className="text-slate-400 leading-relaxed">
                {bn(
                  'নিচের সাইট লিংকটি কপি করে PWABuilder-এ পেস্ট করলে সরাসরি সাইনড Android .APK ফাইল ডাউনলোড করতে পারবেন:',
                  'Copy the app URL below and paste it into PWABuilder to package and download a signed Android .APK:'
                )}
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={liveUrl}
                  aria-label="App URL"
                  className="flex-1 min-w-0 px-2.5 py-2 rounded-lg bg-[#0b3624] border border-[#1e5c42]/70 text-[11px] font-mono text-emerald-200 truncate"
                />
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="px-3 py-2 rounded-lg bg-[#10452f] hover:bg-[#15573c] border border-[#1e5c42]/70 text-white text-xs font-semibold flex items-center gap-1 shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? bn('কপি হয়েছে', 'Copied') : bn('কপি', 'Copy')}</span>
                </button>
              </div>
              <a
                href={`https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(liveUrl)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <span>{bn('PWABuilder দিয়ে .APK তৈরি করুন', 'Package .APK with PWABuilder')}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
