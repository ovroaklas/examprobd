import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { AdminEmailRecord, Exam, ExamAttempt, ExamSegment, Question, SiteSettings } from '../types';

export const AUTHORIZED_ADMIN_EMAIL = 'aklashossain1@gmail.com';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

function createFirestoreInstance() {
  if (typeof window !== 'undefined') {
    try {
      return initializeFirestore(
        app,
        {
          experimentalForceLongPolling: true,
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
        },
        firebaseConfig.firestoreDatabaseId
      );
    } catch {
      try {
        return initializeFirestore(
          app,
          { experimentalForceLongPolling: true },
          firebaseConfig.firestoreDatabaseId
        );
      } catch {
        return getFirestore(app, firebaseConfig.firestoreDatabaseId);
      }
    }
  }
  return getFirestore(app, firebaseConfig.firestoreDatabaseId);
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
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export function isFirebaseAdminUser(user: User | null): boolean {
  return Boolean(
    user &&
      user.emailVerified === true &&
      user.email &&
      user.email.toLowerCase() === AUTHORIZED_ADMIN_EMAIL.toLowerCase()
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

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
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
  const optA = truncStr(q.options?.A || '-', 600) || '-';
  const optB = truncStr(q.options?.B || '-', 600);
  const optC = truncStr(q.options?.C || '-', 600);
  const optD = truncStr(q.options?.D || '-', 600);
  const ans = ['A', 'B', 'C', 'D'].includes(q.correctAnswer) ? q.correctAnswer : 'A';
  const pubStatus = q.publicationStatus === 'draft' ? 'draft' : 'published';

  const payload: Record<string, unknown> = {
    id: sanitizeDocId(q.id, 'q'),
    segmentId: sanitizeDocId(q.segmentId || 'seg-other', 'seg'),
    question: truncStr(q.question, 2000) || '-',
    optA,
    optB,
    optC,
    optD,
    correctAnswer: ans,
    explanation: truncStr(q.explanation || '', 2000),
    hideExplanation: Boolean(q.hideExplanation),
    marksDistribution: truncStr(q.marksDistribution || '', 300),
    sourceName: truncStr(q.sourceName || '', 300),
    sourceUrl: truncStr(q.sourceUrl || '', 600),
    publicationStatus: pubStatus,
    isPreviousYear: Boolean(q.isPreviousYear),
    authorUid: String(authorUid || auth.currentUser?.uid || '').slice(0, 128),
    createdAt: isUpdate && existingCreatedAt ? existingCreatedAt : serverTimestamp(),
  };
  if (q.subject) payload.subject = truncStr(q.subject, 150);
  if (q.topic) payload.topic = truncStr(q.topic, 150);
  if (q.difficulty && ['easy', 'medium', 'hard'].includes(q.difficulty)) payload.difficulty = q.difficulty;
  if (q.examYear) payload.examYear = truncStr(q.examYear, 16);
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
  const qIds = (Array.isArray(ex.questionIds) ? ex.questionIds : [])
    .map((qid) => sanitizeDocId(qid, 'q'))
    .filter(Boolean)
    .slice(0, 500);
  if (!qIds.length) qIds.push('q-bcs-1');

  const tq = Math.max(1, Math.min(500, Number(ex.totalQuestions) || qIds.length));
  const tm = Math.max(1, Math.min(1000, Number(ex.totalMarks) || tq));
  const dur = Math.max(1, Math.min(600, Number(ex.durationMinutes) || 60));
  const neg = Math.max(0, Math.min(10, Number(ex.negativeMarkPerWrong) || 0));
  const pass = Math.max(0, Math.min(1000, Number(ex.passingMarks) || 1));
  const maxAtt = Math.max(1, Math.min(100, Number(ex.maxAttempts) || 10));
  const st = ['live', 'practice', 'upcoming', 'archived'].includes(ex.status) ? ex.status : 'live';

  const payload: Record<string, unknown> = {
    id: sanitizeDocId(ex.id, 'exam'),
    titleBn: truncStr(ex.titleBn || ex.titleEn || 'মডেল টেস্ট', 300) || 'মডেল টেস্ট',
    titleEn: truncStr(ex.titleEn || ex.titleBn || 'Model Test', 300),
    segmentId: sanitizeDocId(ex.segmentId || 'seg-other', 'seg'),
    questionIds: qIds,
    totalQuestions: tq,
    totalMarks: tm,
    marksDistribution: truncStr(ex.marksDistribution || String(tm), 300),
    durationMinutes: dur,
    negativeMarkPerWrong: neg,
    passingMarks: pass,
    randomQuestionOrder: Boolean(ex.randomQuestionOrder),
    randomOptionOrder: Boolean(ex.randomOptionOrder),
    maxAttempts: maxAtt,
    status: st,
    featured: ex.featured !== false,
    instructionsBn: truncStr(ex.instructionsBn || '', 1500),
    instructionsEn: truncStr(ex.instructionsEn || '', 1500),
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

  return {
    id: sanitizeDocId(att.id, 'att'),
    uid: String(uid || '').slice(0, 128),
    studentName: truncStr(att.studentName || auth.currentUser?.displayName || 'শিক্ষার্থী', 120) || 'শিক্ষার্থী',
    examId: sanitizeDocId(att.examId, 'exam'),
    examTitle: truncStr(att.examTitle || 'মডেল টেস্ট', 300) || 'মডেল টেস্ট',
    segmentId: sanitizeDocId(att.segmentId || 'seg-other', 'seg'),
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
  return {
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
    googleSearchUrl: `https://www.google.com/search?q=${encodeURIComponent(`${qText} ${opts.A} ${opts.B}`.trim())}`,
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
}

export function hydrateFirestoreExam(d: Record<string, unknown>): Exam {
  const qIds = Array.isArray(d.questionIds) ? (d.questionIds as string[]) : [];
  return {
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
  const batch = writeBatch(db);
  batch.set(doc(db, 'attempts', attId), payload);
  batch.set(doc(db, 'leaderboards', attId), payload);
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
    siteName: truncStr(settings.siteName || 'JOB EXAM PRO', 120) || 'JOB EXAM PRO',
    taglineBn: truncStr(settings.taglineBn || '', 300),
    taglineEn: truncStr(settings.taglineEn || '', 300),
    contactEmail: truncStr(settings.contactEmail || '', 200),
    aboutBn: truncStr(settings.aboutBn || '', 2000),
    aboutEn: truncStr(settings.aboutEn || '', 2000),
    helpBn: truncStr(settings.helpBn || '', 2000),
    helpEn: truncStr(settings.helpEn || '', 2000),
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
  const cleanName = truncStr(displayNameRaw || email.split('@')[0] || 'Admin', 120) || 'Admin';
  const path = `admin_emails/${email}`;
  try {
    await setDoc(doc(db, 'admin_emails', email), {
      email,
      displayName: cleanName,
      addedByUid: String(actor.uid).slice(0, 128),
      addedByEmail: normalizeAdminEmail(actor.email || AUTHORIZED_ADMIN_EMAIL).slice(0, 200),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function removeAdminEmailDoc(emailRaw: string) {
  const email = normalizeAdminEmail(emailRaw);
  if (!email || email === AUTHORIZED_ADMIN_EMAIL) {
    throw new Error('প্রধান অ্যাডমিনকে সরানো যাবে না।');
  }
  const path = `admin_emails/${email}`;
  try {
    await deleteDoc(doc(db, 'admin_emails', email));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
