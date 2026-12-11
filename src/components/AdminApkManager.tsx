import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Globe,
  HardDriveUpload,
  Loader2,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  deleteDirectApkFromApp,
  formatApkSizeLabel,
  MAX_CLOUD_APK_BYTES,
  MAX_SERVER_APK_BYTES,
  uploadApkDirectlyToApp,
} from '../lib/directApkStorage';
import {
  formatApkSizeMb,
  isInAppApkPath,
  normalizeApkUrl,
  notifyApkUpdated,
  type ServerApkInfo,
} from '../hooks/useApkDownload';

export const AdminApkManager: React.FC = () => {
  const { bn, user, siteSettings, updateSiteSettings, showToast } = useApp();

  const [serverApk, setServerApk] = useState<ServerApkInfo | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatusText, setUploadStatusText] = useState('');
  const [pendingUploadFile, setPendingUploadFile] = useState<File | null>(null);

  const [apkUrl, setApkUrl] = useState(siteSettings.apkDownloadUrl || '');
  const [apkVersion, setApkVersion] = useState(siteSettings.apkVersion || 'v1.0');
  const [apkSizeLabel, setApkSizeLabel] = useState(siteSettings.apkSizeLabel || '');
  const [savingUrl, setSavingUrl] = useState(false);

  const [confirmClearModal, setConfirmClearModal] = useState(false);
  const [deletingApk, setDeletingApk] = useState(false);

  useEffect(() => {
    setApkUrl(siteSettings.apkDownloadUrl || '');
    setApkVersion(siteSettings.apkVersion || 'v1.0');
    setApkSizeLabel(siteSettings.apkSizeLabel || '');
  }, [siteSettings.apkDownloadUrl, siteSettings.apkVersion, siteSettings.apkSizeLabel]);

  const fetchServerInfo = async () => {
    try {
      const res = await fetch('/api/apk-info');
      if (res.ok) {
        const data = (await res.json()) as ServerApkInfo;
        setServerApk(data);
      }
    } catch {
      // ignore offline
    }
  };

  useEffect(() => {
    void fetchServerInfo();
  }, []);

  const executeDirectUpload = async (file: File) => {
    if (!user) return;
    setUploading(true);
    setUploadProgress(2);
    setUploadStatusText(bn('অ্যাপে সরাসরি আপলোড শুরু হচ্ছে...', 'Starting direct app upload...'));
    try {
      const res = await uploadApkDirectlyToApp({
        file,
        version: apkVersion.trim() || 'v1.0',
        actor: user,
        onProgress: setUploadProgress,
        onStatusText: setUploadStatusText,
      });

      const saved = await updateSiteSettings({
        apkDownloadUrl: res.downloadUrl,
        apkVersion: res.version,
        apkSizeLabel: res.sizeLabel,
      });

      if (saved) {
        setApkUrl(res.downloadUrl);
        setApkVersion(res.version);
        setApkSizeLabel(res.sizeLabel);
        setPendingUploadFile(null);
        await fetchServerInfo();
        notifyApkUpdated();
        showToast(
          res.cloudPersisted
            ? bn(
                `APK সরাসরি অ্যাপে স্থায়ীভাবে সংরক্ষিত হয়েছে (${res.sizeLabel})! আর কখনো দ্বিতীয়বার আপলোড করতে হবে না।`,
                `APK permanently saved inside the app (${res.sizeLabel})! No re-upload ever needed.`
              )
            : bn(
                `APK অ্যাপ সার্ভারে সংরক্ষিত হয়েছে (${res.sizeLabel})।`,
                `APK saved to app server (${res.sizeLabel}).`
              ),
          'success'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'APK upload failed';
      showToast(msg, 'error');
    } finally {
      setUploading(false);
      setUploadStatusText('');
    }
  };

  const handleSelectApkFile = (file: File) => {
    if (!user) return;
    if (!file.name.toLowerCase().endsWith('.apk')) {
      showToast(bn('দয়া করে শুধুমাত্র .apk ফাইল নির্বাচন করুন।', 'Please select a valid .apk file.'), 'error');
      return;
    }
    if (file.size > MAX_SERVER_APK_BYTES) {
      showToast(bn('ফাইলটি ১৫০ MB-এর বেশি হতে পারবে না।', 'APK file must be 150 MB or smaller.'), 'error');
      return;
    }

    if (Boolean(siteSettings.apkDownloadUrl) || Boolean(serverApk?.available)) {
      setPendingUploadFile(file);
      return;
    }

    void executeDirectUpload(file);
  };

  const handleSaveExternalUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeApkUrl(apkUrl);
    if (normalized && !/^https?:\/\/.+/i.test(normalized) && !isInAppApkPath(normalized)) {
      showToast(bn('সঠিক http:// বা https:// লিংক দিন।', 'Enter a valid http:// or https:// URL.'), 'error');
      return;
    }
    setSavingUrl(true);
    try {
      const ok = await updateSiteSettings({
        apkDownloadUrl: normalized,
        apkVersion: apkVersion.trim(),
        apkSizeLabel: apkSizeLabel.trim(),
      });
      if (ok) {
        setApkUrl(normalized);
        notifyApkUpdated();
      }
    } finally {
      setSavingUrl(false);
    }
  };

  const executeClearApk = async () => {
    if (!user) return;
    setDeletingApk(true);
    try {
      await deleteDirectApkFromApp(user);
      setServerApk({
        available: false,
        sizeBytes: 0,
        filename: 'JOB-EXAM-PRO.apk',
        downloadUrl: '/api/download-apk',
      });
      const ok = await updateSiteSettings({
        apkDownloadUrl: '',
        apkVersion: '',
        apkSizeLabel: '',
      });
      if (ok) {
        setApkUrl('');
        setApkVersion('v1.0');
        setApkSizeLabel('');
        notifyApkUpdated();
        showToast(bn('APK ফাইল অ্যাপ থেকে সরানো হয়েছে।', 'APK removed from the app.'), 'info');
      }
      setConfirmClearModal(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    } finally {
      setDeletingApk(false);
    }
  };

  const configuredUrl = normalizeApkUrl(siteSettings.apkDownloadUrl || '');
  const isStoredInApp = isInAppApkPath(configuredUrl) || (!configuredUrl && Boolean(serverApk?.available));
  const hasActiveApk = Boolean(configuredUrl) || Boolean(serverApk?.available);
  const activeDownloadUrl = configuredUrl || (serverApk?.available ? serverApk.downloadUrl : '');
  const activeSizeLabel =
    siteSettings.apkSizeLabel ||
    (serverApk?.sizeBytes ? formatApkSizeMb(serverApk.sizeBytes) : '');

  return (
    <div className="space-y-5">
      {/* Live Persistent Status Banner */}
      <div
        className={`rounded-2xl p-4 border flex flex-wrap items-center justify-between gap-3 ${
          isStoredInApp
            ? 'bg-emerald-950/50 border-emerald-500/40'
            : hasActiveApk
              ? 'bg-indigo-950/40 border-indigo-500/40'
              : 'bg-[#0b3624] border-[#1e5c42]/70'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              isStoredInApp ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
            }`}
          >
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-extrabold text-white">
              {isStoredInApp
                ? bn('অ্যাপের ভেতরে সরাসরি .APK ডাউনলোড চালু আছে', 'Direct In-App .APK Download Is Live')
                : hasActiveApk
                  ? bn('এক্সটার্নাল APK লিংক চালু আছে', 'External APK Link Active')
                  : bn('এখনো কোনো APK ফাইল আপলোড করা হয়নি', 'No APK File Uploaded Yet')}
            </div>
            <div className="text-xs text-slate-300 mt-0.5">
              {isStoredInApp
                ? bn(
                    'Google Drive ছাড়াই সরাসরি অ্যাপে সংরক্ষিত — ব্যবহারকারীরা এক ক্লিকে JOB-EXAM-PRO.apk ডাউনলোড করতে পারবেন।',
                    'Stored directly inside the app (no Google Drive) — visitors download JOB-EXAM-PRO.apk in one tap.'
                  )
                : bn(
                    'নিচে থেকে আপনার .apk ফাইলটি সরাসরি একবার আপলোড করুন—তাহলে সেটি স্থায়ীভাবে অ্যাপে থাকবে।',
                    'Upload your .apk file directly once below so it stays permanently inside the app.'
                  )}
            </div>
          </div>
        </div>

        {hasActiveApk && (
          <div className="flex items-center gap-2 flex-wrap">
            <a
              href={activeDownloadUrl}
              {...(isStoredInApp
                ? { download: 'JOB-EXAM-PRO.apk' }
                : { target: '_blank', rel: 'noopener noreferrer' })}
              className="px-3 py-1.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              {isStoredInApp ? <Download className="w-3.5 h-3.5" /> : <ExternalLink className="w-3.5 h-3.5" />}
              <span>
                {bn('ডাউনলোড টেস্ট', 'Test Download')}
                {activeSizeLabel ? ` (${activeSizeLabel})` : ''}
              </span>
            </a>
            <button
              type="button"
              onClick={() => setConfirmClearModal(true)}
              className="px-3 py-1.5 rounded-full bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 text-xs font-bold flex items-center gap-1 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{bn('মুছুন', 'Remove')}</span>
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Method 1: Direct In-App APK Upload (No Drive, Upload Once) */}
        <section className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                <HardDriveUpload className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-white">
                  {bn('সরাসরি অ্যাপে .APK আপলোড করুন (প্রস্তাবিত)', 'Direct In-App .APK Upload (Recommended)')}
                </h2>
                <p className="text-[11px] text-slate-400">
                  {bn(
                    `Drive লিংকের ঝামেলা ছাড়া সরাসরি আপলোড · ${formatApkSizeLabel(MAX_CLOUD_APK_BYTES)} পর্যন্ত স্থায়ী ক্লাউড ব্যাকআপসহ`,
                    `No Google Drive needed · Persistent across deployments up to ${formatApkSizeLabel(MAX_CLOUD_APK_BYTES)}`
                  )}
                </p>
              </div>
            </div>

            {isStoredInApp && (
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[11px] font-bold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {bn('অ্যাপে সংরক্ষিত', 'Saved in App')}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {bn('অ্যাপ ভার্সন', 'App Version')}
              </label>
              <input
                type="text"
                value={apkVersion}
                onChange={(e) => setApkVersion(e.target.value)}
                placeholder="v1.0"
                maxLength={40}
                disabled={uploading}
                className="w-full px-3.5 py-2 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-white"
              />
            </div>
            <div className="flex items-end">
              <div className="w-full px-3.5 py-2 rounded-xl bg-[#062317]/80 border border-[#1e5c42]/50 text-[11px] text-slate-300">
                {activeSizeLabel
                  ? bn(`বর্তমান সাইজ: ${activeSizeLabel}`, `Current size: ${activeSizeLabel}`)
                  : bn('সর্বোচ্চ: ১৫০ MB (.apk)', 'Max: 150 MB (.apk)')}
              </div>
            </div>
          </div>

          {isStoredInApp && (
            <div className="rounded-xl bg-[#062317] border border-emerald-500/40 p-3.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    JOB-EXAM-PRO.apk {siteSettings.apkVersion ? `(${siteSettings.apkVersion})` : ''}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                  {activeSizeLabel ? `${bn('সাইজ:', 'Size:')} ${activeSizeLabel} · ` : ''}
                  {bn('সরাসরি অ্যাপের মধ্যে সংরক্ষিত', 'Stored permanently inside the app')}
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-200 text-[11px] font-bold shrink-0">
                {bn('সক্রিয়', 'Live')}
              </span>
            </div>
          )}

          <label className="block cursor-pointer rounded-xl border-2 border-dashed border-[#1e5c42] hover:border-emerald-400/70 bg-[#062317]/70 p-6 text-center transition-colors">
            <input
              type="file"
              accept=".apk,application/vnd.android.package-archive"
              disabled={uploading}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleSelectApkFile(file);
                e.currentTarget.value = '';
              }}
            />
            {uploading ? (
              <Loader2 className="w-7 h-7 mx-auto text-emerald-400 mb-2 animate-spin" />
            ) : (
              <Upload className="w-7 h-7 mx-auto text-emerald-400 mb-2" />
            )}
            <div className="text-xs font-bold text-white">
              {uploading
                ? `${uploadStatusText || bn('আপলোড হচ্ছে...', 'Uploading...')} ${uploadProgress}%`
                : isStoredInApp
                  ? bn('নতুন .APK দিয়ে প্রতিস্থাপন করতে এখানে ক্লিক করুন', 'Click to replace with a newer .APK file')
                  : bn('আপনার ফোনের/পিসির .APK ফাইল নির্বাচন করতে ক্লিক করুন', 'Click to select your .APK file')}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              {bn(
                'একবার আপলোড করলেই হেডারের APK বাটনে স্থায়ীভাবে যুক্ত হয়ে যাবে',
                'Upload once and it stays permanently on the header APK download button'
              )}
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

        {/* Method 2: Optional Direct External APK URL */}
        <section className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center shrink-0">
              <Globe className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-white">
                {bn('বিকল্প: নিজস্ব সরাসরি .APK লিংক (ঐচ্ছিক)', 'Optional: Direct Custom .APK URL')}
              </h2>
              <p className="text-[11px] text-slate-400">
                {bn(
                  'Drive ছাড়া GitHub Releases বা নিজস্ব সার্ভারের সরাসরি .apk URL থাকলে এখানে দিতে পারেন',
                  'Only needed if you host your .apk on GitHub Releases or your own CDN'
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
                type="text"
                value={apkUrl}
                onChange={(e) => setApkUrl(e.target.value)}
                placeholder="https://example.com/JOB-EXAM-PRO.apk"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-white placeholder:text-slate-500"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                {bn(
                  'সবচেয়ে নির্ভরযোগ্য ডাউনলোডের জন্য বাম পাশ থেকে সরাসরি .APK ফাইল আপলোড করুন।',
                  'For the most reliable one-tap mobile download, upload your .apk directly on the left.'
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
                  onClick={() => setConfirmClearModal(true)}
                  className="px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 text-xs font-bold"
                >
                  {bn('মুছুন', 'Remove')}
                </button>
              )}
              <button
                type="submit"
                disabled={savingUrl}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold disabled:opacity-60 flex items-center gap-1.5"
              >
                {savingUrl && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{bn('লিংক সেভ করুন', 'Save URL')}</span>
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Confirm Replace Dialog */}
      {pendingUploadFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-[#0b3624] border border-[#1e5c42] p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                <HardDriveUpload className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-white">
                  {bn('নতুন .APK দিয়ে প্রতিস্থাপন নিশ্চিত করুন', 'Confirm Replacing Existing APK')}
                </h3>
                <p className="text-xs text-slate-300 mt-1">
                  {bn(
                    `ফাইল: "${pendingUploadFile.name}" (${formatApkSizeMb(pendingUploadFile.size)})। এটি সরাসরি অ্যাপের ভেতরে সংরক্ষিত হবে এবং আগের APK ফাইলটি প্রতিস্থাপন করবে।`,
                    `File: "${pendingUploadFile.name}" (${formatApkSizeMb(pendingUploadFile.size)}). It will be saved directly inside the app, replacing the previous APK.`
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={uploading}
                onClick={() => setPendingUploadFile(null)}
                className="px-3.5 py-2 rounded-xl bg-[#062317] border border-[#1e5c42] text-slate-300 text-xs font-bold hover:text-white"
              >
                {bn('বাতিল', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={() => void executeDirectUpload(pendingUploadFile)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5"
              >
                {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>{bn('নিশ্চিত ও আপলোড করুন', 'Confirm & Upload')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Dialog */}
      {confirmClearModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-[#0b3624] border border-rose-500/40 p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/20 text-rose-300 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-white">
                  {bn('APK ডাউনলোড সরানো নিশ্চিত করুন', 'Confirm Removing APK Download')}
                </h3>
                <p className="text-xs text-slate-300 mt-1">
                  {bn(
                    'আপনি কি নিশ্চিতভাবে অ্যাপ থেকে সংরক্ষিত APK ফাইল এবং ডাউনলোড বাটনটি মুছে ফেলতে চান?',
                    'Are you sure you want to remove the stored APK file and download option from the app?'
                  )}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={deletingApk}
                onClick={() => setConfirmClearModal(false)}
                className="px-3.5 py-2 rounded-xl bg-[#062317] border border-[#1e5c42] text-slate-300 text-xs font-bold hover:text-white"
              >
                {bn('বাতিল', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={deletingApk}
                onClick={executeClearApk}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center gap-1.5"
              >
                {deletingApk && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{bn('নিশ্চিত মুছুন', 'Confirm Remove')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
