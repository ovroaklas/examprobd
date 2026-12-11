import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';

export interface ServerApkInfo {
  available: boolean;
  sizeBytes: number;
  filename: string;
  version?: string;
  revision?: string;
  downloadUrl: string;
}

export const APK_UPDATED_EVENT = 'jobexampro:apk-updated';

export function notifyApkUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(APK_UPDATED_EVENT));
  }
}

export function isInAppApkPath(raw: string): boolean {
  const trimmed = raw.trim();
  return /^\/api\/download-apk(?:\?rev=[a-zA-Z0-9_-]+)?$/i.test(trimmed);
}

export function normalizeApkUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (isInAppApkPath(trimmed)) return trimmed;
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

function extractRevisionParam(url: string): string {
  const m = url.match(/[?&]rev=([a-zA-Z0-9_-]+)/);
  return m?.[1] || '';
}

export function useApkDownload() {
  const { siteSettings } = useApp();
  const [serverApk, setServerApk] = useState<ServerApkInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const configuredUrl = useMemo(
    () => normalizeApkUrl(siteSettings.apkDownloadUrl || ''),
    [siteSettings.apkDownloadUrl]
  );

  const configuredRevision = useMemo(
    () => (isInAppApkPath(configuredUrl) ? extractRevisionParam(configuredUrl) : ''),
    [configuredUrl]
  );

  const refresh = useCallback(async () => {
    try {
      const infoUrl = configuredRevision
        ? `/api/apk-info?rev=${encodeURIComponent(configuredRevision)}`
        : '/api/apk-info';
      const res = await fetch(infoUrl);
      if (res.ok) {
        const data = (await res.json()) as ServerApkInfo;
        setServerApk(data);
      }
    } catch {
      // Ignore network errors when offline
    } finally {
      setLoading(false);
    }
  }, [configuredRevision]);

  useEffect(() => {
    void refresh();
    const onUpdated = () => {
      void refresh();
    };
    window.addEventListener(APK_UPDATED_EVENT, onUpdated);
    return () => {
      window.removeEventListener(APK_UPDATED_EVENT, onUpdated);
    };
  }, [refresh]);

  const isConfiguredInApp = isInAppApkPath(configuredUrl);
  const isServerAvailable = Boolean(serverApk?.available);
  const hasApk = Boolean(configuredUrl) || isServerAvailable;
  const usingServerApk = isConfiguredInApp || (!configuredUrl && isServerAvailable);
  const downloadUrl = configuredUrl || (isServerAvailable ? serverApk?.downloadUrl || '/api/download-apk' : '');
  const sizeLabel = configuredUrl
    ? (siteSettings.apkSizeLabel || '').trim() ||
      (isConfiguredInApp && serverApk?.sizeBytes ? formatApkSizeMb(serverApk.sizeBytes) : '')
    : isServerAvailable
      ? formatApkSizeMb(serverApk!.sizeBytes)
      : '';
  const versionLabel = (siteSettings.apkVersion || serverApk?.version || '').trim();

  return {
    loading,
    hasApk,
    isServerApk: usingServerApk,
    serverApk,
    downloadUrl,
    sizeLabel,
    versionLabel,
    refresh,
  };
}
