import React from 'react';
import { Download } from 'lucide-react';
import { useApkDownload } from '../hooks/useApkDownload';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const { hasApk, isServerApk, downloadUrl, sizeLabel } = useApkDownload();

  if (hasApk) {
    return (
      <a
        href={downloadUrl}
        {...(isServerApk
          ? { download: 'JOB-EXAM-PRO.apk' }
          : { target: '_blank', rel: 'noopener noreferrer' })}
        aria-label="APK"
        className="h-9 px-2.5 sm:px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] sm:text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm transition-colors"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="tabular-nums">
          APK{sizeLabel ? ` (${sizeLabel})` : ''}
        </span>
      </a>
    );
  }

  if (!isInstalled && isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        aria-label="APK"
        className="h-9 px-2.5 sm:px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] sm:text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm transition-colors"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>APK</span>
      </button>
    );
  }

  return null;
};
