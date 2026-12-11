import { type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, truncStr } from './firebase';

export const MAX_SERVER_APK_BYTES = 150 * 1024 * 1024;
export const MAX_CLOUD_APK_BYTES = 20 * 1024 * 1024;
const APK_CHUNK_BYTES = 512 * 1024;

export interface DirectApkUploadResult {
  downloadUrl: string;
  revision: string;
  version: string;
  sizeBytes: number;
  sizeLabel: string;
  cloudPersisted: boolean;
}

export function formatApkSizeLabel(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function uint8ToBase64(bytes: Uint8Array): string {
  const step = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += step) {
    const slice = bytes.subarray(i, i + step);
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''));
}

async function computeSha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function uploadApkBinaryToServer(
  file: File,
  idToken: string,
  revision: string,
  version: string,
  onProgress?: (pct: number) => void
): Promise<{ downloadUrl: string; sizeBytes: number; revision: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/admin/upload-apk');
    xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);
    xhr.setRequestHeader('Content-Type', 'application/vnd.android.package-archive');
    xhr.setRequestHeader('X-Apk-Revision', revision);
    xhr.setRequestHeader('X-Apk-Version', version);

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress?.(Math.min(58, Math.max(4, Math.round((ev.loaded / ev.total) * 58))));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}') as {
          ok?: boolean;
          downloadUrl?: string;
          sizeBytes?: number;
          revision?: string;
          error?: string;
        };
        if (xhr.status >= 200 && xhr.status < 300 && parsed.ok) {
          resolve({
            downloadUrl: parsed.downloadUrl || `/api/download-apk?rev=${encodeURIComponent(revision)}`,
            sizeBytes: parsed.sizeBytes || file.size,
            revision: parsed.revision || revision,
          });
        } else {
          reject(new Error(parsed.error || `Server APK upload failed (${xhr.status})`));
        }
      } catch {
        reject(new Error(`Server APK upload failed (${xhr.status})`));
      }
    };

    xhr.onerror = () => reject(new Error('অ্যাপ সার্ভারে APK আপলোডের সময় নেটওয়ার্ক ত্রুটি হয়েছে।'));
    xhr.send(file);
  });
}

async function clearCloudApkChunks(keepRevision?: string): Promise<void> {
  try {
    const snap = await getDocs(collection(db, 'apk_chunks'));
    const toDelete = snap.docs.filter((d) => {
      if (!keepRevision) return true;
      return String(d.data()?.revision || '') !== keepRevision;
    });
    for (let i = 0; i < toDelete.length; i += 200) {
      const batch = writeBatch(db);
      toDelete.slice(i, i + 200).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch {
    // non-fatal cleanup error
  }
}

export async function uploadApkDirectlyToApp(params: {
  file: File;
  version: string;
  actor: User;
  onProgress?: (pct: number) => void;
  onStatusText?: (status: string) => void;
}): Promise<DirectApkUploadResult> {
  const { file, version, actor, onProgress, onStatusText } = params;
  if (!file.name.toLowerCase().endsWith('.apk')) {
    throw new Error('দয়া করে শুধুমাত্র বৈধ .apk ফাইল নির্বাচন করুন।');
  }
  if (file.size < 1024) {
    throw new Error('নির্বাচিত .apk ফাইলটি অসম্পূর্ণ বা খালি।');
  }
  if (file.size > MAX_SERVER_APK_BYTES) {
    throw new Error('APK ফাইলটি সর্বোচ্চ ১৫০ MB হতে পারবে।');
  }

  onStatusText?.('APK প্যাকেজ যাচাই হচ্ছে...');
  onProgress?.(2);

  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b || bytes[2] !== 0x03 || bytes[3] !== 0x04) {
    throw new Error('ফাইলটি বৈধ Android .apk প্যাকেজ নয়।');
  }

  const cleanVersion = truncStr(version || 'v1.0', 40) || 'v1.0';
  const revision = `rev-${Date.now()}`;
  const sizeLabel = formatApkSizeLabel(file.size);
  const sha256 = await computeSha256Hex(arrayBuffer);
  const idToken = await actor.getIdToken();

  onStatusText?.('সরাসরি অ্যাপে আপলোড হচ্ছে...');
  const serverRes = await uploadApkBinaryToServer(file, idToken, revision, cleanVersion, onProgress);
  onProgress?.(60);

  let cloudPersisted = false;
  if (file.size <= MAX_CLOUD_APK_BYTES) {
    onStatusText?.('অ্যাপের স্থায়ী ক্লাউড স্টোরেজে সংরক্ষণ হচ্ছে...');
    const totalChunks = Math.ceil(bytes.length / APK_CHUNK_BYTES);
    try {
      for (let i = 0; i < totalChunks; i += 2) {
        const batch = writeBatch(db);
        const batchEnd = Math.min(totalChunks, i + 2);
        for (let idx = i; idx < batchEnd; idx++) {
          const start = idx * APK_CHUNK_BYTES;
          const end = Math.min(bytes.length, start + APK_CHUNK_BYTES);
          const chunkId = `${revision}_chunk_${idx}`;
          const b64 = uint8ToBase64(bytes.subarray(start, end));
          batch.set(doc(db, 'apk_chunks', chunkId), {
            id: chunkId,
            revision,
            index: idx,
            data: b64,
            uploadedByUid: String(actor.uid).slice(0, 128),
            createdAt: serverTimestamp(),
          });
        }
        await batch.commit();
        const pct = 60 + Math.round((batchEnd / totalChunks) * 32);
        onProgress?.(Math.min(92, pct));
      }

      await setDoc(doc(db, 'apk_packages', 'current'), {
        id: 'current',
        filename: 'JOB-EXAM-PRO.apk',
        version: cleanVersion,
        sizeBytes: file.size,
        sizeLabel,
        revision,
        sha256,
        chunkCount: totalChunks,
        uploadedByUid: String(actor.uid).slice(0, 128),
        updatedAt: serverTimestamp(),
      });
      cloudPersisted = true;
      await clearCloudApkChunks(revision);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'apk_packages/current');
    }
  } else {
    try {
      await deleteDoc(doc(db, 'apk_packages', 'current'));
    } catch {
      // ignore if absent
    }
    await clearCloudApkChunks();
  }

  onProgress?.(100);
  return {
    downloadUrl: serverRes.downloadUrl || `/api/download-apk?rev=${encodeURIComponent(revision)}`,
    revision,
    version: cleanVersion,
    sizeBytes: file.size,
    sizeLabel,
    cloudPersisted,
  };
}

export async function deleteDirectApkFromApp(actor: User): Promise<void> {
  const idToken = await actor.getIdToken();
  const resp = await fetch('/api/admin/apk', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!resp.ok) {
    const errData = (await resp.json().catch(() => ({}))) as { error?: string };
    throw new Error(errData.error || 'সার্ভার থেকে APK ফাইলটি সরানো যায়নি।');
  }

  try {
    await deleteDoc(doc(db, 'apk_packages', 'current'));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'apk_packages/current');
  }
  await clearCloudApkChunks();
}
