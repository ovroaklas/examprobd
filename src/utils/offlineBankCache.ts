import type { Exam, Question } from '../types';

const DB_NAME = 'job_exam_pro_offline_banks_v1';
const STORE_NAME = 'banks';
const DB_VERSION = 1;

export type BankCacheKey = 'regular' | 'previous';

interface StoredBankRecord {
  key: BankCacheKey;
  buildId: string;
  savedAt: number;
  questions: Question[];
  exams?: Exam[];
}

function getBuildId(): string {
  try {
    return typeof __APP_BUILD_ID__ === 'string' ? __APP_BUILD_ID__ : 'dev';
  } catch {
    return 'dev';
  }
}

export function isStandaloneAppRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const w = window as unknown as {
      Capacitor?: { isNativePlatform?: () => boolean };
      navigator: Navigator & { standalone?: boolean };
    };
    if (Boolean(w.Capacitor?.isNativePlatform?.())) return true;
    if (window.matchMedia?.('(display-mode: standalone)')?.matches) return true;
    if (window.matchMedia?.('(display-mode: fullscreen)')?.matches) return true;
    if (w.navigator.standalone === true) return true;
    if (typeof document !== 'undefined' && document.referrer.startsWith('android-app://')) return true;
  } catch {
    // ignore detection errors
  }
  return false;
}

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function readOfflineBankCache(
  key: BankCacheKey
): Promise<{ questions: Question[]; exams?: Exam[]; buildId: string } | null> {
  if (!isStandaloneAppRuntime()) return null;
  const db = await openOfflineDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const rec = req.result as StoredBankRecord | undefined;
        if (rec && Array.isArray(rec.questions) && rec.questions.length > 0) {
          resolve({
            questions: rec.questions,
            exams: rec.exams,
            buildId: rec.buildId || '',
          });
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function writeOfflineBankCache(
  key: BankCacheKey,
  questions: Question[],
  exams?: Exam[]
): Promise<void> {
  if (!isStandaloneAppRuntime()) return;
  const db = await openOfflineDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record: StoredBankRecord = {
        key,
        buildId: getBuildId(),
        savedAt: Date.now(),
        questions,
        ...(exams ? { exams } : {}),
      };
      store.put(record);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
