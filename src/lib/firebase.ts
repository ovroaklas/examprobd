import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  GoogleAuthProvider,
  linkWithCredential,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  collection,
  doc,
  getDoc,
  getDocs,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AdminEmailRecord,
  AppNotification,
  Exam,
  ExamAttempt,
  ExamSegment,
  JobCircular,
  JobCircularCategory,
  JobCircularKind,
  JobCircularPosition,
  JobSyncSource,
  NotificationActionRoute,
  NotificationCategory,
  Question,
  SiteSettings,
} from '../types';
import {
  isExamDirtyWithExternalRef,
  isQuestionDirtyWithExternalRef,
  sanitizeExamRecord,
  sanitizeQuestionRecord,
  stripExternalPlatformText,
} from '../utils/platformSanitizer';

export const AUTHORIZED_ADMIN_EMAIL = 'aklashossain1@gmail.com';
export const AUTHORIZED_ADMIN_EMAILS = [
  'aklashossain1@gmail.com',
  'jobexampro@muse.ai',
] as const;
export const MAX_CO_ADMINS = 1;
export const MAX_TOTAL_ADMINS = AUTHORIZED_ADMIN_EMAILS.length + MAX_CO_ADMINS;

export function isBuiltInAdminEmail(emailRaw?: string | null): boolean {
  const email = String(emailRaw || '').trim().toLowerCase();
  return (AUTHORIZED_ADMIN_EMAILS as readonly string[]).includes(email);
}

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const FIRESTORE_DB_ID =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-5b7f95ec-cf52-4329-8f45-445ac7c235e5';

function createFirestoreInstance() {
  if (typeof window !== 'undefined') {
    try {
      return initializeFirestore(
        app,
        {
          experimentalAutoDetectLongPolling: true,
          ignoreUndefinedProperties: true,
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
        },
        FIRESTORE_DB_ID
      );
    } catch {
      try {
        return initializeFirestore(
          app,
          {
            experimentalAutoDetectLongPolling: true,
            ignoreUndefinedProperties: true,
          },
          FIRESTORE_DB_ID
        );
      } catch {
        return getFirestore(app, FIRESTORE_DB_ID);
      }
    }
  }
  return getFirestore(app, FIRESTORE_DB_ID);
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatFriendlyFirestoreError(err: unknown, lang: 'bn' | 'en' = 'bn'): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  let inner = raw;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.error === 'string') inner = parsed.error;
  } catch {
    // plain string
  }
  const lower = inner.toLowerCase();
  if (lower.includes('quota exceeded')) {
    return lang === 'bn'
      ? 'Firebase ফ্রি দৈনিক কোটা পূর্ণ হয়েছে (আগামীকাল পুনরায় রিসেট হবে)।'
      : 'Firebase free tier daily quota exceeded. Resets tomorrow.';
  }
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return lang === 'bn'
      ? 'অনুমতি পাওয়া যায়নি। দয়া করে অনুমোদিত অ্যাডমিন Google অ্যাকাউন্টে সাইন-ইন করুন।'
      : 'Permission denied. Sign in with an authorized admin Google account.';
  }
  return inner || (lang === 'bn' ? 'ডাটাবেজ অপারেশন ব্যর্থ হয়েছে।' : 'Database operation failed.');
}

async function testConnection() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return;
  } catch (firstErr) {
    const firstMsg = firstErr instanceof Error ? firstErr.message : String(firstErr || '');
    if (!firstMsg.includes('the client is offline')) return;
  }

  // Retry once after initial browser/IndexedDB handshake settles
  await new Promise((r) => setTimeout(r, 2000));
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      try {
        const probeUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          firebaseConfig.projectId
        )}/databases/${encodeURIComponent(FIRESTORE_DB_ID)}/documents/test/connection?key=${encodeURIComponent(
          firebaseConfig.apiKey
        )}`;
        const res = await fetch(probeUrl);
        if (res.ok) return;
        if (res.status === 404) {
          const text = await res.text();
          if (text.includes('not found') && !text.includes('Database')) {
            return;
          }
        }
      } catch {
        // Network itself may be temporarily blocked or offline
        return;
      }
      console.error('Please check your Firebase configuration.');
    }
  }
}
if (typeof window !== 'undefined') {
  window.setTimeout(() => {
    void testConnection();
  }, 800);
} else {
  void testConnection();
}

export function isFirebaseAdminUser(user: User | null): boolean {
  return Boolean(
    user &&
      user.emailVerified === true &&
      user.email &&
      isBuiltInAdminEmail(user.email)
  );
}

export async function checkUserIsFirestoreAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (isFirebaseAdminUser(user)) return true;
  const emailLower = String(user.email || '').trim().toLowerCase();
  if (emailLower) {
    try {
      const emailSnap = await getDoc(doc(db, 'admin_emails', emailLower));
      if (emailSnap.exists()) return true;
    } catch {
      // ignore
    }
  }
  try {
    const uidSnap = await getDoc(doc(db, 'admins', user.uid));
    if (uidSnap.exists()) return true;
  } catch {
    // ignore
  }
  return false;
}

export async function signInWithGooglePopup(selectAccount = false): Promise<User> {
  const provider = new GoogleAuthProvider();
  if (selectAccount) {
    provider.setCustomParameters({ prompt: 'select_account' });
  }
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signInWithEmailPassword(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  return cred.user;
}

export async function registerWithEmailPassword(email: string, password: string): Promise<User> {
  const cred = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  try {
    await sendEmailVerification(cred.user);
  } catch {
    // caller can offer resend button
  }
  return cred.user;
}

export async function resendEmailVerificationLink(user: User): Promise<void> {
  await sendEmailVerification(user);
}

export async function reloadFirebaseUser(user: User): Promise<User> {
  await reload(user);
  const refreshed = auth.currentUser || user;
  await refreshed.getIdToken(true);
  return refreshed;
}

export async function sendPasswordResetForEmail(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim().toLowerCase());
}

const SECONDARY_AUTH_APP_NAME = 'admin-account-provisioner';

export async function provisionEmailPasswordAccountAsAdmin(
  emailRaw: string,
  password: string
): Promise<{ email: string; uid: string; verificationSent: boolean }> {
  const email = emailRaw.trim().toLowerCase();
  const secondaryApp =
    getApps().find((a) => a.name === SECONDARY_AUTH_APP_NAME) ||
    initializeApp(firebaseConfig, SECONDARY_AUTH_APP_NAME);
  const secondaryAuth = getAuth(secondaryApp);

  let verificationSent = false;
  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, email, password);
    try {
      await sendEmailVerification(cred.user);
      verificationSent = true;
    } catch {
      verificationSent = false;
    }
    return {
      email,
      uid: cred.user.uid,
      verificationSent,
    };
  } finally {
    await signOut(secondaryAuth).catch(() => {});
  }
}

export async function setOrUpdateCurrentUserPassword(
  user: User,
  newPassword: string
): Promise<'linked' | 'updated'> {
  const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
  if (hasPasswordProvider) {
    await updatePassword(user, newPassword);
    return 'updated';
  }
  if (!user.email) {
    throw new Error('এই অ্যাকাউন্টের সাথে কোনো ইমেইল যুক্ত নেই।');
  }
  const credential = EmailAuthProvider.credential(user.email, newPassword);
  await linkWithCredential(user, credential);
  return 'linked';
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export async function getFirebaseIdToken(forceRefresh = false): Promise<string | null> {
  if (!auth.currentUser) return null;
  return auth.currentUser.getIdToken(forceRefresh);
}

export function sanitizeDocId(raw: string | undefined, prefix = 'doc'): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_\-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  if (cleaned) return cleaned.slice(0, 128);
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}

export function truncStr(val: unknown, maxLen: number): string {
  return String(val == null ? '' : val)
    .trim()
    .slice(0, maxLen);
}

export function toFirestoreQuestionPayload(
  q: Question,
  authorUid: string,
  existingCreatedAt: unknown,
  isUpdate: boolean
) {
  const cleanQ = sanitizeQuestionRecord(q);
  const optA = truncStr(cleanQ.options?.A || '-', 600) || '-';
  const optB = truncStr(cleanQ.options?.B || '-', 600);
  const optC = truncStr(cleanQ.options?.C || '-', 600);
  const optD = truncStr(cleanQ.options?.D || '-', 600);
  const ans = ['A', 'B', 'C', 'D'].includes(cleanQ.correctAnswer) ? cleanQ.correctAnswer : 'A';
  const pubStatus = cleanQ.publicationStatus === 'draft' ? 'draft' : 'published';

  const payload: Record<string, unknown> = {
    id: sanitizeDocId(cleanQ.id, 'q'),
    segmentId: sanitizeDocId(cleanQ.segmentId || 'seg-other', 'seg'),
    question: truncStr(cleanQ.question, 2000) || '-',
    optA,
    optB,
    optC,
    optD,
    correctAnswer: ans,
    explanation: truncStr(cleanQ.explanation || '', 2000),
    hideExplanation: Boolean(cleanQ.hideExplanation),
    marksDistribution: truncStr(cleanQ.marksDistribution || '', 300),
    sourceName: truncStr(cleanQ.sourceName || '', 300),
    sourceUrl: truncStr(cleanQ.sourceUrl || '', 600),
    publicationStatus: pubStatus,
    isPreviousYear: Boolean(cleanQ.isPreviousYear),
    authorUid: String(authorUid || auth.currentUser?.uid || '').slice(0, 128),
    createdAt: isUpdate && existingCreatedAt ? existingCreatedAt : serverTimestamp(),
  };
  if (cleanQ.subject) payload.subject = truncStr(cleanQ.subject, 150);
  if (cleanQ.topic) payload.topic = truncStr(cleanQ.topic, 150);
  if (cleanQ.difficulty && ['easy', 'medium', 'hard'].includes(cleanQ.difficulty)) payload.difficulty = cleanQ.difficulty;
  if (cleanQ.examYear) payload.examYear = truncStr(cleanQ.examYear, 16);
  if (isUpdate) {
    payload.updatedAt = serverTimestamp();
  }
  return payload;
}

export function toFirestoreExamPayload(
  ex: Exam,
  authorUid: string,
  existingCreatedAt: unknown,
  isUpdate: boolean
) {
  const cleanEx = sanitizeExamRecord(ex);
  const qIds = (Array.isArray(cleanEx.questionIds) ? cleanEx.questionIds : [])
    .map((qid) => sanitizeDocId(qid, 'q'))
    .filter(Boolean)
    .slice(0, 500);
  if (!qIds.length) qIds.push('q-bcs-1');

  const tq = Math.max(1, Math.min(500, Number(cleanEx.totalQuestions) || qIds.length));
  const tm = Math.max(1, Math.min(1000, Number(cleanEx.totalMarks) || tq));
  const dur = Math.max(1, Math.min(600, Number(cleanEx.durationMinutes) || 60));
  const neg = Math.max(0, Math.min(10, Number(cleanEx.negativeMarkPerWrong) || 0));
  const pass = Math.max(0, Math.min(1000, Number(cleanEx.passingMarks) || 1));
  const maxAtt = Math.max(1, Math.min(100, Number(cleanEx.maxAttempts) || 10));
  const st = ['live', 'practice', 'upcoming', 'archived'].includes(cleanEx.status) ? cleanEx.status : 'live';

  const payload: Record<string, unknown> = {
    id: sanitizeDocId(cleanEx.id, 'exam'),
    titleBn: truncStr(cleanEx.titleBn || cleanEx.titleEn || 'মডেল টেস্ট', 300) || 'মডেল টেস্ট',
    titleEn: truncStr(cleanEx.titleEn || cleanEx.titleBn || 'Model Test', 300),
    segmentId: sanitizeDocId(cleanEx.segmentId || 'seg-other', 'seg'),
    questionIds: qIds,
    totalQuestions: tq,
    totalMarks: tm,
    marksDistribution: truncStr(cleanEx.marksDistribution || String(tm), 300),
    durationMinutes: dur,
    negativeMarkPerWrong: neg,
    passingMarks: pass,
    randomQuestionOrder: Boolean(cleanEx.randomQuestionOrder),
    randomOptionOrder: Boolean(cleanEx.randomOptionOrder),
    maxAttempts: maxAtt,
    status: st,
    featured: cleanEx.featured !== false,
    instructionsBn: truncStr(cleanEx.instructionsBn || '', 1500),
    instructionsEn: truncStr(cleanEx.instructionsEn || '', 1500),
    authorUid: String(authorUid || auth.currentUser?.uid || '').slice(0, 128),
    createdAt: isUpdate && existingCreatedAt ? existingCreatedAt : serverTimestamp(),
  };
  if (isUpdate) {
    payload.updatedAt = serverTimestamp();
  }
  return payload;
}

export function toFirestoreAttemptOrLeaderboardPayload(att: ExamAttempt, uid: string) {
  const tq = Math.max(1, Math.min(500, Math.round(Number(att.totalQuestions) || 1)));
  const cc = Math.max(0, Math.min(tq, Math.round(Number(att.correctCount) || 0)));
  const wc = Math.max(0, Math.min(tq - cc, Math.round(Number(att.wrongCount) || 0)));
  const uc = tq - cc - wc;
  const tm = Math.max(1, Math.min(1000, Number(att.totalMarks) || tq));
  const mo = Number(Math.max(0, Math.min(tm, Number(att.marksObtained) || 0)).toFixed(2));
  const acc = Math.max(0, Math.min(100, Math.round(Number(att.accuracyPercent) || 0)));
  const examStatus: Exam['status'] =
    att.examStatus && ['live', 'practice', 'upcoming', 'archived'].includes(att.examStatus)
      ? att.examStatus
      : 'practice';

  return {
    id: sanitizeDocId(att.id, 'att'),
    uid: String(uid || '').slice(0, 128),
    studentName: truncStr(att.studentName || auth.currentUser?.displayName || 'শিক্ষার্থী', 120) || 'শিক্ষার্থী',
    examId: sanitizeDocId(att.examId, 'exam'),
    examTitle: truncStr(att.examTitle || 'মডেল টেস্ট', 300) || 'মডেল টেস্ট',
    segmentId: sanitizeDocId(att.segmentId || 'seg-other', 'seg'),
    examStatus,
    totalQuestions: tq,
    correctCount: cc,
    wrongCount: wc,
    unansweredCount: uc,
    totalMarks: tm,
    marksObtained: mo,
    accuracyPercent: acc,
    passed: Boolean(att.passed),
    submittedAt: serverTimestamp(),
  };
}

export function isAttemptFromLiveExam(
  att: Pick<ExamAttempt, 'examId' | 'examStatus'>,
  examStatusById?: Map<string, Exam['status']>
): boolean {
  const knownStatus = examStatusById?.get(att.examId);
  if (knownStatus !== undefined) return knownStatus === 'live';
  if (att.examStatus !== undefined) return att.examStatus === 'live';
  return (
    /^exam-(bcs|primary|ntrca|bank|railway|govt|ministry|defence|previous|other)-mt-01$/.test(att.examId) ||
    att.examId === 'exam-bcs-live-1' ||
    att.examId === 'exam-primary-live-1'
  );
}

export function hydrateFirestoreQuestion(d: Record<string, unknown>): Question {
  const ts = d.createdAt as Timestamp | string | undefined;
  const createdIso =
    ts && typeof ts === 'object' && typeof ts.toDate === 'function'
      ? ts.toDate().toISOString()
      : typeof ts === 'string'
        ? ts
        : new Date().toISOString();
  const opts = {
    A: String(d.optA || '-'),
    B: String(d.optB || '-'),
    C: String(d.optC || '-'),
    D: String(d.optD || '-'),
  };
  const qText = String(d.question || '');
  const raw: Question = {
    id: String(d.id || ''),
    segmentId: String(d.segmentId || 'seg-other'),
    question: qText,
    options: opts,
    correctAnswer: (['A', 'B', 'C', 'D'].includes(String(d.correctAnswer)) ? d.correctAnswer : 'A') as Question['correctAnswer'],
    explanation: String(d.explanation || ''),
    hideExplanation: Boolean(d.hideExplanation),
    marksDistribution: String(d.marksDistribution || ''),
    sourceName: String(d.sourceName || ''),
    sourceUrl: String(d.sourceUrl || ''),
    subject: d.subject ? String(d.subject) : undefined,
    topic: d.topic ? String(d.topic) : undefined,
    difficulty: d.difficulty as Question['difficulty'],
    publicationStatus: d.publicationStatus === 'draft' ? 'draft' : 'published',
    isPreviousYear: Boolean(d.isPreviousYear),
    examYear: d.examYear ? String(d.examYear) : undefined,
    createdAt: createdIso,
    fromFirestore: true,
    _fbAuthorUid: String(d.authorUid || ''),
    _fbCreatedAt: d.createdAt || null,
  };
  const dirty = isQuestionDirtyWithExternalRef(raw);
  const clean = sanitizeQuestionRecord(raw);
  const cleanQText = clean.question;
  const cleanOpts = clean.options;
  return {
    ...clean,
    googleSearchUrl: `https://www.google.com/search?q=${encodeURIComponent(`${cleanQText} ${cleanOpts.A} ${cleanOpts.B}`.trim())}`,
    _hasDirtyExternalRef: dirty,
  };
}

export function hydrateFirestoreExam(d: Record<string, unknown>): Exam {
  const qIds = Array.isArray(d.questionIds) ? (d.questionIds as string[]) : [];
  const raw: Exam = {
    id: String(d.id || ''),
    titleBn: String(d.titleBn || d.titleEn || ''),
    titleEn: String(d.titleEn || d.titleBn || ''),
    segmentId: String(d.segmentId || 'seg-other'),
    questionIds: qIds,
    totalQuestions: Number(d.totalQuestions) || qIds.length || 1,
    totalMarks: Number(d.totalMarks) || 1,
    marksDistribution: String(d.marksDistribution || String(d.totalMarks || 1)),
    durationMinutes: Number(d.durationMinutes) || 60,
    negativeMarkPerWrong: Number(d.negativeMarkPerWrong) || 0,
    passingMarks: Number(d.passingMarks) || 1,
    randomQuestionOrder: Boolean(d.randomQuestionOrder),
    randomOptionOrder: Boolean(d.randomOptionOrder),
    maxAttempts: Number(d.maxAttempts) || 10,
    status: (['live', 'practice', 'upcoming', 'archived'].includes(String(d.status)) ? d.status : 'live') as Exam['status'],
    featured: d.featured !== false,
    instructionsBn: String(d.instructionsBn || ''),
    instructionsEn: String(d.instructionsEn || ''),
    fromFirestore: true,
    _fbAuthorUid: String(d.authorUid || ''),
    _fbCreatedAt: d.createdAt || null,
  };
  const dirty = isExamDirtyWithExternalRef(raw);
  return {
    ...sanitizeExamRecord(raw),
    _hasDirtyExternalRef: dirty,
  };
}

export function hydrateFirestoreAttempt(d: Record<string, unknown>): ExamAttempt {
  const ts = d.submittedAt as Timestamp | string | undefined;
  const subIso =
    ts && typeof ts === 'object' && typeof ts.toDate === 'function'
      ? ts.toDate().toISOString()
      : typeof ts === 'string'
        ? ts
        : new Date().toISOString();
  return {
    id: String(d.id || ''),
    uid: String(d.uid || ''),
    examId: String(d.examId || ''),
    examTitle: String(d.examTitle || ''),
    segmentId: String(d.segmentId || 'seg-other'),
    examStatus: (['live', 'practice', 'upcoming', 'archived'].includes(String(d.examStatus))
      ? d.examStatus
      : undefined) as Exam['status'] | undefined,
    studentName: String(d.studentName || 'শিক্ষার্থী'),
    submittedAt: subIso,
    totalQuestions: Number(d.totalQuestions) || 1,
    correctCount: Number(d.correctCount) || 0,
    wrongCount: Number(d.wrongCount) || 0,
    unansweredCount: Number(d.unansweredCount) || 0,
    totalMarks: Number(d.totalMarks) || 1,
    marksObtained: Number(d.marksObtained) || 0,
    accuracyPercent: Number(d.accuracyPercent) || 0,
    passed: Boolean(d.passed),
    cloudSynced: true,
  };
}

export interface BatchOp {
  type: 'set' | 'update' | 'delete';
  path: string;
  data?: Record<string, unknown>;
}

export async function commitBatchOps(ops: BatchOp[]): Promise<void> {
  if (!ops.length) return;
  const chunkSize = 400;
  for (let i = 0; i < ops.length; i += chunkSize) {
    const batch = writeBatch(db);
    const slice = ops.slice(i, i + chunkSize);
    for (const op of slice) {
      const ref = doc(db, op.path);
      if (op.type === 'set' && op.data) batch.set(ref, op.data);
      else if (op.type === 'update' && op.data) batch.update(ref, op.data);
      else if (op.type === 'delete') batch.delete(ref);
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, slice[0]?.path || 'batch');
    }
  }
}

export async function syncUserProfileDoc(
  user: User,
  profileData: {
    name: string;
    targetSegmentId: string;
    bookmarkedIds: string[];
    studiedIds: string[];
    preferredLanguage: 'bn' | 'en';
  }
) {
  if (!user.emailVerified) return;
  const path = `users/${user.uid}`;
  const uRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(uRef);
    const cleanName = truncStr(profileData.name || user.displayName || 'শিক্ষার্থী', 120) || 'শিক্ষার্থী';
    const cleanSeg = sanitizeDocId(profileData.targetSegmentId || 'seg-bcs', 'seg');
    const cleanBookmarks = profileData.bookmarkedIds.map((id) => sanitizeDocId(id, 'q')).slice(0, 500);
    const cleanStudied = profileData.studiedIds.map((id) => sanitizeDocId(id, 'q')).slice(0, 1000);

    if (!snap.exists()) {
      const docPayload: Record<string, unknown> = {
        uid: user.uid,
        displayName: cleanName,
        role: 'Student',
        targetSegmentId: cleanSeg,
        bookmarkedIds: cleanBookmarks,
        studiedIds: cleanStudied,
        preferredLanguage: profileData.preferredLanguage,
        createdAt: serverTimestamp(),
      };
      if (user.email) docPayload.email = truncStr(user.email, 200);
      if (user.photoURL) docPayload.photoURL = truncStr(user.photoURL, 600);
      await setDoc(uRef, docPayload);
    } else {
      const updatePayload: Record<string, unknown> = {
        displayName: cleanName,
        targetSegmentId: cleanSeg,
        bookmarkedIds: cleanBookmarks,
        studiedIds: cleanStudied,
        preferredLanguage: profileData.preferredLanguage,
        updatedAt: serverTimestamp(),
      };
      if (user.email) updatePayload.email = truncStr(user.email, 200);
      if (user.photoURL) updatePayload.photoURL = truncStr(user.photoURL, 600);
      await updateDoc(uRef, updatePayload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveAttemptAndLeaderboardToFirestore(att: ExamAttempt, user: User) {
  if (!user.emailVerified) return;
  const attId = sanitizeDocId(att.id, 'att');
  const payload = toFirestoreAttemptOrLeaderboardPayload(att, user.uid);
  const isLive = payload.examStatus === 'live';
  const batch = writeBatch(db);
  batch.set(doc(db, 'attempts', attId), payload);
  if (isLive) {
    batch.set(doc(db, 'leaderboards', attId), payload);
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `attempts/${attId}`);
  }
}

export async function deleteQuestionDoc(questionId: string) {
  const path = `questions/${questionId}`;
  try {
    await deleteDoc(doc(db, 'questions', questionId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function seedDefaultsToFirestore(
  user: User,
  segments: ExamSegment[],
  questions: Question[],
  exams: Exam[]
) {
  const ops: BatchOp[] = [];
  for (const s of segments) {
    ops.push({
      type: 'set',
      path: `segments/${sanitizeDocId(s.id, 'seg')}`,
      data: {
        id: sanitizeDocId(s.id, 'seg'),
        slug: truncStr(s.slug || s.id, 160),
        nameBn: truncStr(s.nameBn, 200),
        nameEn: truncStr(s.nameEn, 200),
        descriptionBn: truncStr(s.descriptionBn || '', 1000),
        descriptionEn: truncStr(s.descriptionEn || '', 1000),
        icon: truncStr(s.icon || 'BookOpen', 64),
        color: truncStr(s.color || 'indigo', 32),
        order: Number(s.order) || 1,
        enabled: s.enabled !== false,
        defaultDurationMinutes: Number(s.defaultDurationMinutes) || 60,
        defaultNegativeMark: Number(s.defaultNegativeMark) || 0.25,
        defaultPassMarks: Number(s.defaultPassMarks) || 40,
        updatedAt: serverTimestamp(),
      },
    });
  }
  for (const q of questions) {
    ops.push({
      type: 'set',
      path: `questions/${sanitizeDocId(q.id, 'q')}`,
      data: toFirestoreQuestionPayload(q, user.uid, null, false),
    });
  }
  for (const ex of exams) {
    ops.push({
      type: 'set',
      path: `exams/${sanitizeDocId(ex.id, 'exam')}`,
      data: toFirestoreExamPayload(ex, user.uid, null, false),
    });
  }
  await commitBatchOps(ops);
}

export async function saveSiteSettingsToFirestore(settings: SiteSettings) {
  const path = 'settings/site';
  const payload = {
    siteName: truncStr(stripExternalPlatformText(settings.siteName) || 'JOB EXAM PRO', 120) || 'JOB EXAM PRO',
    taglineBn: truncStr(stripExternalPlatformText(settings.taglineBn || ''), 300),
    taglineEn: truncStr(stripExternalPlatformText(settings.taglineEn || ''), 300),
    contactEmail: truncStr(settings.contactEmail || '', 200),
    aboutBn: truncStr(stripExternalPlatformText(settings.aboutBn || ''), 2000),
    aboutEn: truncStr(stripExternalPlatformText(settings.aboutEn || ''), 2000),
    helpBn: truncStr(stripExternalPlatformText(settings.helpBn || ''), 2000),
    helpEn: truncStr(stripExternalPlatformText(settings.helpEn || ''), 2000),
    defaultLanguage: settings.defaultLanguage === 'en' ? 'en' : 'bn',
    apkDownloadUrl: truncStr(settings.apkDownloadUrl || '', 1000),
    apkVersion: truncStr(settings.apkVersion || '', 40),
    apkSizeLabel: truncStr(settings.apkSizeLabel || '', 40),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'settings', 'site'), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function normalizeAdminEmail(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

export function isValidAdminEmailFormat(email: string): boolean {
  return (
    email.length >= 5 &&
    email.length <= 200 &&
    /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/.test(email)
  );
}

export function hydrateFirestoreAdminEmail(d: Record<string, unknown>): AdminEmailRecord {
  const ts = d.createdAt as Timestamp | string | undefined;
  const createdIso =
    ts && typeof ts === 'object' && typeof ts.toDate === 'function'
      ? ts.toDate().toISOString()
      : typeof ts === 'string'
        ? ts
        : new Date().toISOString();
  return {
    email: String(d.email || ''),
    displayName: String(d.displayName || ''),
    addedByUid: String(d.addedByUid || ''),
    addedByEmail: String(d.addedByEmail || ''),
    createdAt: createdIso,
  };
}

export async function addAdminEmailDoc(emailRaw: string, displayNameRaw: string, actor: User) {
  const email = normalizeAdminEmail(emailRaw);
  if (!isValidAdminEmailFormat(email)) {
    throw new Error('সঠিক ইমেইল ঠিকানা দিন।');
  }
  if (isBuiltInAdminEmail(email)) {
    throw new Error('এই ইমেইলটি আগে থেকেই স্থায়ী অ্যাডমিন হিসেবে যুক্ত রয়েছে।');
  }

  const existingSnap = await getDocs(collection(db, 'admin_emails'));
  const coAdminDocs = existingSnap.docs.filter(
    (d) => !isBuiltInAdminEmail(d.id)
  );
  if (coAdminDocs.some((d) => normalizeAdminEmail(d.id) === email)) {
    throw new Error('এই ইমেইলটি ইতিমধ্যে অ্যাডমিন তালিকায় রয়েছে।');
  }
  if (coAdminDocs.length >= MAX_CO_ADMINS) {
    throw new Error(
      `সর্বোচ্চ ${MAX_TOTAL_ADMINS} জন অ্যাডমিন অনুমোদিত (${AUTHORIZED_ADMIN_EMAILS.length} জন স্থায়ী ও ${MAX_CO_ADMINS} জন সহকারী)। নতুন অ্যাডমিন যুক্ত করতে হলে আগের সহকারী অ্যাডমিনকে আগে সরান।`
    );
  }

  const slotRef = doc(db, 'admin_slots', 'secondary');
  try {
    const slotSnap = await getDoc(slotRef);
    if (slotSnap.exists()) {
      await deleteDoc(slotRef);
    }
  } catch {
    // If slot cannot be deleted because a live co-admin doc exists, batch commit below will enforce the rule
  }

  const cleanName = truncStr(displayNameRaw || email.split('@')[0] || 'Admin', 120) || 'Admin';
  const path = `admin_emails/${email}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'admin_emails', email), {
      email,
      displayName: cleanName,
      addedByUid: String(actor.uid).slice(0, 128),
      addedByEmail: normalizeAdminEmail(actor.email || AUTHORIZED_ADMIN_EMAIL).slice(0, 200),
      createdAt: serverTimestamp(),
    });
    batch.set(slotRef, {
      email,
      displayName: cleanName,
      assignedByUid: String(actor.uid).slice(0, 128),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function removeAdminEmailDoc(emailRaw: string) {
  const email = normalizeAdminEmail(emailRaw);
  if (!email || isBuiltInAdminEmail(email)) {
    throw new Error('স্থায়ী অ্যাডমিনকে সরানো যাবে না।');
  }
  const path = `admin_emails/${email}`;
  const slotRef = doc(db, 'admin_slots', 'secondary');
  try {
    const slotSnap = await getDoc(slotRef);
    const batch = writeBatch(db);
    batch.delete(doc(db, 'admin_emails', email));
    if (slotSnap.exists() && normalizeAdminEmail(String(slotSnap.data()?.email || '')) === email) {
      batch.delete(slotRef);
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

const VALID_NOTIFICATION_CATEGORIES: NotificationCategory[] = ['exam', 'question', 'announcement', 'update'];
const VALID_NOTIFICATION_ROUTES: NotificationActionRoute[] = [
  '',
  'home',
  'segments',
  'live_exams',
  'latest_questions',
  'previous_year',
  'job_circulars',
  'exam',
  'reading',
  'leaderboard',
];

export function hydrateFirestoreNotification(d: Record<string, unknown>): AppNotification {
  const ts = d.createdAt as Timestamp | string | undefined;
  const createdIso =
    ts && typeof ts === 'object' && typeof ts.toDate === 'function'
      ? ts.toDate().toISOString()
      : typeof ts === 'string'
        ? ts
        : new Date().toISOString();
  const uts = d.updatedAt as Timestamp | string | undefined;
  const updatedIso =
    uts && typeof uts === 'object' && typeof uts.toDate === 'function'
      ? uts.toDate().toISOString()
      : typeof uts === 'string'
        ? uts
        : undefined;
  const rawCat = String(d.category || 'announcement') as NotificationCategory;
  const category = VALID_NOTIFICATION_CATEGORIES.includes(rawCat) ? rawCat : 'announcement';
  const rawRoute = String(d.actionRoute || '') as NotificationActionRoute;
  const actionRoute = VALID_NOTIFICATION_ROUTES.includes(rawRoute) ? rawRoute : '';
  return {
    id: String(d.id || ''),
    title: String(d.title || ''),
    message: String(d.message || ''),
    category,
    targetSegmentId: String(d.targetSegmentId || 'all'),
    actionRoute,
    active: d.active !== false,
    authorUid: String(d.authorUid || ''),
    authorName: String(d.authorName || 'Admin'),
    createdAt: createdIso,
    updatedAt: updatedIso,
  };
}

export async function createNotificationDoc(
  input: {
    title: string;
    message: string;
    category: NotificationCategory;
    targetSegmentId: string;
    actionRoute: NotificationActionRoute;
  },
  actor: User
): Promise<string> {
  const notifId = sanitizeDocId(`notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`, 'notif');
  const title = truncStr(stripExternalPlatformText(input.title), 160);
  const message = truncStr(stripExternalPlatformText(input.message), 1000);
  if (!title || !message) {
    throw new Error('শিরোনাম ও বার্তা পূরণ করুন।');
  }
  const category = VALID_NOTIFICATION_CATEGORIES.includes(input.category) ? input.category : 'announcement';
  const targetSegmentId = sanitizeDocId(input.targetSegmentId || 'all', 'seg') || 'all';
  const actionRoute = VALID_NOTIFICATION_ROUTES.includes(input.actionRoute) ? input.actionRoute : '';
  const authorName = truncStr(actor.displayName || 'Admin', 120) || 'Admin';
  const path = `notifications/${notifId}`;
  try {
    await setDoc(doc(db, 'notifications', notifId), {
      id: notifId,
      title,
      message,
      category,
      targetSegmentId,
      actionRoute,
      active: true,
      authorUid: String(actor.uid).slice(0, 128),
      authorName,
      createdAt: serverTimestamp(),
    });
    return notifId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function setNotificationActiveDoc(notifId: string, active: boolean): Promise<void> {
  const cleanId = sanitizeDocId(notifId, 'notif');
  const path = `notifications/${cleanId}`;
  try {
    await updateDoc(doc(db, 'notifications', cleanId), {
      active: Boolean(active),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteNotificationDoc(notifId: string): Promise<void> {
  const cleanId = sanitizeDocId(notifId, 'notif');
  const path = `notifications/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'notifications', cleanId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

const VALID_JOB_CIRCULAR_CATEGORIES: JobCircularCategory[] = [
  'bcs_psc',
  'govt',
  'bank',
  'teacher',
  'defence',
  'railway',
  'other',
];

const VALID_JOB_CIRCULAR_KINDS: JobCircularKind[] = ['govt', 'private', 'admit_card', 'notice'];

function sanitizeCircularHttpUrl(raw: unknown): string {
  const trimmed = truncStr(raw || '', 600);
  if (!trimmed) return '';
  if (/^https?:\/\/.+/i.test(trimmed)) return trimmed;
  throw new Error('লিংক অবশ্যই http:// বা https:// দিয়ে শুরু হতে হবে।');
}

function sanitizeCircularPositions(raw: unknown): JobCircularPosition[] {
  if (!Array.isArray(raw)) return [];
  const out: JobCircularPosition[] = [];
  for (const item of raw.slice(0, 60)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const postName = truncStr(stripExternalPlatformText(String(rec.postName || '')), 200);
    if (!postName) continue;
    const entry: JobCircularPosition = {
      postName,
      vacancies: truncStr(String(rec.vacancies || ''), 80),
      qualification: truncStr(stripExternalPlatformText(String(rec.qualification || '')), 500),
      applicationFee: truncStr(String(rec.applicationFee || ''), 160),
    };
    const salaryGrade = truncStr(String(rec.salaryGrade || ''), 120);
    if (salaryGrade) entry.salaryGrade = salaryGrade;
    const rawApply = truncStr(String(rec.applyUrl || ''), 600);
    if (rawApply && /^https?:\/\/.+/i.test(rawApply)) {
      entry.applyUrl = rawApply;
    }
    out.push(entry);
  }
  return out;
}

export function hydrateFirestoreJobCircular(d: Record<string, unknown>): JobCircular {
  const ts = d.createdAt as Timestamp | string | undefined;
  const createdIso =
    ts && typeof ts === 'object' && typeof ts.toDate === 'function'
      ? ts.toDate().toISOString()
      : typeof ts === 'string'
        ? ts
        : new Date().toISOString();
  const uts = d.updatedAt as Timestamp | string | undefined;
  const updatedIso =
    uts && typeof uts === 'object' && typeof uts.toDate === 'function'
      ? uts.toDate().toISOString()
      : typeof uts === 'string'
        ? uts
        : undefined;
  const rawCat = String(d.category || 'govt') as JobCircularCategory;
  const category = VALID_JOB_CIRCULAR_CATEGORIES.includes(rawCat) ? rawCat : 'other';
  const rawKind = String(d.circularKind || 'govt') as JobCircularKind;
  const circularKind = VALID_JOB_CIRCULAR_KINDS.includes(rawKind) ? rawKind : 'govt';
  const positions = sanitizeCircularPositions(d.positions);
  return {
    id: String(d.id || ''),
    title: String(d.title || ''),
    organization: String(d.organization || ''),
    category,
    circularKind,
    vacancies: String(d.vacancies || ''),
    qualification: String(d.qualification || ''),
    salaryGrade: String(d.salaryGrade || ''),
    applicationFee: String(d.applicationFee || ''),
    startDate: String(d.startDate || ''),
    deadline: String(d.deadline || ''),
    applyUrl: String(d.applyUrl || ''),
    sourceUrl: String(d.sourceUrl || ''),
    sourceName: String(d.sourceName || ''),
    noticePdfUrl: d.noticePdfUrl ? String(d.noticePdfUrl) : undefined,
    positions: positions.length > 0 ? positions : undefined,
    syncSourceId: d.syncSourceId ? String(d.syncSourceId) : undefined,
    summary: String(d.summary || ''),
    featured: Boolean(d.featured),
    active: d.active !== false,
    authorUid: String(d.authorUid || ''),
    authorName: String(d.authorName || 'Admin'),
    createdAt: createdIso,
    updatedAt: updatedIso,
  };
}

export interface JobCircularInput {
  title: string;
  organization: string;
  category: JobCircularCategory;
  circularKind?: JobCircularKind;
  vacancies?: string;
  qualification?: string;
  salaryGrade?: string;
  applicationFee?: string;
  startDate?: string;
  deadline: string;
  applyUrl?: string;
  sourceUrl?: string;
  sourceName?: string;
  noticePdfUrl?: string;
  positions?: JobCircularPosition[];
  syncSourceId?: string;
  summary?: string;
  featured?: boolean;
  active?: boolean;
}

export async function createJobCircularDoc(
  input: JobCircularInput,
  actor: User,
  customId?: string
): Promise<string> {
  const circularId = sanitizeDocId(
    customId || `circ-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    'circ'
  );
  const title = truncStr(stripExternalPlatformText(input.title), 220);
  const organization = truncStr(stripExternalPlatformText(input.organization), 200);
  const deadline = truncStr(input.deadline, 32);
  if (!title || !organization || !deadline) {
    throw new Error('শিরোনাম, প্রতিষ্ঠানের নাম এবং আবেদনের শেষ তারিখ পূরণ করুন।');
  }
  const category = VALID_JOB_CIRCULAR_CATEGORIES.includes(input.category) ? input.category : 'govt';
  const circularKind =
    input.circularKind && VALID_JOB_CIRCULAR_KINDS.includes(input.circularKind) ? input.circularKind : 'govt';
  const applyUrl = sanitizeCircularHttpUrl(input.applyUrl);
  const sourceUrl = sanitizeCircularHttpUrl(input.sourceUrl);
  const noticePdfUrl = sanitizeCircularHttpUrl(input.noticePdfUrl);
  const positions = sanitizeCircularPositions(input.positions);
  const authorName = truncStr(actor.displayName || 'Admin', 120) || 'Admin';
  const path = `job_circulars/${circularId}`;
  const payload: Record<string, unknown> = {
    id: circularId,
    title,
    organization,
    category,
    circularKind,
    vacancies: truncStr(input.vacancies || '', 80),
    qualification: truncStr(stripExternalPlatformText(input.qualification || ''), 400),
    salaryGrade: truncStr(input.salaryGrade || '', 120),
    applicationFee: truncStr(input.applicationFee || '', 120),
    startDate: truncStr(input.startDate || '', 32),
    deadline,
    applyUrl,
    sourceUrl,
    sourceName: truncStr(stripExternalPlatformText(input.sourceName || 'Alljobs (Teletalk)'), 160),
    noticePdfUrl,
    positions,
    summary: truncStr(stripExternalPlatformText(input.summary || ''), 2500),
    featured: Boolean(input.featured),
    active: input.active !== false,
    authorUid: String(actor.uid).slice(0, 128),
    authorName,
    createdAt: serverTimestamp(),
  };
  if (input.syncSourceId) {
    payload.syncSourceId = sanitizeDocId(input.syncSourceId, 'src');
  }
  try {
    await setDoc(doc(db, 'job_circulars', circularId), payload);
    return circularId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateJobCircularDoc(circularId: string, input: JobCircularInput): Promise<void> {
  const cleanId = sanitizeDocId(circularId, 'circ');
  const title = truncStr(stripExternalPlatformText(input.title), 220);
  const organization = truncStr(stripExternalPlatformText(input.organization), 200);
  const deadline = truncStr(input.deadline, 32);
  if (!title || !organization || !deadline) {
    throw new Error('শিরোনাম, প্রতিষ্ঠানের নাম এবং আবেদনের শেষ তারিখ পূরণ করুন।');
  }
  const category = VALID_JOB_CIRCULAR_CATEGORIES.includes(input.category) ? input.category : 'govt';
  const circularKind =
    input.circularKind && VALID_JOB_CIRCULAR_KINDS.includes(input.circularKind) ? input.circularKind : 'govt';
  const applyUrl = sanitizeCircularHttpUrl(input.applyUrl);
  const sourceUrl = sanitizeCircularHttpUrl(input.sourceUrl);
  const noticePdfUrl = sanitizeCircularHttpUrl(input.noticePdfUrl);
  const positions = sanitizeCircularPositions(input.positions);
  const path = `job_circulars/${cleanId}`;
  const payload: Record<string, unknown> = {
    title,
    organization,
    category,
    circularKind,
    vacancies: truncStr(input.vacancies || '', 80),
    qualification: truncStr(stripExternalPlatformText(input.qualification || ''), 400),
    salaryGrade: truncStr(input.salaryGrade || '', 120),
    applicationFee: truncStr(input.applicationFee || '', 120),
    startDate: truncStr(input.startDate || '', 32),
    deadline,
    applyUrl,
    sourceUrl,
    sourceName: truncStr(stripExternalPlatformText(input.sourceName || 'Alljobs (Teletalk)'), 160),
    noticePdfUrl,
    positions,
    summary: truncStr(stripExternalPlatformText(input.summary || ''), 2500),
    featured: Boolean(input.featured),
    active: input.active !== false,
    updatedAt: serverTimestamp(),
  };
  if (input.syncSourceId) {
    payload.syncSourceId = sanitizeDocId(input.syncSourceId, 'src');
  }
  try {
    await updateDoc(doc(db, 'job_circulars', cleanId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function setJobCircularActiveDoc(circularId: string, active: boolean): Promise<void> {
  const cleanId = sanitizeDocId(circularId, 'circ');
  const path = `job_circulars/${cleanId}`;
  try {
    await updateDoc(doc(db, 'job_circulars', cleanId), {
      active: Boolean(active),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteJobCircularDoc(circularId: string): Promise<void> {
  const cleanId = sanitizeDocId(circularId, 'circ');
  const path = `job_circulars/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'job_circulars', cleanId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteExpiredJobCircularsBatch(circularIds: string[]): Promise<number> {
  const uniqueIds = Array.from(
    new Set(circularIds.map((id) => sanitizeDocId(id, 'circ')).filter(Boolean))
  );
  if (!uniqueIds.length) return 0;
  const ops: BatchOp[] = uniqueIds.map((id) => ({
    type: 'delete',
    path: `job_circulars/${id}`,
  }));
  await commitBatchOps(ops);
  return ops.length;
}

export async function publishNewSyncedCircularsBatch(
  items: JobCircular[],
  existingCloudIds: Set<string>,
  actor: User
): Promise<number> {
  const authorName = truncStr(actor.displayName || 'Admin', 120) || 'Admin';
  const ops: BatchOp[] = [];
  for (const item of items.slice(0, 60)) {
    const cleanId = sanitizeDocId(item.id, 'sync');
    if (existingCloudIds.has(cleanId)) continue;
    const title = truncStr(stripExternalPlatformText(item.title), 220);
    const organization = truncStr(stripExternalPlatformText(item.organization), 200);
    const deadline = truncStr(item.deadline || '2026-12-31', 32);
    if (!title || !organization || !deadline) continue;
    const category = VALID_JOB_CIRCULAR_CATEGORIES.includes(item.category) ? item.category : 'govt';
    const circularKind =
      item.circularKind && VALID_JOB_CIRCULAR_KINDS.includes(item.circularKind) ? item.circularKind : 'govt';

    let applyUrl = '';
    let sourceUrl = '';
    try {
      applyUrl = sanitizeCircularHttpUrl(item.applyUrl);
    } catch {
      applyUrl = '';
    }
    try {
      sourceUrl = sanitizeCircularHttpUrl(item.sourceUrl);
    } catch {
      sourceUrl = '';
    }

    let noticePdfUrl = '';
    try {
      noticePdfUrl = sanitizeCircularHttpUrl(item.noticePdfUrl);
    } catch {
      noticePdfUrl = '';
    }
    const positions = sanitizeCircularPositions(item.positions);

    const data: Record<string, unknown> = {
      id: cleanId,
      title,
      organization,
      category,
      circularKind,
      vacancies: truncStr(item.vacancies || '', 80),
      qualification: truncStr(stripExternalPlatformText(item.qualification || ''), 400),
      salaryGrade: truncStr(item.salaryGrade || '', 120),
      applicationFee: truncStr(item.applicationFee || '', 120),
      startDate: truncStr(item.startDate || '', 32),
      deadline,
      applyUrl,
      sourceUrl,
      sourceName: truncStr(stripExternalPlatformText(item.sourceName || 'Auto Sync'), 160),
      noticePdfUrl,
      positions,
      summary: truncStr(stripExternalPlatformText(item.summary || ''), 2500),
      featured: Boolean(item.featured),
      active: true,
      authorUid: String(actor.uid).slice(0, 128),
      authorName,
      createdAt: serverTimestamp(),
    };
    if (item.syncSourceId) {
      data.syncSourceId = sanitizeDocId(item.syncSourceId, 'src');
    }
    ops.push({
      type: 'set',
      path: `job_circulars/${cleanId}`,
      data,
    });
  }

  if (ops.length > 0) {
    await commitBatchOps(ops);
  }
  return ops.length;
}

export function hydrateFirestoreJobSyncSource(d: Record<string, unknown>): JobSyncSource {
  const ts = d.createdAt as Timestamp | string | undefined;
  const createdIso =
    ts && typeof ts === 'object' && typeof ts.toDate === 'function'
      ? ts.toDate().toISOString()
      : typeof ts === 'string'
        ? ts
        : new Date().toISOString();
  const uts = d.updatedAt as Timestamp | string | undefined;
  const updatedIso =
    uts && typeof uts === 'object' && typeof uts.toDate === 'function'
      ? uts.toDate().toISOString()
      : typeof uts === 'string'
        ? uts
        : undefined;
  const rawKind = String(d.defaultKind || 'govt') as JobCircularKind;
  const rawCat = String(d.defaultCategory || 'govt') as JobCircularCategory;
  return {
    id: String(d.id || ''),
    name: String(d.name || ''),
    url: String(d.url || ''),
    defaultKind: VALID_JOB_CIRCULAR_KINDS.includes(rawKind) ? rawKind : 'govt',
    defaultCategory: VALID_JOB_CIRCULAR_CATEGORIES.includes(rawCat) ? rawCat : 'govt',
    enabled: d.enabled !== false,
    isBuiltIn: Boolean(d.isBuiltIn),
    lastSyncedAt: d.lastSyncedAt ? String(d.lastSyncedAt) : undefined,
    lastSyncedCount: typeof d.lastSyncedCount === 'number' ? d.lastSyncedCount : undefined,
    lastError: d.lastError ? String(d.lastError) : undefined,
    authorUid: String(d.authorUid || ''),
    createdAt: createdIso,
    updatedAt: updatedIso,
  };
}

export interface JobSyncSourceInput {
  name: string;
  url: string;
  defaultKind: JobCircularKind;
  defaultCategory: JobCircularCategory;
  enabled?: boolean;
  isBuiltIn?: boolean;
}

export async function createJobSyncSourceDoc(
  input: JobSyncSourceInput,
  actor: User,
  customId?: string
): Promise<string> {
  const sourceId = sanitizeDocId(
    customId || `src-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    'src'
  );
  const name = truncStr(stripExternalPlatformText(input.name), 160);
  const url = sanitizeCircularHttpUrl(input.url);
  if (!name || !url) {
    throw new Error('সাইটের নাম ও সঠিক https:// বা http:// লিংক দিন।');
  }
  const defaultKind = VALID_JOB_CIRCULAR_KINDS.includes(input.defaultKind) ? input.defaultKind : 'govt';
  const defaultCategory = VALID_JOB_CIRCULAR_CATEGORIES.includes(input.defaultCategory)
    ? input.defaultCategory
    : 'govt';
  const path = `job_sync_sources/${sourceId}`;
  try {
    await setDoc(doc(db, 'job_sync_sources', sourceId), {
      id: sourceId,
      name,
      url,
      defaultKind,
      defaultCategory,
      enabled: input.enabled !== false,
      isBuiltIn: Boolean(input.isBuiltIn),
      authorUid: String(actor.uid).slice(0, 128),
      createdAt: serverTimestamp(),
    });
    return sourceId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateJobSyncSourceDoc(
  sourceId: string,
  patch: Partial<
    JobSyncSourceInput & {
      lastSyncedAt?: string;
      lastSyncedCount?: number;
      lastError?: string;
    }
  >
): Promise<void> {
  const cleanId = sanitizeDocId(sourceId, 'src');
  const path = `job_sync_sources/${cleanId}`;
  const data: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.name !== undefined) data.name = truncStr(stripExternalPlatformText(patch.name), 160);
  if (patch.url !== undefined) data.url = sanitizeCircularHttpUrl(patch.url);
  if (patch.defaultKind !== undefined && VALID_JOB_CIRCULAR_KINDS.includes(patch.defaultKind)) {
    data.defaultKind = patch.defaultKind;
  }
  if (patch.defaultCategory !== undefined && VALID_JOB_CIRCULAR_CATEGORIES.includes(patch.defaultCategory)) {
    data.defaultCategory = patch.defaultCategory;
  }
  if (patch.enabled !== undefined) data.enabled = Boolean(patch.enabled);
  if (patch.isBuiltIn !== undefined) data.isBuiltIn = Boolean(patch.isBuiltIn);
  if (patch.lastSyncedAt !== undefined) data.lastSyncedAt = truncStr(patch.lastSyncedAt, 64);
  if (patch.lastSyncedCount !== undefined) {
    data.lastSyncedCount = Math.max(0, Math.min(500, Math.round(Number(patch.lastSyncedCount) || 0)));
  }
  if (patch.lastError !== undefined) data.lastError = truncStr(patch.lastError, 300);

  try {
    await updateDoc(doc(db, 'job_sync_sources', cleanId), data);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteJobSyncSourceDoc(sourceId: string): Promise<void> {
  const cleanId = sanitizeDocId(sourceId, 'src');
  const path = `job_sync_sources/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'job_sync_sources', cleanId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
