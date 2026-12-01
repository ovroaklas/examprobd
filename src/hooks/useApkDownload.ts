import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';

export interface ServerApkInfo {
  available: boolean;
  sizeBytes: number;
  filename: string;
  downloadUrl: string;
}

export const APK_UPDATED_EVENT = 'jobexampro:apk-updated';

export function notifyApkUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(APK_UPDATED_EVENT));
  }
}

export function normalizeApkUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const driveFileMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveFileMatch) {
    return `https://drive.google.com/uc?export=download&id=${driveFileMatch[1]}`;
  }
  const driveOpenMatch = trimmed.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/);
  if (driveOpenMatch) {
    return `https://drive.google.com/uc?export=download&id=${driveOpenMatch[1]}`;
  }
  return trimmed;
}

export function formatApkSizeMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function useApkDownload() {
  const { siteSettings } = useApp();
  const [serverApk, setServerApk] = useState<ServerApkInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/apk-info');
      if (res.ok) {
        const data = (await res.json()) as ServerApkInfo;
        setServerApk(data);
      }
    } catch {
      // Ignore network errors when offline
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const onUpdated = () => {
      refresh();
    };
    window.addEventListener(APK_UPDATED_EVENT, onUpdated);
    return () => {
      window.removeEventListener(APK_UPDATED_EVENT, onUpdated);
    };
  }, [refresh]);

  const externalApkUrl = useMemo(
    () => normalizeApkUrl(siteSettings.apkDownloadUrl || ''),
    [siteSettings.apkDownloadUrl]
  );

  const isServerApk = Boolean(serverApk?.available);
  const hasApk = isServerApk || Boolean(externalApkUrl);
  const downloadUrl = isServerApk ? '/api/download-apk' : externalApkUrl;
  const sizeLabel = isServerApk
    ? formatApkSizeMb(serverApk!.sizeBytes)
    : (siteSettings.apkSizeLabel || '').trim();
  const versionLabel = (siteSettings.apkVersion || '').trim();

  return {
    loading,
    hasApk,
    isServerApk,
    serverApk,
    downloadUrl,
    sizeLabel,
    versionLabel,
    refresh,
  };
}
