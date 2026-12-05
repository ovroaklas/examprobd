import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  ExternalLink,
  Globe,
  Loader2,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  connectGoogleDriveForApk,
  deleteApkFromGoogleDrive,
  extractDriveFileIdFromUrl,
  hasDriveAccessToken,
  uploadApkToGoogleDrive,
} from '../lib/driveApkStorage';
import {
  formatApkSizeMb,
  normalizeApkUrl,
  notifyApkUpdated,
  type ServerApkInfo,
} from '../hooks/useApkDownload';

export const AdminApkManager: React.FC = () => {
  const { bn, user, siteSettings, updateSiteSettings, showToast } = useApp();

  const [serverApk, setServerApk] = useState<ServerApkInfo | null>(null);
  const [driveConnected, setDriveConnected] = useState<boolean>(() => hasDriveAccessToken());
  const [connectingDrive, setConnectingDrive] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [pendingUploadFile, setPendingUploadFile] = useState<File | null>(null);

  const [apkUrl, setApkUrl] = useState(siteSettings.apkDownloadUrl || '');
  const [apkVersion, setApkVersion] = useState(siteSettings.apkVersion || 'v1.0');
  const [apkSizeLabel, setApkSizeLabel] = useState(siteSettings.apkSizeLabel || '');
  const [savingUrl, setSavingUrl] = useState(false);

  const [confirmClearModal, setConfirmClearModal] = useState<{
    open: boolean;
    driveFileId: string | null;
  }>({ open: false, driveFileId: null });
  const [deletingApk, setDeletingApk] = useState(false);

  useEffect(() => {
    setApkUrl(siteSettings.apkDownloadUrl || '');
    setApkVersion(siteSettings.apkVersion || 'v1.0');
    setApkSizeLabel(siteSettings.apkSizeLabel || '');
  }, [siteSettings.apkDownloadUrl, siteSettings.apkVersion, siteSettings.apkSizeLabel]);

  useEffect(() => {
    let active = true;
    fetch('/api/apk-info')
      .then((res) => (res.ok ? (res.json() as Promise<ServerApkInfo>) : null))
      .then((data) => {
        if (active && data) setServerApk(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleConnectDrive = async () => {
    setConnectingDrive(true);
    try {
      await connectGoogleDriveForApk();
      setDriveConnected(true);
      showToast(
        bn(
          'Google Drive সংযুক্ত হয়েছে! এখন .APK ফাইল নির্বাচন করলেই স্থায়ীভাবে সেভ হবে।',
          'Google Drive connected! Selecting an .APK file will save it permanently.'
        ),
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Drive connection failed';
      if (!/popup-closed-by-user|cancelled-popup-request/i.test(msg)) {
        showToast(msg, 'error');
      }
    } finally {
      setConnectingDrive(false);
    }
  };

  const executeDriveUpload = async (file: File) => {
    if (!user) return;
    setUploading(true);
    setUploadProgress(2);
    try {
      // Ensure Drive token is obtained before/during upload
      if (!hasDriveAccessToken()) {
        await connectGoogleDriveForApk();
        setDriveConnected(true);
      }

      // Validate APK ZIP signature (PK\x03\x04)
      const headerBuf = await file.slice(0, 4).arrayBuffer();
      const hdr = new Uint8Array(headerBuf);
      if (hdr.length < 4 || hdr[0] !== 0x50 || hdr[1] !== 0x4b || hdr[2] !== 0x03 || hdr[3] !== 0x04) {
        throw new Error(bn('ফাইলটি বৈধ Android .apk প্যাকেজ নয়।', 'The selected file is not a valid Android .apk package.'));
      }

      const uploaded = await uploadApkToGoogleDrive(file, (pct) => {
        setUploadProgress(pct);
      });

      const computedSize = formatApkSizeMb(uploaded.sizeBytes);
      const nextVersion = apkVersion.trim() || 'v1.0';
      const saved = await updateSiteSettings({
        apkDownloadUrl: uploaded.downloadUrl,
        apkVersion: nextVersion,
        apkSizeLabel: computedSize,
      });

      if (saved) {
        setApkUrl(uploaded.downloadUrl);
        setApkSizeLabel(computedSize);
        setApkVersion(nextVersion);
        setPendingUploadFile(null);
        notifyApkUpdated();
        showToast(
          bn(
            `APK স্থায়ীভাবে Google Drive ও ডাটাবেজে সেভ হয়েছে (${computedSize})! আর কখনো দ্বিতীয়বার আপলোড করতে হবে না।`,
            `APK permanently saved to Google Drive & Firestore (${computedSize})! You will never need to re-upload.`
          ),
          'success'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'APK upload failed';
      if (!/popup-closed-by-user|cancelled-popup-request/i.test(msg)) {
        showToast(msg, 'error');
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSelectApkFile = (file: File) => {
    if (!user) return;
    if (!file.name.toLowerCase().endsWith('.apk')) {
      showToast(bn('দয়া করে শুধুমাত্র .apk ফাইল নির্বাচন করুন।', 'Please select a valid .apk file.'), 'error');
      return;
    }
    if (file.size > 150 * 1024 * 1024) {
      showToast(bn('ফাইলটি ১৫০ MB-এর বেশি হতে পারবে না।', 'APK file must be 150 MB or smaller.'), 'error');
      return;
    }

    // Require explicit user confirmation click if Drive auth is needed or replacing an existing permanent APK
    if (!hasDriveAccessToken() || Boolean(siteSettings.apkDownloadUrl)) {
      setPendingUploadFile(file);
      return;
    }

    void executeDriveUpload(file);
  };

  const handleConfirmPendingUpload = async () => {
    if (!pendingUploadFile) return;
    const file = pendingUploadFile;
    if (!hasDriveAccessToken()) {
      try {
        await connectGoogleDriveForApk();
        setDriveConnected(true);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Google Drive connection failed';
        if (!/popup-closed-by-user|cancelled-popup-request/i.test(msg)) {
          showToast(msg, 'error');
        }
        return;
      }
    }
    await executeDriveUpload(file);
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

  const openClearConfirm = () => {
    const driveFileId = extractDriveFileIdFromUrl(siteSettings.apkDownloadUrl);
    setConfirmClearModal({ open: true, driveFileId });
  };

  const executeClearApk = async (alsoDeleteFromDrive: boolean) => {
    setDeletingApk(true);
    try {
      if (alsoDeleteFromDrive && confirmClearModal.driveFileId) {
        await deleteApkFromGoogleDrive(confirmClearModal.driveFileId);
      }
      if (serverApk?.available && user) {
        try {
          const idToken = await user.getIdToken();
          await fetch('/api/admin/apk', {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${idToken}` },
          });
          setServerApk({ available: false, sizeBytes: 0, filename: 'JOB-EXAM-PRO.apk', downloadUrl: '/api/download-apk' });
        } catch {
          // ignore local server cleanup error
        }
      }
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
        showToast(bn('APK ডাউনলোড লিংক সরানো হয়েছে।', 'APK download removed.'), 'info');
      }
      setConfirmClearModal({ open: false, driveFileId: null });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    } finally {
      setDeletingApk(false);
    }
  };

  const hasPermanentCloudApk = Boolean(siteSettings.apkDownloadUrl);
  const hasActiveDownload = hasPermanentCloudApk || Boolean(serverApk?.available);

  return (
    <div className="space-y-5">
      {/* Live Persistent Status Banner */}
      <div
        className={`rounded-2xl p-4 border flex flex-wrap items-center justify-between gap-3 ${
          hasPermanentCloudApk
            ? 'bg-emerald-950/50 border-emerald-500/40'
            : hasActiveDownload
              ? 'bg-amber-950/40 border-amber-500/40'
              : 'bg-[#0b3624] border-[#1e5c42]/70'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              hasPermanentCloudApk ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
            }`}
          >
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-extrabold text-white">
              {hasPermanentCloudApk
                ? bn('স্থায়ী APK ডাউনলোড চালু আছে (Google Drive + Firestore)', 'Permanent APK Download Is Live (Cloud + Firestore)')
                : hasActiveDownload
                  ? bn('সাময়িক সার্ভার APK চালু আছে (স্থায়ী করতে নিচে আপলোড/লিংক করুন)', 'Temporary Server APK Active (Save Permanently Below)')
                  : bn('এখনো কোনো স্থায়ী APK ফাইল বা লিংক যুক্ত করা হয়নি', 'No Permanent APK File or Link Configured Yet')}
            </div>
            <div className="text-xs text-slate-300 mt-0.5">
              {hasPermanentCloudApk
                ? bn(
                    'একবার সেভ হওয়ায় সার্ভার রিস্টার্ট, আপডেট বা শেয়ার্ড লিংকেও এটি স্থায়ী থাকবে—আর কখনো দ্বিতীয়বার আপলোড করতে হবে না।',
                    'Persisted permanently across restarts, deployments, and shared links — no re-upload ever needed.'
                  )
                : bn(
                    'নিচে আপনার .apk ফাইলটি সরাসরি Google Drive-এ আপলোড করুন অথবা স্থায়ী ডাউনলোড লিংক সেভ করুন।',
                    'Upload your .apk file directly to Google Drive below or save a permanent download URL.'
                  )}
            </div>
          </div>
        </div>
        {hasPermanentCloudApk && (
          <div className="flex items-center gap-2">
            <a
              href={normalizeApkUrl(siteSettings.apkDownloadUrl || '')}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{bn('সক্রিয়', 'Active')}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="button"
              onClick={openClearConfirm}
              className="px-3 py-1.5 rounded-full bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 text-xs font-bold flex items-center gap-1 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{bn('মুছুন', 'Remove')}</span>
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Method 1: Permanent 1-time Upload to Google Drive + Auto Save to Firestore */}
        <section className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                <CloudUpload className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-white">
                  {bn('পদ্ধতি ১: এক ক্লিকে স্থায়ী .APK আপলোড', 'Method 1: Permanent .APK Upload (Google Drive)')}
                </h2>
                <p className="text-[11px] text-slate-400">
                  {bn(
                    'সর্বোচ্চ ১৫০ MB · সরাসরি আপনার Google Drive ও ডাটাবেজে স্থায়ীভাবে সেভ হবে',
                    'Max 150 MB · Saved permanently to your Google Drive & Firestore'
                  )}
                </p>
              </div>
            </div>

            {driveConnected ? (
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[11px] font-bold flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                {bn('Drive সংযুক্ত', 'Drive Connected')}
              </span>
            ) : (
              <button
                type="button"
                disabled={connectingDrive || uploading}
                onClick={handleConnectDrive}
                className="gsi-material-button inline-flex items-center gap-2 rounded-lg bg-white hover:bg-slate-100 text-slate-800 px-3 py-1.5 text-xs font-bold shadow-sm border border-slate-300 transition-colors disabled:opacity-60"
              >
                {connectingDrive ? (
                  <Loader2 className="w-4 h-4 animate-spin text-slate-700" />
                ) : (
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                )}
                <span>{bn('Google Drive সংযুক্ত করুন', 'Connect Google Drive')}</span>
              </button>
            )}
          </div>

          {hasPermanentCloudApk && (
            <div className="rounded-xl bg-[#062317] border border-emerald-500/40 p-3.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span className="truncate">JOB-EXAM-PRO.apk {siteSettings.apkVersion ? `(${siteSettings.apkVersion})` : ''}</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                  {siteSettings.apkSizeLabel ? `${bn('সাইজ:', 'Size:')} ${siteSettings.apkSizeLabel} · ` : ''}
                  {bn('স্থায়ীভাবে ক্লাউডে সংরক্ষিত', 'Saved permanently in cloud')}
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-200 text-[11px] font-bold shrink-0">
                {bn('স্থায়ী', 'Permanent')}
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
            <Upload className="w-7 h-7 mx-auto text-emerald-400 mb-2" />
            <div className="text-xs font-bold text-white">
              {uploading
                ? bn(`Google Drive-এ আপলোড ও সেভ হচ্ছে... ${uploadProgress}%`, `Uploading & saving permanently... ${uploadProgress}%`)
                : hasPermanentCloudApk
                  ? bn('নতুন .APK দিয়ে প্রতিস্থাপন করতে এখানে ক্লিক করুন', 'Click to replace with a newer .APK file')
                  : bn('আপনার বানানো .APK ফাইল নির্বাচন করতে ক্লিক করুন', 'Click to select your .APK file')}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              {bn(
                'আপলোড শেষ হলে স্বয়ংক্রিয়ভাবে লিংক সেভ হয়ে যাবে—আর দ্বিতীয়বার আপলোড লাগবে না',
                'Automatically saves public download link to database immediately upon upload'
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

        {/* Method 2: Manual Persistent APK Link saved in Firestore */}
        <section className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center shrink-0">
              <Globe className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-white">
                {bn('পদ্ধতি ২: সরাসরি APK ডাউনলোড লিংক (Firestore)', 'Method 2: Direct Persistent APK Link (Firestore)')}
              </h2>
              <p className="text-[11px] text-slate-400">
                {bn(
                  'আপনার আগে থেকে আপলোড করা Google Drive বা GitHub Releases লিংক এখানে বসাতে পারেন',
                  'Paste an existing Google Drive, GitHub Releases, or direct .apk download URL'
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
                  'টিপস: Google Drive শেয়ার লিংক দিলে সেটি স্বয়ংক্রিয়ভাবে সরাসরি ডাউনলোড লিংকে রূপান্তরিত হয়ে স্থায়ীভাবে সেভ হবে।',
                  'Tip: Google Drive share links automatically convert to direct download URLs and persist permanently.'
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
                  onClick={openClearConfirm}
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

      {/* Explicit Confirmation Dialog before Drive Upload / Replace */}
      {pendingUploadFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-[#0b3624] border border-[#1e5c42] p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                <CloudUpload className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-white">
                  {hasPermanentCloudApk
                    ? bn('নতুন APK দিয়ে প্রতিস্থাপন নিশ্চিত করুন', 'Confirm Replacing Existing APK')
                    : bn('Google Drive-এ স্থায়ী APK আপলোড নিশ্চিত করুন', 'Confirm Permanent Google Drive Upload')}
                </h3>
                <p className="text-xs text-slate-300 mt-1">
                  {bn(
                    `ফাইল: "${pendingUploadFile.name}" (${formatApkSizeMb(pendingUploadFile.size)})। এটি আপনার Google Drive-এ আপলোড হয়ে সবার জন্য ডাউনলোডযোগ্য হিসেবে সেভ হবে এবং ডাটাবেজে স্থায়ীভাবে সংরক্ষিত থাকবে।`,
                    `File: "${pendingUploadFile.name}" (${formatApkSizeMb(pendingUploadFile.size)}). It will be uploaded to your Google Drive, shared for public download, and saved permanently in the database.`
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
                onClick={handleConfirmPendingUpload}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5"
              >
                {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CloudUpload className="w-3.5 h-3.5" />}
                <span>
                  {!driveConnected
                    ? bn('Google Drive সংযুক্ত করে আপলোড করুন', 'Connect Drive & Upload')
                    : bn('নিশ্চিত ও স্থায়ীভাবে সেভ করুন', 'Confirm & Save Permanently')}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Confirmation Dialog before Deleting APK / Drive File */}
      {confirmClearModal.open && (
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
                  {confirmClearModal.driveFileId
                    ? bn(
                        'আপনি কি শুধু সাইট থেকে APK ডাউনলোড বাটনটি সরাতে চান, নাকি Google Drive থেকেও ফাইলটি স্থায়ীভাবে ডিলিট করতে চান?',
                        'Do you want to remove the APK link from the website only, or also delete the file from Google Drive?'
                      )
                    : bn(
                        'আপনি কি নিশ্চিতভাবে সাইট থেকে APK ডাউনলোড লিংকটি মুছে ফেলতে চান?',
                        'Are you sure you want to remove the APK download link from the website?'
                      )}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={deletingApk}
                onClick={() => setConfirmClearModal({ open: false, driveFileId: null })}
                className="px-3.5 py-2 rounded-xl bg-[#062317] border border-[#1e5c42] text-slate-300 text-xs font-bold hover:text-white"
              >
                {bn('বাতিল', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={deletingApk}
                onClick={() => executeClearApk(false)}
                className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-extrabold"
              >
                {bn('শুধু সাইট থেকে সরান', 'Remove From Site Only')}
              </button>
              {confirmClearModal.driveFileId && (
                <button
                  type="button"
                  disabled={deletingApk}
                  onClick={() => executeClearApk(true)}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center gap-1.5"
                >
                  {deletingApk && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{bn('Drive সহ মুছে ফেলুন', 'Delete From Drive Too')}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
