import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Globe,
  HardDrive,
  Loader2,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  formatApkSizeMb,
  normalizeApkUrl,
  notifyApkUpdated,
  type ServerApkInfo,
} from '../hooks/useApkDownload';

export const AdminApkManager: React.FC = () => {
  const { bn, user, siteSettings, updateSiteSettings, showToast } = useApp();

  const [serverApk, setServerApk] = useState<ServerApkInfo | null>(null);
  const [loadingServerApk, setLoadingServerApk] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [deleting, setDeleting] = useState(false);

  const [apkUrl, setApkUrl] = useState(siteSettings.apkDownloadUrl || '');
  const [apkVersion, setApkVersion] = useState(siteSettings.apkVersion || 'v1.0');
  const [apkSizeLabel, setApkSizeLabel] = useState(siteSettings.apkSizeLabel || '');
  const [savingUrl, setSavingUrl] = useState(false);

  useEffect(() => {
    setApkUrl(siteSettings.apkDownloadUrl || '');
    setApkVersion(siteSettings.apkVersion || 'v1.0');
    setApkSizeLabel(siteSettings.apkSizeLabel || '');
  }, [siteSettings.apkDownloadUrl, siteSettings.apkVersion, siteSettings.apkSizeLabel]);

  const refreshServerApk = async () => {
    setLoadingServerApk(true);
    try {
      const res = await fetch('/api/apk-info');
      if (res.ok) {
        const data = (await res.json()) as ServerApkInfo;
        setServerApk(data);
      }
    } catch {
      // ignore
    } finally {
      setLoadingServerApk(false);
    }
  };

  useEffect(() => {
    refreshServerApk();
  }, []);

  const handleUploadApkFile = async (file: File) => {
    if (!user) return;
    if (!file.name.toLowerCase().endsWith('.apk')) {
      showToast(bn('দয়া করে শুধুমাত্র .apk ফাইল নির্বাচন করুন।', 'Please select a valid .apk file.'), 'error');
      return;
    }
    if (file.size > 150 * 1024 * 1024) {
      showToast(bn('ফাইলটি ১৫০ MB-এর বেশি হতে পারবে না।', 'APK file must be 150 MB or smaller.'), 'error');
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    try {
      const idToken = await user.getIdToken();
      const result = await new Promise<ServerApkInfo>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/admin/upload-apk');
        xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);
        xhr.setRequestHeader('Content-Type', 'application/octet-stream');

        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && ev.total > 0) {
            setUploadProgress(Math.round((ev.loaded / ev.total) * 100));
          }
        };
        xhr.onload = () => {
          try {
            const parsed = JSON.parse(xhr.responseText || '{}');
            if (xhr.status >= 200 && xhr.status < 300) {
              resolve(parsed as ServerApkInfo);
            } else {
              reject(new Error(parsed.error || `Upload failed (${xhr.status})`));
            }
          } catch {
            reject(new Error(`Upload failed (${xhr.status})`));
          }
        };
        xhr.onerror = () => reject(new Error(bn('নেটওয়ার্ক ত্রুটি হয়েছে।', 'Network error during upload.')));
        xhr.send(file);
      });

      setServerApk(result);
      notifyApkUpdated();
      showToast(
        bn(
          `APK আপলোড সম্পন্ন হয়েছে (${formatApkSizeMb(result.sizeBytes)})! এখন হোমপেজ থেকে সরাসরি ডাউনলোড করা যাবে।`,
          `APK uploaded (${formatApkSizeMb(result.sizeBytes)})! Ready for direct download on homepage.`
        ),
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'APK upload failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteServerApk = async () => {
    if (!user) return;
    setDeleting(true);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/admin/apk', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Delete failed');
      }
      setServerApk({ available: false, sizeBytes: 0, filename: 'JOB-EXAM-PRO.apk', downloadUrl: '/api/download-apk' });
      notifyApkUpdated();
      showToast(bn('সার্ভার থেকে APK ফাইল সরানো হয়েছে।', 'Server APK removed.'), 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveExternalUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeApkUrl(apkUrl);
    if (normalized && !/^https?:\/\/.+/i.test(normalized)) {
      showToast(bn('সঠিক http:// বা https:// লিংক দিন।', 'Enter a valid http:// or https:// URL.'), 'error');
      return;
    }
    setSavingUrl(true);
    try {
      await updateSiteSettings({
        apkDownloadUrl: normalized,
        apkVersion: apkVersion.trim(),
        apkSizeLabel: apkSizeLabel.trim(),
      });
      setApkUrl(normalized);
    } finally {
      setSavingUrl(false);
    }
  };

  const handleClearExternalUrl = async () => {
    setSavingUrl(true);
    try {
      const ok = await updateSiteSettings({
        apkDownloadUrl: '',
        apkVersion: '',
        apkSizeLabel: '',
      });
      if (ok) {
        setApkUrl('');
        setApkVersion('v1.0');
        setApkSizeLabel('');
      }
    } finally {
      setSavingUrl(false);
    }
  };

  const hasActiveDownload = Boolean(serverApk?.available || siteSettings.apkDownloadUrl);

  return (
    <div className="space-y-5">
      {/* Live User Download Status Banner */}
      <div
        className={`rounded-2xl p-4 border flex flex-wrap items-center justify-between gap-3 ${
          hasActiveDownload
            ? 'bg-emerald-950/50 border-emerald-500/40'
            : 'bg-[#0b3624] border-[#1e5c42]/70'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              hasActiveDownload ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
            }`}
          >
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-extrabold text-white">
              {hasActiveDownload
                ? bn('ব্যবহারকারীদের জন্য APK ডাউনলোড চালু আছে', 'APK Download Is Live for Users')
                : bn('এখনো কোনো APK ফাইল বা লিংক যুক্ত করা হয়নি', 'No APK File or Link Configured Yet')}
            </div>
            <div className="text-xs text-slate-300 mt-0.5">
              {hasActiveDownload
                ? bn(
                    'হেডারের "APK ডাউনলোড" বাটনে ক্লিক করে যেকোনো ব্যবহারকারী সরাসরি আপনার APK ডাউনলোড করতে পারবে।',
                    'Visitors can tap "Download APK" in the top bar to download your Android app.'
                  )
                : bn(
                    'নিচে আপনার বানানো .apk ফাইল আপলোড করুন অথবা Google Drive / GitHub Releases ডাউনলোড লিংক সেভ করুন।',
                    'Upload your .apk file below or save a persistent Google Drive / GitHub Releases link.'
                  )}
            </div>
          </div>
        </div>
        {hasActiveDownload && (
          <span className="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {bn('সক্রিয়', 'Active')}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Option 1: Direct .apk file upload to server */}
        <section className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
              <HardDrive className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-white">
                {bn('পদ্ধতি ১: সরাসরি .APK ফাইল আপলোড করুন', 'Method 1: Direct .APK File Upload')}
              </h2>
              <p className="text-[11px] text-slate-400">
                {bn('সর্বোচ্চ ১৫০ MB · সার্ভার থেকে সরাসরি ডাউনলোড হবে', 'Max 150 MB · Served directly as JOB-EXAM-PRO.apk')}
              </p>
            </div>
          </div>

          {loadingServerApk ? (
            <div className="py-6 flex items-center justify-center text-xs text-slate-400 gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{bn('যাচাই হচ্ছে...', 'Checking server APK...')}</span>
            </div>
          ) : serverApk?.available ? (
            <div className="rounded-xl bg-[#062317] border border-emerald-500/40 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    <span>{serverApk.filename || 'JOB-EXAM-PRO.apk'}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 font-mono">
                    {bn('ফাইল সাইজ:', 'File size:')} {formatApkSizeMb(serverApk.sizeBytes)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href="/api/download-apk"
                    download="JOB-EXAM-PRO.apk"
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{bn('টেস্ট', 'Test')}</span>
                  </a>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleDeleteServerApk}
                    className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{bn('মুছুন', 'Remove')}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          <label className="block cursor-pointer rounded-xl border-2 border-dashed border-[#1e5c42] hover:border-emerald-400/70 bg-[#062317]/70 p-6 text-center transition-colors">
            <input
              type="file"
              accept=".apk,application/vnd.android.package-archive"
              disabled={uploading}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleUploadApkFile(file);
                e.currentTarget.value = '';
              }}
            />
            <Upload className="w-7 h-7 mx-auto text-emerald-400 mb-2" />
            <div className="text-xs font-bold text-white">
              {uploading
                ? bn(`আপলোড হচ্ছে... ${uploadProgress}%`, `Uploading... ${uploadProgress}%`)
                : serverApk?.available
                  ? bn('নতুন .APK দিয়ে প্রতিস্থাপন করতে এখানে ক্লিক করুন', 'Click to replace with a new .APK file')
                  : bn('আপনার বানানো .APK ফাইল নির্বাচন করতে ক্লিক করুন', 'Click to select your .APK file')}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              {bn('শুধুমাত্র বৈধ Android .apk প্যাকেজ সমর্থিত', 'Only valid Android .apk packages supported')}
            </div>
            {uploading && (
              <div className="mt-3 w-full h-2 rounded-full bg-[#0b3624] overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            )}
          </label>
        </section>

        {/* Option 2: Persistent External APK Link saved in Firestore */}
        <section className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center shrink-0">
              <Globe className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-white">
                {bn('পদ্ধতি ২: স্থায়ী APK ডাউনলোড লিংক (Firestore)', 'Method 2: Persistent APK Link (Firestore)')}
              </h2>
              <p className="text-[11px] text-slate-400">
                {bn(
                  'Google Drive, GitHub Releases বা ক্লাউড লিংক — সার্ভার রিস্টার্টেও স্থায়ী থাকবে',
                  'Google Drive, GitHub Releases, or direct URL — persists permanently across restarts'
                )}
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveExternalUrl} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {bn('APK ডাউনলোড লিংক (URL)', 'APK Download URL')}
              </label>
              <input
                type="url"
                value={apkUrl}
                onChange={(e) => setApkUrl(e.target.value)}
                placeholder="https://drive.google.com/file/d/... বা সরাসরি .apk লিংক"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-white placeholder:text-slate-500"
              />
              <p className="text-[11px] text-emerald-300/75 mt-1">
                {bn(
                  'টিপস: Google Drive শেয়ার লিংক ("Anyone with the link") দিলে সেটি স্বয়ংক্রিয়ভাবে সরাসরি ডাউনলোড লিংকে রূপান্তরিত হবে।',
                  'Tip: Google Drive share links ("Anyone with the link") are automatically converted to direct download URLs.'
                )}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  {bn('ভার্সন (ঐচ্ছিক)', 'Version (Optional)')}
                </label>
                <input
                  type="text"
                  value={apkVersion}
                  onChange={(e) => setApkVersion(e.target.value)}
                  placeholder="v1.0"
                  maxLength={40}
                  className="w-full px-3 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  {bn('ফাইল সাইজ (ঐচ্ছিক)', 'File Size (Optional)')}
                </label>
                <input
                  type="text"
                  value={apkSizeLabel}
                  onChange={(e) => setApkSizeLabel(e.target.value)}
                  placeholder="e.g. 3.5 MB"
                  maxLength={40}
                  className="w-full px-3 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              {siteSettings.apkDownloadUrl && (
                <button
                  type="button"
                  disabled={savingUrl}
                  onClick={handleClearExternalUrl}
                  className="px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 text-xs font-bold"
                >
                  {bn('লিংক মুছুন', 'Clear Link')}
                </button>
              )}
              <button
                type="submit"
                disabled={savingUrl}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold disabled:opacity-60 flex items-center gap-1.5"
              >
                {savingUrl && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{bn('APK লিংক সেভ করুন', 'Save APK Link')}</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
};
