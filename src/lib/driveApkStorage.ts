import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup } from 'firebase/auth';
import { auth } from './firebase';

export const DRIVE_APK_SCOPES = ['https://www.googleapis.com/auth/drive.file'];

let cachedDriveAccessToken: string | null = null;
let authWatcherBound = false;

function ensureAuthWatcher() {
  if (authWatcherBound || typeof window === 'undefined') return;
  authWatcherBound = true;
  onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedDriveAccessToken = null;
    }
  });
}

ensureAuthWatcher();

export function clearDriveAccessToken() {
  cachedDriveAccessToken = null;
}

export function hasDriveAccessToken(): boolean {
  return Boolean(cachedDriveAccessToken);
}

export function extractDriveFileIdFromUrl(rawUrl?: string): string | null {
  const s = String(rawUrl || '').trim();
  if (!s) return null;
  const ucMatch = s.match(/drive\.google\.com\/uc\?[^#]*[?&]id=([a-zA-Z0-9_-]+)/i);
  if (ucMatch?.[1]) return ucMatch[1];
  const fileMatch = s.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (fileMatch?.[1]) return fileMatch[1];
  const openMatch = s.match(/drive\.google\.com\/open\?[^#]*[?&]id=([a-zA-Z0-9_-]+)/i);
  if (openMatch?.[1]) return openMatch[1];
  return null;
}

export async function connectGoogleDriveForApk(): Promise<string> {
  ensureAuthWatcher();
  const provider = new GoogleAuthProvider();
  DRIVE_APK_SCOPES.forEach((scope) => provider.addScope(scope));
  const customParams: Record<string, string> = {
    prompt: 'consent',
    include_granted_scopes: 'true',
  };
  if (auth.currentUser?.email) {
    customParams.login_hint = auth.currentUser.email;
  }
  provider.setCustomParameters(customParams);

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const token = credential?.accessToken;
  if (!token) {
    throw new Error('Google Drive অনুমতি টোকেন পাওয়া যায়নি।');
  }
  cachedDriveAccessToken = token;
  return token;
}

async function getValidDriveToken(): Promise<string> {
  if (cachedDriveAccessToken) return cachedDriveAccessToken;
  return connectGoogleDriveForApk();
}

function uploadViaXhrPut(
  uploadUrl: string,
  file: File,
  onProgress?: (pct: number) => void
): Promise<{ id: string; name?: string; size?: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl);
    xhr.setRequestHeader('Content-Type', file.type || 'application/vnd.android.package-archive');

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress?.(Math.min(92, Math.round((ev.loaded / ev.total) * 92)));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}') as {
          id?: string;
          name?: string;
          size?: string;
          error?: { message?: string };
        };
        if (xhr.status >= 200 && xhr.status < 300 && parsed.id) {
          resolve({ id: parsed.id, name: parsed.name, size: parsed.size });
        } else {
          const msg = parsed?.error?.message || `Google Drive upload failed (${xhr.status})`;
          const err = new Error(msg) as Error & { status?: number };
          err.status = xhr.status;
          reject(err);
        }
      } catch {
        const err = new Error(`Google Drive upload failed (${xhr.status})`) as Error & { status?: number };
        err.status = xhr.status;
        reject(err);
      }
    };

    xhr.onerror = () => reject(new Error('Google Drive আপলোডের সময় নেটওয়ার্ক ত্রুটি হয়েছে।'));
    xhr.send(file);
  });
}

function uploadViaMultipart(
  accessToken: string,
  file: File,
  fileName: string,
  onProgress?: (pct: number) => void
): Promise<{ id: string; name?: string; size?: string }> {
  return new Promise((resolve, reject) => {
    const boundary = `jobexampro_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const metadata = JSON.stringify({
      name: fileName,
      mimeType: 'application/vnd.android.package-archive',
      description: 'JOB EXAM PRO Android APK',
    });

    const preamble =
      `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${metadata}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: application/vnd.android.package-archive\r\n\r\n`;
    const epilogue = `\r\n--${boundary}--`;

    const bodyBlob = new Blob([preamble, file, epilogue]);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size');
    xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
    xhr.setRequestHeader('Content-Type', `multipart/related; boundary=${boundary}`);

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress?.(Math.min(92, Math.round((ev.loaded / ev.total) * 92)));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}') as {
          id?: string;
          name?: string;
          size?: string;
          error?: { message?: string };
        };
        if (xhr.status >= 200 && xhr.status < 300 && parsed.id) {
          resolve({ id: parsed.id, name: parsed.name, size: parsed.size });
        } else {
          const msg = parsed?.error?.message || `Google Drive upload failed (${xhr.status})`;
          const err = new Error(msg) as Error & { status?: number };
          err.status = xhr.status;
          reject(err);
        }
      } catch {
        const err = new Error(`Google Drive upload failed (${xhr.status})`) as Error & { status?: number };
        err.status = xhr.status;
        reject(err);
      }
    };

    xhr.onerror = () => reject(new Error('Google Drive আপলোডের সময় নেটওয়ার্ক ত্রুটি হয়েছে।'));
    xhr.send(bodyBlob);
  });
}

async function performDriveUploadWithToken(
  token: string,
  file: File,
  onProgress?: (pct: number) => void
): Promise<{ id: string; name?: string; size?: string }> {
  const safeName = file.name.toLowerCase().endsWith('.apk') ? file.name : 'JOB-EXAM-PRO.apk';
  const initResp = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': 'application/vnd.android.package-archive',
        'X-Upload-Content-Length': String(file.size),
      },
      body: JSON.stringify({
        name: safeName,
        mimeType: 'application/vnd.android.package-archive',
        description: 'JOB EXAM PRO Android APK',
      }),
    }
  );

  if (initResp.status === 401 || initResp.status === 403) {
    const err = new Error('Google Drive অনুমতি নবায়ন প্রয়োজন।') as Error & { status?: number };
    err.status = initResp.status;
    throw err;
  }

  if (!initResp.ok) {
    const errData = (await initResp.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new Error(errData?.error?.message || `Google Drive session failed (${initResp.status})`);
  }

  const uploadLocation = initResp.headers.get('Location');
  if (uploadLocation) {
    return uploadViaXhrPut(uploadLocation, file, onProgress);
  }
  return uploadViaMultipart(token, file, safeName, onProgress);
}

async function setFilePublicReadable(token: string, fileId: string): Promise<void> {
  const permResp = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        role: 'reader',
        type: 'anyone',
      }),
    }
  );
  if (!permResp.ok) {
    const errData = (await permResp.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new Error(errData?.error?.message || 'Google Drive শেয়ারিং পারমিশন সেট করা যায়নি।');
  }
}

export async function uploadApkToGoogleDrive(
  file: File,
  onProgress?: (pct: number) => void
): Promise<{
  fileId: string;
  downloadUrl: string;
  sizeBytes: number;
  fileName: string;
}> {
  let token = await getValidDriveToken();
  let uploaded: { id: string; name?: string; size?: string };

  try {
    uploaded = await performDriveUploadWithToken(token, file, onProgress);
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 401 || status === 403) {
      cachedDriveAccessToken = null;
      token = await connectGoogleDriveForApk();
      uploaded = await performDriveUploadWithToken(token, file, onProgress);
    } else {
      throw err;
    }
  }

  onProgress?.(96);
  await setFilePublicReadable(token, uploaded.id);
  onProgress?.(100);

  return {
    fileId: uploaded.id,
    downloadUrl: `https://drive.google.com/uc?export=download&id=${uploaded.id}`,
    sizeBytes: file.size,
    fileName: uploaded.name || file.name,
  };
}

export async function deleteApkFromGoogleDrive(fileId: string): Promise<void> {
  let token = await getValidDriveToken();
  let resp = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (resp.status === 401 || resp.status === 403) {
    cachedDriveAccessToken = null;
    token = await connectGoogleDriveForApk();
    resp = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
  }
  if (!resp.ok && resp.status !== 404) {
    const errData = (await resp.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new Error(errData?.error?.message || 'Google Drive থেকে ফাইলটি সরানো যায়নি।');
  }
}
