import React, { createContext, startTransition, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  addAdminEmailDoc,
  auth,
  AUTHORIZED_ADMIN_EMAIL,
  AUTHORIZED_ADMIN_EMAILS,
  checkUserIsFirestoreAdmin,
  commitBatchOps,
  createJobCircularDoc,
  createJobSyncSourceDoc,
  createNotificationDoc,
  db,
  deleteExpiredJobCircularsBatch,
  deleteJobCircularDoc,
  deleteJobSyncSourceDoc,
  deleteNotificationDoc,
  deleteQuestionDoc,
  formatFriendlyFirestoreError,
  getFirebaseIdToken,
  handleFirestoreError,
  hydrateFirestoreAdminEmail,
  hydrateFirestoreAttempt,
  hydrateFirestoreExam,
  hydrateFirestoreJobCircular,
  hydrateFirestoreJobSyncSource,
  hydrateFirestoreNotification,
  hydrateFirestoreQuestion,
  isAttemptFromLiveExam,
  isBuiltInAdminEmail,
  isFirebaseAdminUser,
  isValidAdminEmailFormat,
  MAX_CO_ADMINS,
  MAX_TOTAL_ADMINS,
  normalizeAdminEmail,
  OperationType,
  publishNewSyncedCircularsBatch,
  registerWithEmailPassword,
  reloadFirebaseUser,
  removeAdminEmailDoc,
  resendEmailVerificationLink,
  sanitizeDocId,
  saveAttemptAndLeaderboardToFirestore,
  saveSiteSettingsToFirestore,
  seedDefaultsToFirestore,
  sendPasswordResetForEmail,
  setJobCircularActiveDoc,
  setNotificationActiveDoc,
  signInWithEmailPassword,
  signInWithGooglePopup,
  signOutFirebase,
  syncUserProfileDoc,
  toFirestoreExamPayload,
  toFirestoreQuestionPayload,
  updateJobCircularDoc,
  updateJobSyncSourceDoc,
  type BatchOp,
  type JobCircularInput,
  type JobSyncSourceInput,
} from '../lib/firebase';
import { sortExamsBySerial } from '../data/modelTestBuilder';
import {
  DEFAULT_SITE_SETTINGS,
  loadPreviousSeedData,
  loadRegularSeedData,
  SEED_CORE_QUESTIONS,
  SEED_HOME_SUMMARY,
  SEED_SEGMENTS,
} from '../data/seedData';
import { getDhakaTodayIso, isCircularExpiredForAutoDelete } from '../utils/jobCircularExpiry';
import { stripExternalPlatformText } from '../utils/platformSanitizer';
import { writeOfflineBankCache } from '../utils/offlineBankCache';
import {
  buildAppPath,
  currentBrowserUrlPath,
  getRouteDocumentTitle,
  parseAppLocation,
  pushAppUrl,
  replaceAppUrl,
} from '../utils/appRouter';
import type {
  AdminEmailRecord,
  AppNotification,
  AppRoute,
  Exam,
  ExamAttempt,
  ExamSegment,
  JobCircular,
  JobSyncSource,
  NotificationActionRoute,
  NotificationCategory,
  Question,
  SiteSettings,
  UserProfile,
} from '../types';

const LOCAL_STORAGE_KEY = 'job_exam_pro_aistudio_v1';
const READ_NOTIFS_STORAGE_KEY = 'job_exam_pro_read_notifs_v1';
const BROWSER_NOTIF_STORAGE_KEY = 'job_exam_pro_browser_notif_v1';

interface LocalPersistedData {
  lang: 'bn' | 'en';
  profile: UserProfile;
  attempts: ExamAttempt[];
}

function loadLocalData(): LocalPersistedData {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        lang: parsed.lang === 'en' ? 'en' : 'bn',
        profile: {
          name: parsed.profile?.name || 'শিক্ষার্থী',
          targetSegmentId: parsed.profile?.targetSegmentId || 'seg-bcs',
          bookmarkedIds: Array.isArray(parsed.profile?.bookmarkedIds) ? parsed.profile.bookmarkedIds : [],
          studiedIds: Array.isArray(parsed.profile?.studiedIds) ? parsed.profile.studiedIds : [],
        },
        attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
      };
    }
  } catch {
    // ignore
  }
  return {
    lang: 'bn',
    profile: {
      name: 'শিক্ষার্থী',
      targetSegmentId: 'seg-bcs',
      bookmarkedIds: [],
      studiedIds: [],
    },
    attempts: [],
  };
}

export interface ToastMessage {
  id: number;
  text: string;
  type: 'success' | 'error' | 'info';
}

export interface JobSourceSyncReport {
  sourceId: string;
  name: string;
  url: string;
  ok: boolean;
  count: number;
  error?: string;
  syncedAt: string;
}

export interface JobSyncStatusSnapshot {
  lastSyncedAt: string;
  lastDhakaDate: string;
  lastTrigger: 'auto_8am' | 'manual_admin' | 'startup';
  scheduleLabelBn: string;
  autoSyncEnabled: boolean;
  sourceReports: JobSourceSyncReport[];
}

const DEFAULT_BUILT_IN_SYNC_SOURCES: JobSyncSource[] = [
  {
    id: 'src-alljobs-teletalk',
    name: 'Alljobs by Teletalk (Official)',
    url: 'https://alljobs.teletalk.com.bd',
    defaultKind: 'govt',
    defaultCategory: 'govt',
    enabled: true,
    isBuiltIn: true,
    authorUid: 'system-sync',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'src-bdjobs-govt',
    name: 'Bdjobs (সরকারি চাকরি)',
    url: 'https://bdjobs.com/h/jobs?requestType=government',
    defaultKind: 'govt',
    defaultCategory: 'govt',
    enabled: true,
    isBuiltIn: true,
    authorUid: 'system-sync',
    createdAt: '2026-01-02T00:00:00.000Z',
  },
];

interface AppContextValue {
  lang: 'bn' | 'en';
  bn: (bnText: string, enText: string) => string;
  toggleLanguage: () => void;
  route: AppRoute;
  activeSegmentId: string;
  canGoBack: boolean;
  navigate: (next: AppRoute, segmentId?: string) => void;
  goBack: () => void;
  registerBackHandler: (id: string, handler: () => boolean | void) => () => void;
  readingSegFilter: string;
  setReadingSegFilter: (segId: string) => void;
  launchReadingForSegment: (segId: string) => void;
  selectedExamForStart: Exam | null;
  setSelectedExamForStart: (ex: Exam | null) => void;
  openExamInstructions: (exam: Exam) => void;
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  authErrorHint: string;
  clearAuthErrorHint: () => void;
  signInWithGoogle: (selectAccount?: boolean, loginIntent?: 'user' | 'admin') => Promise<User | null>;
  signInWithEmail: (
    email: string,
    password: string,
    loginIntent?: 'user' | 'admin'
  ) => Promise<{ user: User | null; needsVerification?: boolean }>;
  registerWithEmail: (
    email: string,
    password: string,
    loginIntent?: 'user' | 'admin'
  ) => Promise<{ user: User | null; needsVerification?: boolean }>;
  resendVerificationEmail: () => Promise<boolean>;
  refreshEmailVerification: (loginIntent?: 'user' | 'admin') => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<boolean>;
  signOutUser: () => Promise<void>;
  siteSettings: SiteSettings;
  segments: ExamSegment[];
  questions: Question[];
  exams: Exam[];
  userAttempts: ExamAttempt[];
  leaderboard: ExamAttempt[];
  profile: UserProfile;
  pendingLeaderboardAttempt: ExamAttempt | null;
  pendingProfileAttempt: ExamAttempt | null;
  updateProfile: (name: string, targetSegmentId: string) => Promise<void>;
  toggleBookmark: (qId: string) => Promise<void>;
  markStudied: (qId: string) => Promise<void>;
  recordExamAttempt: (attempt: ExamAttempt) => Promise<void>;
  publishPendingAttempt: () => Promise<void>;
  savePendingProfileAttempt: () => Promise<void>;
  publishQuestionsAndExam: (
    questions: Question[],
    exam: Exam,
    opts?: { isRepublish?: boolean }
  ) => Promise<boolean>;
  updateQuestion: (question: Question) => Promise<boolean>;
  deleteQuestion: (questionId: string) => Promise<boolean>;
  updateExamAndQuestions: (exam: Exam, updatedQuestions: Question[]) => Promise<boolean>;
  updateExamStatus: (exam: Exam, nextStatus: Exam['status']) => Promise<boolean>;
  batchUpdateQuestionExplanations: (updatedQuestions: Question[]) => Promise<boolean>;
  updateSiteSettings: (next: Partial<SiteSettings>) => Promise<boolean>;
  adminEmails: AdminEmailRecord[];
  addAdminByEmail: (email: string, displayName?: string) => Promise<boolean>;
  removeAdminByEmail: (email: string) => Promise<boolean>;
  seedDefaults: () => Promise<boolean>;
  seedStatus: {
    regularLoaded: boolean;
    previousLoaded: boolean;
    loadingRegular: boolean;
    loadingPrevious: boolean;
  };
  ensureSeedScope: (
    scope: 'regular' | 'previous' | 'all',
    opts?: { fastMode?: boolean; prioritizePrevious?: boolean }
  ) => Promise<{ questions: Question[]; exams: Exam[] }>;
  toast: ToastMessage | null;
  showToast: (text: string, type?: 'success' | 'error' | 'info') => void;
  clearToast: () => void;
  cloudSyncedCount: { questions: number; exams: number; leaderboard: number };
  notifications: AppNotification[];
  allNotifications: AppNotification[];
  readNotificationIds: string[];
  unreadNotificationCount: number;
  browserNotifEnabled: boolean;
  toggleBrowserNotifications: (enabled: boolean) => Promise<boolean>;
  markNotificationRead: (notifId: string) => void;
  markAllNotificationsRead: () => void;
  sendNotification: (input: {
    title: string;
    message: string;
    category: NotificationCategory;
    targetSegmentId: string;
    actionRoute: NotificationActionRoute;
  }) => Promise<boolean>;
  toggleNotificationActive: (notifId: string, active: boolean) => Promise<boolean>;
  deleteNotification: (notifId: string) => Promise<boolean>;
  jobCirculars: JobCircular[];
  allJobCirculars: JobCircular[];
  jobSyncSources: JobSyncSource[];
  jobSyncStatus: JobSyncStatusSnapshot;
  syncingJobCirculars: boolean;
  syncJobCircularsNow: (opts?: { saveToFirestore?: boolean; notifyUsers?: boolean }) => Promise<boolean>;
  addJobSyncSource: (input: JobSyncSourceInput) => Promise<string | null>;
  toggleJobSyncSource: (sourceId: string, enabled: boolean) => Promise<boolean>;
  deleteJobSyncSource: (sourceId: string) => Promise<boolean>;
  createJobCircular: (input: JobCircularInput) => Promise<string | null>;
  updateJobCircular: (circularId: string, input: JobCircularInput) => Promise<boolean>;
  toggleJobCircularActive: (circularId: string, active: boolean) => Promise<boolean>;
  deleteJobCircular: (circularId: string) => Promise<boolean>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialLocal = useMemo(() => loadLocalData(), []);
  const [lang, setLang] = useState<'bn' | 'en'>(initialLocal.lang);
  const [profile, setProfile] = useState<UserProfile>(initialLocal.profile);
  const [localAttempts, setLocalAttempts] = useState<ExamAttempt[]>(initialLocal.attempts);

  const initialLocation = useMemo(() => {
    if (typeof window === 'undefined') {
      return { route: 'home' as AppRoute };
    }
    return parseAppLocation(window.location.pathname, window.location.search);
  }, []);

  const [route, setRoute] = useState<AppRoute>(initialLocation.route);
  const [history, setHistory] = useState<Array<{ route: AppRoute; segId: string }>>([]);
  const [activeSegmentId, setActiveSegmentId] = useState<string>(initialLocation.segmentId || 'seg-bcs');
  const [readingSegFilter, setReadingSegFilter] = useState<string>(
    (initialLocation.route === 'reading' ||
      initialLocation.route === 'latest_questions' ||
      initialLocation.route === 'previous_year') &&
      initialLocation.segmentId
      ? initialLocation.segmentId
      : 'all'
  );
  const [selectedExamForStart, setSelectedExamForStart] = useState<Exam | null>(null);

  const routeRef = useRef<AppRoute>(initialLocation.route);
  const activeSegmentIdRef = useRef<string>(initialLocation.segmentId || 'seg-bcs');
  const historyRef = useRef<Array<{ route: AppRoute; segId: string }>>([]);
  const backHandlersRef = useRef<Array<{ id: string; handler: () => boolean | void }>>([]);
  const guardPushedRef = useRef<boolean>(false);
  const guardPathRef = useRef<string>('');
  const pendingExamIdRef = useRef<string>(
    (initialLocation.route === 'exam' || initialLocation.route === 'live_exams') &&
      initialLocation.examId
      ? initialLocation.examId
      : ''
  );
  const cleanedCloudDocIdsRef = useRef<Set<string>>(new Set());

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isCloudAdmin, setIsCloudAdmin] = useState<boolean>(false);
  const [authErrorHint, setAuthErrorHint] = useState<string>('');

  const [cloudSegments, setCloudSegments] = useState<ExamSegment[]>([]);
  const [cloudQuestions, setCloudQuestions] = useState<Question[]>([]);
  const [cloudExams, setCloudExams] = useState<Exam[]>([]);
  const [cloudLeaderboard, setCloudLeaderboard] = useState<ExamAttempt[]>([]);
  const [cloudUserAttempts, setCloudUserAttempts] = useState<ExamAttempt[]>([]);
  const [adminEmails, setAdminEmails] = useState<AdminEmailRecord[]>([]);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [deletedIds, setDeletedIds] = useState<Set<string>>(() => new Set());
  const [regularSeedQuestions, setRegularSeedQuestions] = useState<Question[]>(SEED_CORE_QUESTIONS);
  const [regularSeedExams, setRegularSeedExams] = useState<Exam[]>(SEED_HOME_SUMMARY.starterLiveExams);
  const [previousSeedQuestions, setPreviousSeedQuestions] = useState<Question[]>([]);
  const [regularLoaded, setRegularLoaded] = useState(false);
  const [previousLoaded, setPreviousLoaded] = useState(false);
  const [loadingRegular, setLoadingRegular] = useState(false);
  const [loadingPrevious, setLoadingPrevious] = useState(false);
  const regularSeedRef = useRef<{ questions: Question[]; exams: Exam[] } | null>(null);
  const previousSeedRef = useRef<Question[] | null>(null);
  const [pendingLeaderboardAttempt, setPendingLeaderboardAttempt] = useState<ExamAttempt | null>(null);
  const [pendingProfileAttempt, setPendingProfileAttempt] = useState<ExamAttempt | null>(null);
  const pendingAttemptRef = useRef<ExamAttempt | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [cloudNotifications, setCloudNotifications] = useState<AppNotification[]>([]);
  const [cloudJobCirculars, setCloudJobCirculars] = useState<JobCircular[]>([]);
  const [syncedJobCirculars, setSyncedJobCirculars] = useState<JobCircular[]>([]);
  const [cloudSyncSources, setCloudSyncSources] = useState<JobSyncSource[]>([]);
  const [jobSyncStatus, setJobSyncStatus] = useState<JobSyncStatusSnapshot>({
    lastSyncedAt: '',
    lastDhakaDate: '',
    lastTrigger: 'startup',
    scheduleLabelBn: 'প্রতিদিন সকাল ৮:০০ (বাংলাদেশ সময়)',
    autoSyncEnabled: true,
    sourceReports: [],
  });
  const [syncingJobCirculars, setSyncingJobCirculars] = useState(false);
  const [dhakaDateTick, setDhakaDateTick] = useState<string>(() => getDhakaTodayIso());
  const cleanedExpiredCircularIdsRef = useRef<Set<string>>(new Set());
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(READ_NOTIFS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string').slice(0, 200) : [];
    } catch {
      return [];
    }
  });
  const [browserNotifEnabled, setBrowserNotifEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(BROWSER_NOTIF_STORAGE_KEY);
      if (saved === 'false') return false;
      if (saved === 'true') return true;
      return typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted';
    } catch {
      return false;
    }
  });
  const knownNotifIdsRef = useRef<Set<string> | null>(null);
  const browserNotifEnabledRef = useRef<boolean>(browserNotifEnabled);
  browserNotifEnabledRef.current = browserNotifEnabled;
  const readNotifIdsRef = useRef<string[]>(readNotificationIds);
  readNotifIdsRef.current = readNotificationIds;

  const isAdmin = useMemo(() => isFirebaseAdminUser(user) || isCloudAdmin, [user, isCloudAdmin]);

  const bn = (bnText: string, enText: string) => (lang === 'en' ? enText : bnText);

  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ id: Date.now(), text, type });
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  // Persist local guest preferences
  useEffect(() => {
    try {
      localStorage.setItem(
        LOCAL_STORAGE_KEY,
        JSON.stringify({ lang, profile, attempts: localAttempts })
      );
    } catch {
      // ignore
    }
  }, [lang, profile, localAttempts]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setAuthErrorHint('');
        // Hydrate or create user profile in Firestore
        if (nextUser.emailVerified) {
          try {
            const uRef = doc(db, 'users', nextUser.uid);
            const snap = await getDoc(uRef);
            if (snap.exists()) {
              const d = snap.data();
              setProfile((prev) => {
                const mergedBookmarks = Array.from(
                  new Set([...(Array.isArray(d.bookmarkedIds) ? d.bookmarkedIds : []), ...prev.bookmarkedIds])
                ).slice(0, 500);
                const mergedStudied = Array.from(
                  new Set([...(Array.isArray(d.studiedIds) ? d.studiedIds : []), ...prev.studiedIds])
                ).slice(0, 1000);
                return {
                  name:
                    d.displayName ||
                    (prev.name && prev.name !== 'শিক্ষার্থী' ? prev.name : nextUser.displayName || 'শিক্ষার্থী'),
                  targetSegmentId: d.targetSegmentId || prev.targetSegmentId || 'seg-bcs',
                  bookmarkedIds: mergedBookmarks,
                  studiedIds: mergedStudied,
                  email: nextUser.email || undefined,
                  photoURL: nextUser.photoURL || undefined,
                  role: isFirebaseAdminUser(nextUser) ? 'Admin' : 'Student',
                };
              });
            } else {
              const nextProfile: UserProfile = {
                name:
                  profile.name && profile.name !== 'শিক্ষার্থী'
                    ? profile.name
                    : nextUser.displayName || nextUser.email?.split('@')[0] || 'শিক্ষার্থী',
                targetSegmentId: profile.targetSegmentId || 'seg-bcs',
                bookmarkedIds: profile.bookmarkedIds,
                studiedIds: profile.studiedIds,
                email: nextUser.email || undefined,
                photoURL: nextUser.photoURL || undefined,
                role: isFirebaseAdminUser(nextUser) ? 'Admin' : 'Student',
              };
              setProfile(nextProfile);
              await syncUserProfileDoc(nextUser, {
                name: nextProfile.name,
                targetSegmentId: nextProfile.targetSegmentId,
                bookmarkedIds: nextProfile.bookmarkedIds,
                studiedIds: nextProfile.studiedIds,
                preferredLanguage: lang,
              });
            }
          } catch (err) {
            console.warn('Profile hydration warning:', err);
          }

          // Flush pending attempt if user just signed in
          const pendingToFlush = pendingAttemptRef.current;
          if (pendingToFlush) {
            try {
              await saveAttemptAndLeaderboardToFirestore(pendingToFlush, nextUser);
              setLocalAttempts((prev) =>
                prev.map((a) => (a.id === pendingToFlush.id ? { ...a, cloudSynced: true, uid: nextUser.uid } : a))
              );
              pendingAttemptRef.current = null;
              setPendingLeaderboardAttempt(null);
              setPendingProfileAttempt(null);
              showToast(
                pendingToFlush.examStatus === 'live'
                  ? bn('আপনার লাইভ এক্সামের স্কোর গ্লোবাল লিডারবোর্ড ও প্রোফাইলে সংরক্ষিত হয়েছে!', 'Live score saved to Global Leaderboard & Profile!')
                  : bn('আপনার পরীক্ষার ফলাফল নিজ প্রোফাইলে সংরক্ষিত হয়েছে!', 'Exam score saved to your Profile!'),
                'success'
              );
            } catch (err) {
              console.warn('Pending attempt sync warning:', err);
            }
          }
        }
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Verify live co-admin status via Firestore admin_emails/{email} / admins/{uid}
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setIsCloudAdmin(false);
      return;
    }
    if (isFirebaseAdminUser(user)) {
      setIsCloudAdmin(true);
      return;
    }

    let cancelled = false;
    checkUserIsFirestoreAdmin(user)
      .then((ok) => {
        if (!cancelled) setIsCloudAdmin(ok);
      })
      .catch(() => {
        if (!cancelled) setIsCloudAdmin(false);
      });

    const emailLower = normalizeAdminEmail(user.email || '');
    if (!emailLower) return () => { cancelled = true; };

    const unsubEmail = onSnapshot(
      doc(db, 'admin_emails', emailLower),
      (snap) => {
        if (snap.exists()) {
          setIsCloudAdmin(true);
        } else {
          checkUserIsFirestoreAdmin(user)
            .then((ok) => {
              if (!cancelled) setIsCloudAdmin(ok);
            })
            .catch(() => {
              if (!cancelled) setIsCloudAdmin(false);
            });
        }
      },
      () => {
        // Non-admin users or missing doc: safely keep false unless UID doc exists
      }
    );

    return () => {
      cancelled = true;
      unsubEmail();
    };
  }, [authReady, user]);

  // Keep profile.role synced with live isAdmin status
  useEffect(() => {
    if (!user) return;
    setProfile((prev) => {
      const nextRole = isAdmin ? 'Admin' : 'Student';
      if (prev.role === nextRole) return prev;
      return { ...prev, role: nextRole };
    });
  }, [user, isAdmin]);

  // Subscribe to co-admin list for verified admins
  useEffect(() => {
    if (!authReady || !isAdmin) {
      setAdminEmails([]);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'admin_emails'), limit(20)),
      (snap) => {
        const list = snap.docs.map((d) => hydrateFirestoreAdminEmail(d.data()));
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setAdminEmails(list);
      },
      (err) => {
        console.warn('Admin emails snapshot:', err);
      }
    );
    return () => unsub();
  }, [authReady, isAdmin]);

  // Load large/static catalog collections via one-time getDocs to keep Watch stream fast & lightweight
  const refreshCloudCatalog = useCallback(
    async (
      targets: Array<'segments' | 'questions' | 'exams' | 'syncSources'> = [
        'segments',
        'questions',
        'exams',
        'syncSources',
      ]
    ) => {
      const targetSet = new Set(targets);
      const tasks: Array<Promise<void>> = [];

      if (targetSet.has('segments')) {
        const segQuery = isAdmin
          ? query(collection(db, 'segments'), limit(50))
          : query(collection(db, 'segments'), where('enabled', '==', true), limit(50));
        tasks.push(
          getDocs(segQuery)
            .then((snap) => {
              setCloudSegments(snap.docs.map((d) => ({ ...(d.data() as ExamSegment), fromFirestore: true })));
            })
            .catch((err) => {
              console.warn('Segments load:', err);
            })
        );
      }

      if (targetSet.has('questions')) {
        const qQuery = isAdmin
          ? query(collection(db, 'questions'), limit(2000))
          : query(collection(db, 'questions'), where('publicationStatus', '==', 'published'), limit(1000));
        tasks.push(
          getDocs(qQuery)
            .then((snap) => {
              const list = snap.docs.map((d) => hydrateFirestoreQuestion(d.data()));
              list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
              setCloudQuestions(list);
            })
            .catch((err) => {
              console.warn('Questions load:', err);
            })
        );
      }

      if (targetSet.has('exams')) {
        const eQuery = isAdmin
          ? query(collection(db, 'exams'), limit(500))
          : query(
              collection(db, 'exams'),
              where('status', 'in', ['live', 'practice', 'upcoming']),
              limit(500)
            );
        tasks.push(
          getDocs(eQuery)
            .then((snap) => {
              setCloudExams(snap.docs.map((d) => hydrateFirestoreExam(d.data())));
            })
            .catch((err) => {
              console.warn('Exams load:', err);
            })
        );
      }

      if (targetSet.has('syncSources')) {
        const syncSourceQuery = isAdmin
          ? query(collection(db, 'job_sync_sources'), limit(60))
          : query(collection(db, 'job_sync_sources'), where('enabled', '==', true), limit(60));
        tasks.push(
          getDocs(syncSourceQuery)
            .then((snap) => {
              const list = snap.docs.map((d) => hydrateFirestoreJobSyncSource(d.data()));
              list.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
              setCloudSyncSources(list);
            })
            .catch((err) => {
              console.warn('Job sync sources load:', err);
            })
        );
      }

      await Promise.allSettled(tasks);
    },
    [isAdmin]
  );

  // Initial catalog fetch (staggered slightly after lightweight live listeners attach)
  useEffect(() => {
    if (!authReady) return;
    const timer = window.setTimeout(() => {
      void refreshCloudCatalog();
    }, 50);
    return () => window.clearTimeout(timer);
  }, [authReady, refreshCloudCatalog]);

  // Public Firestore real-time listeners (lightweight live collections only)
  useEffect(() => {
    if (!authReady) return;
    const unsubs: Array<() => void> = [];

    try {
      const lbQuery = query(
        collection(db, 'leaderboards'),
        where('marksObtained', '>=', 0),
        orderBy('marksObtained', 'desc'),
        limit(100)
      );
      unsubs.push(
        onSnapshot(
          lbQuery,
          (snap) => {
            setCloudLeaderboard(snap.docs.map((d) => hydrateFirestoreAttempt(d.data())));
          },
          (err) => {
            console.warn('Leaderboard snapshot:', err);
          }
        )
      );
    } catch {
      // ignore
    }

    try {
      unsubs.push(
        onSnapshot(
          doc(db, 'settings', 'site'),
          (snap) => {
            if (snap.exists()) {
              const d = snap.data() as Partial<SiteSettings>;
              setSiteSettings({
                ...DEFAULT_SITE_SETTINGS,
                ...d,
                siteName: stripExternalPlatformText(d.siteName) || DEFAULT_SITE_SETTINGS.siteName,
                taglineBn: d.taglineBn !== undefined ? stripExternalPlatformText(d.taglineBn) : DEFAULT_SITE_SETTINGS.taglineBn,
                taglineEn: d.taglineEn !== undefined ? stripExternalPlatformText(d.taglineEn) : DEFAULT_SITE_SETTINGS.taglineEn,
                aboutBn: d.aboutBn !== undefined ? stripExternalPlatformText(d.aboutBn) : DEFAULT_SITE_SETTINGS.aboutBn,
                aboutEn: d.aboutEn !== undefined ? stripExternalPlatformText(d.aboutEn) : DEFAULT_SITE_SETTINGS.aboutEn,
                helpBn: d.helpBn !== undefined ? stripExternalPlatformText(d.helpBn) : DEFAULT_SITE_SETTINGS.helpBn,
                helpEn: d.helpEn !== undefined ? stripExternalPlatformText(d.helpEn) : DEFAULT_SITE_SETTINGS.helpEn,
              });
            }
          },
          (err) => {
            console.warn('Site settings snapshot:', err);
          }
        )
      );
    } catch {
      // ignore
    }

    try {
      const notifQuery = isAdmin
        ? query(collection(db, 'notifications'), limit(100))
        : query(collection(db, 'notifications'), where('active', '==', true), limit(50));
      unsubs.push(
        onSnapshot(
          notifQuery,
          (snap) => {
            const list = snap.docs.map((d) => hydrateFirestoreNotification(d.data()));
            list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
            setCloudNotifications(list);

            const activeItems = list.filter((n) => n.active);
            if (knownNotifIdsRef.current === null) {
              knownNotifIdsRef.current = new Set(activeItems.map((n) => n.id));
              return;
            }
            const readSet = new Set(readNotifIdsRef.current);
            const brandNew = activeItems.filter(
              (n) => !knownNotifIdsRef.current!.has(n.id) && !readSet.has(n.id)
            );
            activeItems.forEach((n) => knownNotifIdsRef.current!.add(n.id));

            if (brandNew.length > 0) {
              const latest = brandNew[0];
              setToast({ id: Date.now(), text: `🔔 ${latest.title}`, type: 'info' });
              if (
                browserNotifEnabledRef.current &&
                typeof window !== 'undefined' &&
                'Notification' in window &&
                Notification.permission === 'granted'
              ) {
                const payloadOpts: NotificationOptions = {
                  body: latest.message,
                  icon: '/pwa-192x192.png',
                  badge: '/pwa-192x192.png',
                  tag: `job-exam-${latest.id}`,
                };
                if ('serviceWorker' in navigator) {
                  navigator.serviceWorker.ready
                    .then((reg) => reg.showNotification(latest.title, payloadOpts))
                    .catch(() => {
                      try {
                        new Notification(latest.title, payloadOpts);
                      } catch {
                        // ignore
                      }
                    });
                } else {
                  try {
                    new Notification(latest.title, payloadOpts);
                  } catch {
                    // ignore
                  }
                }
              }
            }
          },
          (err) => {
            console.warn('Notifications snapshot:', err);
          }
        )
      );
    } catch {
      // ignore
    }

    try {
      const circularQuery = isAdmin
        ? query(collection(db, 'job_circulars'), limit(200))
        : query(collection(db, 'job_circulars'), where('active', '==', true), limit(150));
      unsubs.push(
        onSnapshot(
          circularQuery,
          (snap) => {
            const list = snap.docs.map((d) => hydrateFirestoreJobCircular(d.data()));
            list.sort((a, b) => {
              if (a.featured !== b.featured) return a.featured ? -1 : 1;
              return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
            });
            setCloudJobCirculars(list);
          },
          (err) => {
            console.warn('Job circulars snapshot:', err);
          }
        )
      );
    } catch {
      // ignore
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, isAdmin]);

  // Fetch daily 8:00 AM Bangladesh Time auto-synced circulars from backend feed
  const refreshSyncedJobCirculars = useCallback(async () => {
    try {
      const resp = await fetch('/api/job-circulars/synced', { cache: 'no-store' });
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        ok?: boolean;
        lastSyncedAt?: string;
        lastDhakaDate?: string;
        lastTrigger?: 'auto_8am' | 'manual_admin' | 'startup';
        scheduleLabelBn?: string;
        autoSyncEnabled?: boolean;
        sourceReports?: JobSourceSyncReport[];
        circulars?: JobCircular[];
      };
      if (Array.isArray(data.circulars)) {
        setSyncedJobCirculars(data.circulars);
      }
      setJobSyncStatus({
        lastSyncedAt: String(data.lastSyncedAt || ''),
        lastDhakaDate: String(data.lastDhakaDate || ''),
        lastTrigger: data.lastTrigger || 'startup',
        scheduleLabelBn: String(data.scheduleLabelBn || 'প্রতিদিন সকাল ৮:০০ (বাংলাদেশ সময়)'),
        autoSyncEnabled: data.autoSyncEnabled !== false,
        sourceReports: Array.isArray(data.sourceReports) ? data.sourceReports : [],
      });
    } catch {
      // keep existing synced snapshot silently
    }
  }, []);

  useEffect(() => {
    void refreshSyncedJobCirculars();
    const timer = window.setInterval(() => {
      const nextDate = getDhakaTodayIso();
      setDhakaDateTick((prev) => {
        if (prev !== nextDate) {
          void refreshSyncedJobCirculars();
        }
        return nextDate;
      });
    }, 5 * 60_000);
    return () => window.clearInterval(timer);
  }, [refreshSyncedJobCirculars]);

  // Automatic deletion of Firestore job_circulars 1 day after application deadline passes (Asia/Dhaka)
  useEffect(() => {
    if (!authReady || !isAdmin || !user || cloudJobCirculars.length === 0) return;
    const expiredDocs = cloudJobCirculars.filter(
      (c) =>
        isCircularExpiredForAutoDelete(c.deadline) &&
        !cleanedExpiredCircularIdsRef.current.has(c.id)
    );
    if (expiredDocs.length === 0) return;
    expiredDocs.forEach((c) => cleanedExpiredCircularIdsRef.current.add(c.id));

    deleteExpiredJobCircularsBatch(expiredDocs.map((c) => c.id))
      .then((deletedCount) => {
        if (deletedCount > 0) {
          showToast(
            bn(
              `আবেদনের মেয়াদ ১ দিন পার হওয়া ${deletedCount}টি পুরোনো জব সার্কুলার স্বয়ংক্রিয়ভাবে মুছে ফেলা হয়েছে।`,
              `Auto-deleted ${deletedCount} expired circular(s) more than 1 day past deadline.`
            ),
            'info'
          );
        }
      })
      .catch((err) => {
        console.warn('Auto-delete expired job circulars warning:', err);
      });
  }, [authReady, isAdmin, user, cloudJobCirculars, dhakaDateTick, bn]);

  // One-time automatic Firestore scrub when an authorized admin is signed in
  useEffect(() => {
    if (!authReady || !isAdmin || !user) return;
    const ops: BatchOp[] = [];

    for (const q of cloudQuestions) {
      const key = `q:${q.id}`;
      if (q._hasDirtyExternalRef && q._fbAuthorUid && q._fbCreatedAt && !cleanedCloudDocIdsRef.current.has(key)) {
        cleanedCloudDocIdsRef.current.add(key);
        ops.push({
          type: 'update',
          path: `questions/${sanitizeDocId(q.id, 'q')}`,
          data: toFirestoreQuestionPayload(q, q._fbAuthorUid, q._fbCreatedAt, true),
        });
      }
    }

    for (const ex of cloudExams) {
      const key = `ex:${ex.id}`;
      if (ex._hasDirtyExternalRef && ex._fbAuthorUid && ex._fbCreatedAt && !cleanedCloudDocIdsRef.current.has(key)) {
        cleanedCloudDocIdsRef.current.add(key);
        ops.push({
          type: 'update',
          path: `exams/${sanitizeDocId(ex.id, 'exam')}`,
          data: toFirestoreExamPayload(ex, ex._fbAuthorUid, ex._fbCreatedAt, true),
        });
      }
    }

    if (ops.length > 0) {
      commitBatchOps(ops).catch((err) => {
        console.warn('Auto platform-reference cleanup warning:', err);
      });
    }
  }, [authReady, isAdmin, user, cloudQuestions, cloudExams]);

  // One-time cleanup of any legacy non-live entries remaining in Firestore leaderboards (kept in user attempts)
  useEffect(() => {
    if (!authReady || !isAdmin || !user || !regularLoaded) return;
    const statusMap = new Map<string, Exam['status']>();
    regularSeedExams.forEach((e) => statusMap.set(e.id, e.status));
    cloudExams.forEach((e) => statusMap.set(e.id, e.status));

    const ops: BatchOp[] = [];
    for (const entry of cloudLeaderboard) {
      const key = `lb-clean:${entry.id}`;
      if (!isAttemptFromLiveExam(entry, statusMap) && !cleanedCloudDocIdsRef.current.has(key)) {
        cleanedCloudDocIdsRef.current.add(key);
        ops.push({
          type: 'delete',
          path: `leaderboards/${sanitizeDocId(entry.id, 'att')}`,
        });
      }
    }

    if (ops.length > 0) {
      commitBatchOps(ops).catch((err) => {
        console.warn('Legacy non-live leaderboard cleanup warning:', err);
      });
    }
  }, [authReady, isAdmin, user, regularLoaded, regularSeedExams, cloudExams, cloudLeaderboard]);

  // Authenticated user's private attempts listener
  useEffect(() => {
    if (!authReady || !user) {
      setCloudUserAttempts([]);
      return;
    }
    const attQuery = query(collection(db, 'attempts'), where('uid', '==', user.uid), limit(100));
    const unsub = onSnapshot(
      attQuery,
      (snap) => {
        const list = snap.docs.map((d) => hydrateFirestoreAttempt(d.data()));
        list.sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
        setCloudUserAttempts(list);
      },
      (err) => {
        console.warn('Attempts snapshot:', err);
      }
    );
    return () => unsub();
  }, [authReady, user]);

  const ensureSeedScope = useCallback(
    async (
      scope: 'regular' | 'previous' | 'all',
      opts?: { fastMode?: boolean; prioritizePrevious?: boolean }
    ): Promise<{ questions: Question[]; exams: Exam[] }> => {
      const loadReg = async (): Promise<{ questions: Question[]; exams: Exam[] }> => {
        let reg = regularSeedRef.current;
        if (!reg) {
          setLoadingRegular(true);
          try {
            const loadedReg = await loadRegularSeedData({
              fastMode: opts?.fastMode,
              onRegularPart: (partial) => {
                startTransition(() => {
                  setRegularSeedQuestions((prev) =>
                    prev.length >= partial.questions.length ? prev : partial.questions
                  );
                  setRegularSeedExams((prev) => {
                    if (prev.length >= partial.exams.length && partial.exams.length === 0) return prev;
                    const loadedIds = new Set(partial.exams.map((e) => e.id));
                    const remainingStarters = SEED_HOME_SUMMARY.starterLiveExams.filter((s) => !loadedIds.has(s.id));
                    return [...partial.exams, ...remainingStarters];
                  });
                });
              },
            });
            reg = loadedReg;
            regularSeedRef.current = loadedReg;
            startTransition(() => {
              setRegularSeedQuestions(loadedReg.questions);
              setRegularSeedExams(loadedReg.exams);
              setRegularLoaded(true);
            });
          } finally {
            setLoadingRegular(false);
          }
        }
        return reg;
      };

      const loadPrev = async (): Promise<Question[]> => {
        let prev = previousSeedRef.current;
        if (!prev) {
          setLoadingPrevious(true);
          try {
            const loadedPrev = await loadPreviousSeedData({
              fastMode: opts?.fastMode,
              onPreviousPart: (partialQuestions) => {
                startTransition(() => {
                  setPreviousSeedQuestions((cur) =>
                    cur.length >= partialQuestions.length ? cur : partialQuestions
                  );
                });
              },
            });
            prev = loadedPrev;
            previousSeedRef.current = loadedPrev;
            startTransition(() => {
              setPreviousSeedQuestions(loadedPrev);
              setPreviousLoaded(true);
            });
          } finally {
            setLoadingPrevious(false);
          }
        }
        return prev;
      };

      if (scope === 'previous') {
        const prev = await loadPrev();
        const reg = regularSeedRef.current || { questions: SEED_CORE_QUESTIONS, exams: SEED_HOME_SUMMARY.starterLiveExams };
        return {
          questions: [...reg.questions, ...prev],
          exams: reg.exams,
        };
      }

      if (scope === 'all') {
        if (opts?.prioritizePrevious || opts?.fastMode) {
          const [reg, prev] = await Promise.all([loadReg(), loadPrev()]);
          return {
            questions: [...reg.questions, ...prev],
            exams: reg.exams,
          };
        }
        const regPromise = loadReg();
        const prevPromise = new Promise<Question[]>((resolve, reject) => {
          window.setTimeout(() => {
            loadPrev().then(resolve, reject);
          }, 450);
        });
        const [reg, prev] = await Promise.all([regPromise, prevPromise]);
        return {
          questions: [...reg.questions, ...prev],
          exams: reg.exams,
        };
      }

      return loadReg();
    },
    []
  );

  // Start gradual automatic loading of all questions right after initial Homepage paint (finishes within ~15-20s)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;
    let timerId = 0;

    const startGradualAutoLoad = () => {
      if (cancelled) return;
      void ensureSeedScope('all');
    };

    const rafId = window.requestAnimationFrame(() => {
      timerId = window.setTimeout(startGradualAutoLoad, 300);
    });

    const onAppInstalled = () => {
      if (regularSeedRef.current) {
        void writeOfflineBankCache(
          'regular',
          regularSeedRef.current.questions,
          regularSeedRef.current.exams
        );
      }
      if (previousSeedRef.current) {
        void writeOfflineBankCache('previous', previousSeedRef.current);
      }
    };
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      if (timerId) window.clearTimeout(timerId);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [ensureSeedScope]);

  // Prioritize remaining bank chunks immediately if user navigates away before trickle finishes
  useEffect(() => {
    if (route === 'previous_year') {
      void ensureSeedScope('all', { fastMode: true, prioritizePrevious: true });
    } else if (route === 'admin' || route === 'dashboard') {
      void ensureSeedScope('all', { fastMode: true });
    } else if (route !== 'home' && route !== 'job_circulars') {
      void ensureSeedScope('regular', { fastMode: true });
    }
  }, [route, ensureSeedScope]);

  // Merged segments, questions, exams, leaderboard, and user attempts
  const segments = useMemo(() => {
    const cloudMap = new Map(cloudSegments.map((s) => [s.id, s]));
    const merged = SEED_SEGMENTS.map((s) => (cloudMap.has(s.id) ? { ...s, ...cloudMap.get(s.id) } : s));
    cloudSegments.forEach((cs) => {
      if (!merged.some((ms) => ms.id === cs.id)) merged.push(cs);
    });
    return merged.sort((a, b) => (Number(a.order) || 99) - (Number(b.order) || 99));
  }, [cloudSegments]);

  const questions = useMemo(() => {
    if (cloudQuestions.length === 0 && deletedIds.size === 0) {
      return [...regularSeedQuestions, ...previousSeedQuestions];
    }
    const cloudIds = new Set<string>();
    const out: Question[] = [];
    for (const q of cloudQuestions) {
      cloudIds.add(q.id);
      if (!deletedIds.has(q.id)) out.push(q);
    }
    for (const q of regularSeedQuestions) {
      if (!cloudIds.has(q.id) && !deletedIds.has(q.id)) out.push(q);
    }
    for (const q of previousSeedQuestions) {
      if (!cloudIds.has(q.id) && !deletedIds.has(q.id)) out.push(q);
    }
    return out;
  }, [cloudQuestions, regularSeedQuestions, previousSeedQuestions, deletedIds]);

  const exams = useMemo(() => {
    const legacySmallSeedRe =
      /^exam-(bcs|primary|ntrca|bank|railway|govt|ministry|defence|prev|previous|other)-(live|practice|upcoming)-\d+$/;
    const seedExamById = new Map(regularSeedExams.map((e) => [e.id, e]));
    const filteredCloud = cloudExams
      .filter(
        (e) =>
          !deletedIds.has(e.id) &&
          !(legacySmallSeedRe.test(e.id) && (Number(e.totalQuestions) || 0) < 100)
      )
      .map((ce) => {
        const seedMatch = seedExamById.get(ce.id);
        if (seedMatch && seedMatch.questionIds.length > ce.questionIds.length) {
          return {
            ...ce,
            questionIds: seedMatch.questionIds,
            totalQuestions: seedMatch.totalQuestions,
            totalMarks: seedMatch.totalMarks,
            marksDistribution: seedMatch.marksDistribution,
            durationMinutes: seedMatch.durationMinutes,
            passingMarks: seedMatch.passingMarks,
            negativeMarkPerWrong: seedMatch.negativeMarkPerWrong,
            instructionsBn: seedMatch.instructionsBn,
            instructionsEn: seedMatch.instructionsEn,
          };
        }
        return ce;
      });
    const cloudIds = new Set(filteredCloud.map((e) => e.id));
    const localSeed = regularSeedExams.filter((e) => !cloudIds.has(e.id) && !deletedIds.has(e.id));
    return sortExamsBySerial([...filteredCloud, ...localSeed], segments);
  }, [cloudExams, regularSeedExams, deletedIds, segments]);

  const examStatusById = useMemo(() => {
    const map = new Map<string, Exam['status']>();
    exams.forEach((e) => map.set(e.id, e.status));
    return map;
  }, [exams]);

  const leaderboard = useMemo(() => {
    const map = new Map<string, ExamAttempt>();
    cloudLeaderboard.forEach((item) => {
      if (isAttemptFromLiveExam(item, examStatusById)) {
        map.set(item.id, item);
      }
    });
    localAttempts.forEach((item) => {
      if (!map.has(item.id) && isAttemptFromLiveExam(item, examStatusById)) {
        map.set(item.id, item);
      }
    });
    return Array.from(map.values());
  }, [cloudLeaderboard, localAttempts, examStatusById]);

  const userAttempts = useMemo(() => {
    const map = new Map<string, ExamAttempt>();
    cloudUserAttempts.forEach((a) => map.set(a.id, a));
    localAttempts.forEach((a) => {
      if (!map.has(a.id)) map.set(a.id, a);
    });
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
    );
  }, [cloudUserAttempts, localAttempts]);

  const examsRef = useRef<Exam[]>(exams);
  examsRef.current = exams;

  useEffect(() => {
    const targetId = pendingExamIdRef.current;
    if (!targetId) return;
    const target = exams.find((ex) => ex.id === targetId);
    if (target) {
      pendingExamIdRef.current = '';
      setSelectedExamForStart(target);
      return;
    }
    if (!regularLoaded && !loadingRegular) {
      void ensureSeedScope('regular', { fastMode: true });
    }
    if (!previousLoaded && !loadingPrevious) {
      void ensureSeedScope('previous', { fastMode: true });
    }
  }, [exams, regularLoaded, loadingRegular, previousLoaded, loadingPrevious, ensureSeedScope]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.title = getRouteDocumentTitle(route, lang, siteSettings.siteName || 'JOB EXAM PRO');
  }, [route, lang, siteSettings.siteName]);

  const ensureBrowserBackGuard = useCallback(() => {
    if (typeof window === 'undefined' || guardPushedRef.current) return;
    try {
      const curPath = currentBrowserUrlPath();
      window.history.pushState({ __jobExamGuard: true, path: curPath, ts: Date.now() }, '', curPath);
      guardPushedRef.current = true;
      guardPathRef.current = curPath;
    } catch {
      // ignore
    }
  }, []);

  const performRouteBack = useCallback((): boolean => {
    const prev = historyRef.current;
    guardPushedRef.current = false;
    guardPathRef.current = '';
    if (prev.length === 0) {
      if (routeRef.current !== 'home') {
        routeRef.current = 'home';
        setRoute('home');
        setHistory([]);
        replaceAppUrl(buildAppPath('home'));
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return true;
      }
      return false;
    }
    const last = prev[prev.length - 1];
    const nextHist = prev.slice(0, -1);
    historyRef.current = nextHist;
    routeRef.current = last.route;
    activeSegmentIdRef.current = last.segId;
    setHistory(nextHist);
    setRoute(last.route);
    setActiveSegmentId(last.segId);
    replaceAppUrl(
      buildAppPath(last.route, {
        segmentId: last.route === 'segment_detail' ? last.segId : undefined,
      })
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return true;
  }, []);

  const registerBackHandler = useCallback(
    (id: string, handler: () => boolean | void) => {
      backHandlersRef.current = backHandlersRef.current.filter((item) => item.id !== id);
      backHandlersRef.current.push({ id, handler });
      ensureBrowserBackGuard();
      return () => {
        backHandlersRef.current = backHandlersRef.current.filter((item) => item.id !== id);
      };
    },
    [ensureBrowserBackGuard]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const initPath = currentBrowserUrlPath();
    replaceAppUrl(initPath, { __jobExamRoot: true });

    const onPopState = () => {
      const nowPath = currentBrowserUrlPath();
      const wasGuardForSamePath = guardPushedRef.current && nowPath === guardPathRef.current;
      guardPushedRef.current = false;
      guardPathRef.current = '';

      if (wasGuardForSamePath) {
        const handlers = backHandlersRef.current;
        for (let i = handlers.length - 1; i >= 0; i--) {
          const res = handlers[i].handler();
          if (res !== false) {
            return;
          }
        }
        performRouteBack();
        return;
      }

      // Real URL change via browser Back/Forward
      const parsed = parseAppLocation(window.location.pathname, window.location.search);
      const nextRoute = parsed.route;
      routeRef.current = nextRoute;
      setRoute(nextRoute);

      if (parsed.segmentId) {
        activeSegmentIdRef.current = parsed.segmentId;
        setActiveSegmentId(parsed.segmentId);
      }
      if (
        nextRoute === 'reading' ||
        nextRoute === 'latest_questions' ||
        nextRoute === 'previous_year'
      ) {
        setReadingSegFilter(parsed.segmentId || 'all');
      }
      if (nextRoute === 'exam' || nextRoute === 'live_exams') {
        if (parsed.examId) {
          const matched = examsRef.current.find((ex) => ex.id === parsed.examId) || null;
          setSelectedExamForStart(matched);
          if (!matched) pendingExamIdRef.current = parsed.examId;
        } else {
          setSelectedExamForStart(null);
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [performRouteBack]);

  const navigate = (next: AppRoute, segId?: string) => {
    const curRoute = routeRef.current;
    const curSeg = activeSegmentIdRef.current;
    if (curRoute !== next || (segId && segId !== curSeg)) {
      if (next === 'home') {
        historyRef.current = [];
        setHistory([]);
      } else {
        const nextHist = [...historyRef.current, { route: curRoute, segId: curSeg }];
        historyRef.current = nextHist;
        setHistory(nextHist);
      }
    }
    const resolvedSeg = segId || curSeg;
    if (segId) {
      activeSegmentIdRef.current = segId;
      setActiveSegmentId(segId);
    }
    if (next === 'reading' || next === 'latest_questions' || next === 'previous_year') {
      if (!segId) setReadingSegFilter('all');
    }
    if (next === 'exam' || next === 'live_exams') {
      setSelectedExamForStart(null);
    }
    routeRef.current = next;
    setRoute(next);
    guardPushedRef.current = false;
    guardPathRef.current = '';
    const nextPath = buildAppPath(next, {
      segmentId:
        next === 'segment_detail'
          ? resolvedSeg
          : (next === 'reading' || next === 'latest_questions' || next === 'previous_year') && segId
            ? segId
            : undefined,
    });
    pushAppUrl(nextPath, { route: next, segId: resolvedSeg });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goBack = () => {
    if (typeof window !== 'undefined' && historyRef.current.length > 0) {
      try {
        window.history.back();
        return;
      } catch {
        // fallback below
      }
    }
    performRouteBack();
  };

  const launchReadingForSegment = (segId: string) => {
    const nextHist = [...historyRef.current, { route: routeRef.current, segId: activeSegmentIdRef.current }];
    historyRef.current = nextHist;
    routeRef.current = 'reading';
    setHistory(nextHist);
    setReadingSegFilter(segId || 'all');
    setRoute('reading');
    guardPushedRef.current = false;
    guardPathRef.current = '';
    pushAppUrl(buildAppPath('reading', { segmentId: segId || 'all' }), {
      route: 'reading',
      segId: segId || 'all',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openExamInstructions = (exam: Exam) => {
    const nextHist = [...historyRef.current, { route: routeRef.current, segId: activeSegmentIdRef.current }];
    historyRef.current = nextHist;
    routeRef.current = 'exam';
    setHistory(nextHist);
    setSelectedExamForStart(exam);
    setRoute('exam');
    guardPushedRef.current = false;
    guardPathRef.current = '';
    pushAppUrl(buildAppPath('exam', { examId: exam.id }), {
      route: 'exam',
      examId: exam.id,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleLanguage = () => {
    const nextLang = lang === 'bn' ? 'en' : 'bn';
    setLang(nextLang);
    if (user) {
      syncUserProfileDoc(user, {
        name: profile.name,
        targetSegmentId: profile.targetSegmentId,
        bookmarkedIds: profile.bookmarkedIds,
        studiedIds: profile.studiedIds,
        preferredLanguage: nextLang,
      }).catch(() => {});
    }
  };

  const signInWithGoogle = async (
    selectAccount = false,
    loginIntent: 'user' | 'admin' = 'user'
  ): Promise<User | null> => {
    try {
      const signedUser = await signInWithGooglePopup(selectAccount);
      if (loginIntent === 'admin') {
        const isAllowedAdmin = await checkUserIsFirestoreAdmin(signedUser);
        if (!isAllowedAdmin) {
          await signOutFirebase();
          setIsCloudAdmin(false);
          const deniedMsg = bn(
            `${signedUser.email || 'এই অ্যাকাউন্ট'} অনুমোদিত অ্যাডমিন নয়। অ্যাডমিন অ্যাক্সেস শুধুমাত্র অনুমোদিত অ্যাডমিন অ্যাকাউন্টের জন্য; সাধারণ ব্যবহারের জন্য শিক্ষার্থী লগইন ব্যবহার করুন।`,
            `${signedUser.email || 'This account'} is not an authorized Admin. Please use Student Login for regular access.`
          );
          setAuthErrorHint(deniedMsg);
          showToast(deniedMsg, 'error');
          return null;
        }
        setIsCloudAdmin(true);
        setAuthErrorHint('');
        showToast(bn('অ্যাডমিন Google লগইন সফল হয়েছে!', 'Signed in as Admin!'), 'success');
        return signedUser;
      }

      setAuthErrorHint('');
      showToast(bn('শিক্ষার্থী হিসেবে Google লগইন সফল হয়েছে!', 'Signed in as Student with Google!'), 'success');
      return signedUser;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : String(err);
      if (code === 'auth/unauthorized-domain') {
        const hint = bn(
          `ডোমেইন '${window.location.hostname}' এখনো Firebase Authorized Domains-এ যুক্ত করা হয়নি। Firebase Console > Authentication > Settings > Authorized domains-এ এটি যুক্ত করুন।`,
          `Domain '${window.location.hostname}' is not in Firebase Authorized Domains yet.`
        );
        setAuthErrorHint(hint);
        showToast(hint, 'error');
      } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        showToast(bn(`Google সাইন-ইন ব্যর্থ: ${msg}`, `Google Sign-In failed: ${msg}`), 'error');
      }
      return null;
    }
  };

  const formatEmailAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : String(err);
    if (code === 'auth/operation-not-allowed') {
      return bn(
        'Email/Password লগইন চালু করতে Firebase Console > Authentication > Sign-in method > Email/Password অন করুন। (অথবা এই ইমেইল Google অ্যাকাউন্টে যুক্ত থাকলে উপরের Google বাটন ব্যবহার করুন।)',
        'Enable Email/Password in Firebase Console > Authentication > Sign-in method > Email/Password (or use the Google button above if linked).'
      );
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return bn(
        'ইমেইল বা পাসওয়ার্ড সঠিক নয়। নতুন অ্যাকাউন্ট তৈরি করতে "নতুন অ্যাকাউন্ট" ট্যাব ব্যবহার করুন।',
        'Invalid email or password. Switch to "Create Account" if you have not registered yet.'
      );
    }
    if (code === 'auth/email-already-in-use') {
      return bn(
        'এই ইমেইল দিয়ে ইতিমধ্যে অ্যাকাউন্ট রয়েছে। "সাইন-ইন" ট্যাব থেকে লগইন করুন।',
        'An account already exists with this email. Switch to Sign In.'
      );
    }
    if (code === 'auth/weak-password') {
      return bn(
        'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।',
        'Password must be at least 6 characters.'
      );
    }
    if (code === 'auth/invalid-email') {
      return bn('সঠিক ইমেইল ঠিকানা লিখুন।', 'Please enter a valid email address.');
    }
    if (code === 'auth/too-many-requests') {
      return bn(
        'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
        'Too many attempts. Please wait a moment and try again.'
      );
    }
    return bn(`লগইন ব্যর্থ হয়েছে: ${msg}`, `Sign-in failed: ${msg}`);
  };

  const signInWithEmail = async (
    email: string,
    password: string,
    loginIntent: 'user' | 'admin' = 'user'
  ): Promise<{ user: User | null; needsVerification?: boolean }> => {
    try {
      const signedUser = await signInWithEmailPassword(email, password);
      if (!signedUser.emailVerified) {
        if (loginIntent === 'admin' && !isBuiltInAdminEmail(signedUser.email)) {
          await signOutFirebase();
          setIsCloudAdmin(false);
          const deniedMsg = bn(
            `${signedUser.email || 'এই অ্যাকাউন্ট'} অনুমোদিত অ্যাডমিন নয়।`,
            `${signedUser.email || 'This account'} is not an authorized Admin.`
          );
          setAuthErrorHint(deniedMsg);
          showToast(deniedMsg, 'error');
          return { user: null };
        }
        const hint = bn(
          'অ্যাডমিন/ক্লাউড অ্যাক্সেসের আগে আপনার ইমেইল ভেরিফাই করুন। নিচের বাটন থেকে ভেরিফিকেশন লিংক পাঠিয়ে ইনবক্স থেকে কনফার্ম করুন।',
          'Please verify your email address before accessing Admin/cloud features.'
        );
        setAuthErrorHint(hint);
        return { user: signedUser, needsVerification: true };
      }

      if (loginIntent === 'admin') {
        const isAllowedAdmin = await checkUserIsFirestoreAdmin(signedUser);
        if (!isAllowedAdmin) {
          await signOutFirebase();
          setIsCloudAdmin(false);
          const deniedMsg = bn(
            `${signedUser.email || 'এই অ্যাকাউন্ট'} অনুমোদিত অ্যাডমিন নয়।`,
            `${signedUser.email || 'This account'} is not an authorized Admin.`
          );
          setAuthErrorHint(deniedMsg);
          showToast(deniedMsg, 'error');
          return { user: null };
        }
        setIsCloudAdmin(true);
        setAuthErrorHint('');
        showToast(bn('অ্যাডমিন লগইন সফল হয়েছে!', 'Signed in as Admin!'), 'success');
        return { user: signedUser };
      }

      setAuthErrorHint('');
      showToast(bn('ইমেইল দিয়ে লগইন সফল হয়েছে!', 'Signed in successfully!'), 'success');
      return { user: signedUser };
    } catch (err: unknown) {
      const hint = formatEmailAuthError(err);
      setAuthErrorHint(hint);
      showToast(hint, 'error');
      return { user: null };
    }
  };

  const registerWithEmail = async (
    email: string,
    password: string,
    loginIntent: 'user' | 'admin' = 'user'
  ): Promise<{ user: User | null; needsVerification?: boolean }> => {
    try {
      const cleanEmail = normalizeAdminEmail(email);
      if (loginIntent === 'admin' && !isBuiltInAdminEmail(cleanEmail)) {
        const deniedMsg = bn(
          'অ্যাডমিন রেজিস্ট্রেশন শুধুমাত্র অনুমোদিত অ্যাডমিন ইমেইলের জন্য। শিক্ষার্থী হিসেবে একাউন্ট খুলতে শিক্ষার্থী লগইনে যান।',
          'Admin sign-up is restricted to pre-authorized admin emails. Switch to Student Login to register.'
        );
        setAuthErrorHint(deniedMsg);
        showToast(deniedMsg, 'error');
        return { user: null };
      }
      const createdUser = await registerWithEmailPassword(cleanEmail, password);
      const hint = bn(
        `${cleanEmail} ঠিকানায় ভেরিফিকেশন ইমেইল পাঠানো হয়েছে। ইনবক্স (বা Spam ফোল্ডার) থেকে লিংকে ক্লিক করে নিচের "ভেরিফাই সম্পন্ন" বাটনে চাপ দিন।`,
        `Verification email sent to ${cleanEmail}. Click the link in your inbox, then tap "I've Verified".`
      );
      setAuthErrorHint(hint);
      showToast(bn('ভেরিফিকেশন ইমেইল পাঠানো হয়েছে!', 'Verification email sent!'), 'success');
      return { user: createdUser, needsVerification: !createdUser.emailVerified };
    } catch (err: unknown) {
      const hint = formatEmailAuthError(err);
      setAuthErrorHint(hint);
      showToast(hint, 'error');
      return { user: null };
    }
  };

  const resendVerificationEmail = async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    try {
      await resendEmailVerificationLink(auth.currentUser);
      showToast(
        bn('ভেরিফিকেশন ইমেইল আবার পাঠানো হয়েছে! ইনবক্স চেক করুন।', 'Verification email resent! Check your inbox.'),
        'success'
      );
      return true;
    } catch (err: unknown) {
      const hint = formatEmailAuthError(err);
      setAuthErrorHint(hint);
      showToast(hint, 'error');
      return false;
    }
  };

  const refreshEmailVerification = async (loginIntent: 'user' | 'admin' = 'user'): Promise<boolean> => {
    if (!auth.currentUser) return false;
    try {
      const refreshed = await reloadFirebaseUser(auth.currentUser);
      setUser(refreshed);
      if (!refreshed.emailVerified) {
        const hint = bn(
          'ইমেইল এখনো ভেরিফাই হয়নি। ইনবক্সের লিংকে ক্লিক করে আবার চেষ্টা করুন।',
          'Email is not verified yet. Please click the verification link in your inbox first.'
        );
        setAuthErrorHint(hint);
        showToast(hint, 'info');
        return false;
      }
      if (loginIntent === 'admin') {
        const isAllowedAdmin = await checkUserIsFirestoreAdmin(refreshed);
        if (!isAllowedAdmin) {
          await signOutFirebase();
          setIsCloudAdmin(false);
          const deniedMsg = bn(
            `${refreshed.email || 'এই অ্যাকাউন্ট'} অনুমোদিত অ্যাডমিন নয়।`,
            `${refreshed.email || 'This account'} is not an authorized Admin.`
          );
          setAuthErrorHint(deniedMsg);
          showToast(deniedMsg, 'error');
          return false;
        }
        setIsCloudAdmin(true);
        showToast(bn('ইমেইল ভেরিফাইড! অ্যাডমিন প্যানেলে স্বাগতম।', 'Email verified! Welcome to Admin Panel.'), 'success');
      } else {
        showToast(bn('ইমেইল ভেরিফাই সম্পন্ন হয়েছে!', 'Email verified successfully!'), 'success');
      }
      setAuthErrorHint('');
      return true;
    } catch (err: unknown) {
      const hint = formatEmailAuthError(err);
      showToast(hint, 'error');
      return false;
    }
  };

  const sendPasswordReset = async (email: string): Promise<boolean> => {
    if (!isValidAdminEmailFormat(normalizeAdminEmail(email))) {
      showToast(bn('সঠিক ইমেইল ঠিকানা লিখুন।', 'Please enter a valid email address.'), 'error');
      return false;
    }
    try {
      await sendPasswordResetForEmail(email);
      showToast(
        bn('পাসওয়ার্ড রিসেট লিংক ইমেইলে পাঠানো হয়েছে!', 'Password reset link sent to your email!'),
        'success'
      );
      return true;
    } catch (err: unknown) {
      const hint = formatEmailAuthError(err);
      setAuthErrorHint(hint);
      showToast(hint, 'error');
      return false;
    }
  };

  const signOutUser = async () => {
    await signOutFirebase();
    setProfile((prev) => ({ ...prev, email: undefined, photoURL: undefined, role: undefined }));
    showToast(bn('সাইন-আউট সম্পন্ন হয়েছে।', 'Signed out successfully.'), 'info');
  };

  const updateProfile = async (name: string, targetSegmentId: string) => {
    const cleanName = name.trim() || profile.name;
    const nextProfile: UserProfile = {
      ...profile,
      name: cleanName,
      targetSegmentId: targetSegmentId || profile.targetSegmentId,
    };
    setProfile(nextProfile);
    if (user) {
      try {
        await syncUserProfileDoc(user, {
          name: nextProfile.name,
          targetSegmentId: nextProfile.targetSegmentId,
          bookmarkedIds: nextProfile.bookmarkedIds,
          studiedIds: nextProfile.studiedIds,
          preferredLanguage: lang,
        });
        showToast(bn('প্রোফাইল ক্লাউডে সংরক্ষিত হয়েছে!', 'Profile saved to cloud!'), 'success');
      } catch (err) {
        showToast(formatFriendlyFirestoreError(err, lang), 'error');
      }
    } else {
      showToast(bn('প্রোফাইল আপডেট হয়েছে (লগইন করলে ক্লাউডে সেভ হবে)।', 'Profile updated locally.'), 'success');
    }
  };

  const toggleBookmark = async (qId: string) => {
    const exists = profile.bookmarkedIds.includes(qId);
    const nextBookmarks = exists
      ? profile.bookmarkedIds.filter((id) => id !== qId)
      : [qId, ...profile.bookmarkedIds].slice(0, 500);
    setProfile((prev) => ({ ...prev, bookmarkedIds: nextBookmarks }));
    if (user) {
      syncUserProfileDoc(user, {
        name: profile.name,
        targetSegmentId: profile.targetSegmentId,
        bookmarkedIds: nextBookmarks,
        studiedIds: profile.studiedIds,
        preferredLanguage: lang,
      }).catch(() => {});
    }
  };

  const markStudied = async (qId: string) => {
    if (profile.studiedIds.includes(qId)) return;
    const nextStudied = [qId, ...profile.studiedIds].slice(0, 1000);
    setProfile((prev) => ({ ...prev, studiedIds: nextStudied }));
    if (user) {
      syncUserProfileDoc(user, {
        name: profile.name,
        targetSegmentId: profile.targetSegmentId,
        bookmarkedIds: profile.bookmarkedIds,
        studiedIds: nextStudied,
        preferredLanguage: lang,
      }).catch(() => {});
    }
  };

  const recordExamAttempt = async (attempt: ExamAttempt) => {
    const resolvedStatus = attempt.examStatus ?? examStatusById.get(attempt.examId) ?? 'practice';
    const normalizedAttempt: ExamAttempt = { ...attempt, examStatus: resolvedStatus };
    const isLive = isAttemptFromLiveExam(normalizedAttempt, examStatusById);

    setLocalAttempts((prev) => [normalizedAttempt, ...prev]);
    if (user && user.emailVerified) {
      try {
        await saveAttemptAndLeaderboardToFirestore(normalizedAttempt, user);
        setLocalAttempts((prev) =>
          prev.map((a) => (a.id === normalizedAttempt.id ? { ...a, cloudSynced: true, uid: user.uid } : a))
        );
        pendingAttemptRef.current = null;
        setPendingLeaderboardAttempt(null);
        setPendingProfileAttempt(null);
      } catch (err) {
        pendingAttemptRef.current = normalizedAttempt;
        if (isLive) {
          setPendingLeaderboardAttempt(normalizedAttempt);
          setPendingProfileAttempt(null);
        } else {
          setPendingLeaderboardAttempt(null);
          setPendingProfileAttempt(normalizedAttempt);
        }
        showToast(formatFriendlyFirestoreError(err, lang), 'error');
      }
    } else {
      pendingAttemptRef.current = normalizedAttempt;
      if (isLive) {
        setPendingLeaderboardAttempt(normalizedAttempt);
        setPendingProfileAttempt(null);
      } else {
        setPendingLeaderboardAttempt(null);
        setPendingProfileAttempt(normalizedAttempt);
      }
    }
  };

  const publishPendingAttempt = async () => {
    if (!pendingLeaderboardAttempt) return;
    const signedUser = user || (await signInWithGoogle(false));
    if (signedUser && signedUser.emailVerified) {
      try {
        await saveAttemptAndLeaderboardToFirestore(pendingLeaderboardAttempt, signedUser);
        setLocalAttempts((prev) =>
          prev.map((a) =>
            a.id === pendingLeaderboardAttempt.id ? { ...a, cloudSynced: true, uid: signedUser.uid } : a
          )
        );
        pendingAttemptRef.current = null;
        setPendingLeaderboardAttempt(null);
        setPendingProfileAttempt(null);
        showToast(bn('আপনার স্কোর গ্লোবাল লিডারবোর্ড ও প্রোফাইলে যুক্ত হয়েছে!', 'Score published to Global Leaderboard & Profile!'), 'success');
      } catch (err) {
        showToast(formatFriendlyFirestoreError(err, lang), 'error');
      }
    }
  };

  const savePendingProfileAttempt = async () => {
    if (!pendingProfileAttempt) return;
    const signedUser = user || (await signInWithGoogle(false));
    if (signedUser && signedUser.emailVerified) {
      try {
        await saveAttemptAndLeaderboardToFirestore(pendingProfileAttempt, signedUser);
        setLocalAttempts((prev) =>
          prev.map((a) =>
            a.id === pendingProfileAttempt.id ? { ...a, cloudSynced: true, uid: signedUser.uid } : a
          )
        );
        pendingAttemptRef.current = null;
        setPendingProfileAttempt(null);
        showToast(bn('আপনার পরীক্ষার ফলাফল প্রোফাইলে সেভ হয়েছে!', 'Score saved to your Profile!'), 'success');
      } catch (err) {
        showToast(formatFriendlyFirestoreError(err, lang), 'error');
      }
    }
  };

  const publishQuestionsAndExam = async (
    newQs: Question[],
    newExam: Exam,
    opts?: { isRepublish?: boolean }
  ): Promise<boolean> => {
    if (!user || !isAdmin) {
      showToast(bn('অ্যাডমিন Google অ্যাকাউন্ট দিয়ে সাইন-ইন করুন।', 'Sign in with authorized admin Google account.'), 'error');
      return false;
    }
    try {
      const cloudQMap = new Map<string, Question>();
      cloudQuestions.forEach((cq) => {
        cloudQMap.set(sanitizeDocId(cq.id, 'q'), cq);
      });
      const cloudExamMap = new Map<string, Exam>();
      cloudExams.forEach((ce) => {
        cloudExamMap.set(sanitizeDocId(ce.id, 'exam'), ce);
      });

      const examDocId = sanitizeDocId(newExam.id, 'exam');
      let existingExam = cloudExamMap.get(examDocId);
      let examAuthorUid = existingExam?._fbAuthorUid || '';
      let examCreatedAt: unknown = existingExam?._fbCreatedAt || null;
      let examExistsInCloud = Boolean(existingExam?.fromFirestore && examAuthorUid && examCreatedAt);

      if (!examExistsInCloud && opts?.isRepublish) {
        try {
          const exSnap = await getDoc(doc(db, 'exams', examDocId));
          if (exSnap.exists()) {
            const d = exSnap.data();
            examAuthorUid = String(d.authorUid || user.uid);
            examCreatedAt = d.createdAt || null;
            examExistsInCloud = Boolean(examCreatedAt);
          }
        } catch {
          // ignore probe error, fallback below
        }
      }

      const missingQuestionRefs: Array<{ qDocId: string }> = [];
      if (opts?.isRepublish || examExistsInCloud) {
        newQs.forEach((q) => {
          const qDocId = sanitizeDocId(q.id, 'q');
          const cq = cloudQMap.get(qDocId);
          if (!cq?.fromFirestore || !cq._fbAuthorUid || !cq._fbCreatedAt) {
            missingQuestionRefs.push({ qDocId });
          }
        });
      }

      const fetchedQMeta = new Map<string, { authorUid: string; createdAt: unknown }>();
      for (let i = 0; i < missingQuestionRefs.length; i += 25) {
        const slice = missingQuestionRefs.slice(i, i + 25);
        await Promise.all(
          slice.map(async ({ qDocId }) => {
            try {
              const qSnap = await getDoc(doc(db, 'questions', qDocId));
              if (qSnap.exists()) {
                const d = qSnap.data();
                if (d.createdAt) {
                  fetchedQMeta.set(qDocId, {
                    authorUid: String(d.authorUid || user.uid),
                    createdAt: d.createdAt,
                  });
                }
              }
            } catch {
              // treat as new if unreadable
            }
          })
        );
      }

      const ops: BatchOp[] = newQs.map((q) => {
        const qDocId = sanitizeDocId(q.id, 'q');
        const cq = cloudQMap.get(qDocId);
        const fromState = Boolean(cq?.fromFirestore && cq._fbAuthorUid && cq._fbCreatedAt);
        const fromFetch = fetchedQMeta.get(qDocId);
        const isQUpdate = fromState || Boolean(fromFetch);
        const qAuthor = fromState ? cq!._fbAuthorUid! : fromFetch ? fromFetch.authorUid : user.uid;
        const qCreatedAt = fromState ? cq!._fbCreatedAt : fromFetch ? fromFetch.createdAt : null;

        return {
          type: isQUpdate ? 'update' : 'set',
          path: `questions/${qDocId}`,
          data: toFirestoreQuestionPayload(q, qAuthor, qCreatedAt, isQUpdate),
        };
      });

      ops.push({
        type: examExistsInCloud ? 'update' : 'set',
        path: `exams/${examDocId}`,
        data: toFirestoreExamPayload(
          newExam,
          examExistsInCloud ? examAuthorUid : user.uid,
          examExistsInCloud ? examCreatedAt : null,
          examExistsInCloud
        ),
      });

      await commitBatchOps(ops);
      void refreshCloudCatalog(['questions', 'exams']);
      return true;
    } catch (err) {
      showToast(formatFriendlyFirestoreError(err, lang), 'error');
      return false;
    }
  };

  const updateQuestion = async (q: Question): Promise<boolean> => {
    if (!user || !isAdmin) return false;
    const qId = sanitizeDocId(q.id, 'q');
    try {
      const isExistingCloud = Boolean(q.fromFirestore && q._fbAuthorUid && q._fbCreatedAt);
      const payload = toFirestoreQuestionPayload(
        q,
        isExistingCloud ? q._fbAuthorUid! : user.uid,
        isExistingCloud ? q._fbCreatedAt : null,
        isExistingCloud
      );
      await commitBatchOps([
        {
          type: isExistingCloud ? 'update' : 'set',
          path: `questions/${qId}`,
          data: payload,
        },
      ]);
      void refreshCloudCatalog(['questions']);
      showToast(bn('প্রশ্ন আপডেট হয়েছে!', 'Question updated!'), 'success');
      return true;
    } catch (err) {
      showToast(formatFriendlyFirestoreError(err, lang), 'error');
      return false;
    }
  };

  const deleteQuestion = async (questionId: string): Promise<boolean> => {
    if (!user || !isAdmin) return false;
    const target = questions.find((q) => q.id === questionId);
    setDeletedIds((prev) => new Set(prev).add(questionId));
    if (target?.fromFirestore) {
      try {
        await deleteQuestionDoc(questionId);
        void refreshCloudCatalog(['questions']);
        showToast(bn('প্রশ্ন মুছে ফেলা হয়েছে।', 'Question deleted.'), 'info');
        return true;
      } catch (err) {
        showToast(formatFriendlyFirestoreError(err, lang), 'error');
        return false;
      }
    }
    showToast(bn('প্রশ্ন তালিকা থেকে সরানো হয়েছে।', 'Question removed.'), 'info');
    return true;
  };

  const updateExamAndQuestions = async (exam: Exam, updatedQuestions: Question[]): Promise<boolean> => {
    if (!user || !isAdmin) return false;
    try {
      const ops: BatchOp[] = [];
      const exCloud = Boolean(exam.fromFirestore && exam._fbAuthorUid && exam._fbCreatedAt);
      ops.push({
        type: exCloud ? 'update' : 'set',
        path: `exams/${sanitizeDocId(exam.id, 'exam')}`,
        data: toFirestoreExamPayload(
          exam,
          exCloud ? exam._fbAuthorUid! : user.uid,
          exCloud ? exam._fbCreatedAt : null,
          exCloud
        ),
      });
      updatedQuestions.forEach((uq) => {
        const qCloud = Boolean(uq.fromFirestore && uq._fbAuthorUid && uq._fbCreatedAt);
        ops.push({
          type: qCloud ? 'update' : 'set',
          path: `questions/${sanitizeDocId(uq.id, 'q')}`,
          data: toFirestoreQuestionPayload(
            uq,
            qCloud ? uq._fbAuthorUid! : user.uid,
            qCloud ? uq._fbCreatedAt : null,
            qCloud
          ),
        });
      });
      await commitBatchOps(ops);
      void refreshCloudCatalog(['questions', 'exams']);
      showToast(bn('পরীক্ষার তথ্য সংরক্ষিত হয়েছে!', 'Exam metadata updated!'), 'success');
      return true;
    } catch (err) {
      showToast(formatFriendlyFirestoreError(err, lang), 'error');
      return false;
    }
  };

  const updateExamStatus = async (exam: Exam, nextStatus: Exam['status']): Promise<boolean> => {
    if (!user || !isAdmin) {
      showToast(
        bn('অ্যাডমিন Google অ্যাকাউন্ট দিয়ে সাইন-ইন করুন।', 'Sign in with an authorized admin Google account.'),
        'error'
      );
      return false;
    }
    try {
      const examDocId = sanitizeDocId(exam.id, 'exam');
      let resolvedExam = exam;
      if (!resolvedExam.questionIds || resolvedExam.questionIds.length === 0) {
        const reg = await ensureSeedScope('regular', { fastMode: true });
        const matched = reg.exams.find((e) => e.id === exam.id);
        if (matched && matched.questionIds.length > 0) {
          resolvedExam = matched;
        }
      }

      const cloudMatch = cloudExams.find((ce) => sanitizeDocId(ce.id, 'exam') === examDocId);
      let isUpdate = Boolean(cloudMatch?.fromFirestore && cloudMatch._fbAuthorUid && cloudMatch._fbCreatedAt);
      let authorUid = isUpdate ? cloudMatch!._fbAuthorUid! : user.uid;
      let createdAt: unknown = isUpdate ? cloudMatch!._fbCreatedAt : null;

      if (!isUpdate) {
        try {
          const exSnap = await getDoc(doc(db, 'exams', examDocId));
          if (exSnap.exists()) {
            const d = exSnap.data();
            if (d.createdAt) {
              isUpdate = true;
              authorUid = String(d.authorUid || user.uid);
              createdAt = d.createdAt;
            }
          }
        } catch {
          // treat as new override doc
        }
      }

      const nextExam: Exam = {
        ...resolvedExam,
        status: nextStatus,
        featured: nextStatus === 'live' ? true : resolvedExam.featured,
      };

      const payload = toFirestoreExamPayload(nextExam, authorUid, createdAt, isUpdate);
      await commitBatchOps([
        {
          type: isUpdate ? 'update' : 'set',
          path: `exams/${examDocId}`,
          data: payload,
        },
      ]);
      void refreshCloudCatalog(['exams']);

      const statusLabelBn =
        nextStatus === 'live'
          ? 'লাইভ এক্সাম'
          : nextStatus === 'practice'
            ? 'প্র্যাকটিস'
            : nextStatus === 'upcoming'
              ? 'আসন্ন (Upcoming)'
              : 'আর্কাইভ';

      showToast(
        nextStatus === 'live'
          ? bn(`"${nextExam.titleBn}" এখন লাইভ এক্সাম হিসেবে ঘোষিত হয়েছে!`, `"${nextExam.titleEn}" is now declared a Live Exam!`)
          : bn(`"${nextExam.titleBn}" এখন "${statusLabelBn}" হিসেবে সেট করা হয়েছে।`, `"${nextExam.titleEn}" status changed to ${nextStatus}.`),
        'success'
      );
      return true;
    } catch (err) {
      showToast(formatFriendlyFirestoreError(err, lang), 'error');
      return false;
    }
  };

  const batchUpdateQuestionExplanations = async (updatedQuestions: Question[]): Promise<boolean> => {
    if (!user || !isAdmin || !updatedQuestions.length) return false;
    try {
      const ops: BatchOp[] = updatedQuestions.map((uq) => {
        const qCloud = Boolean(uq.fromFirestore && uq._fbAuthorUid && uq._fbCreatedAt);
        return {
          type: qCloud ? 'update' : 'set',
          path: `questions/${sanitizeDocId(uq.id, 'q')}`,
          data: toFirestoreQuestionPayload(
            uq,
            qCloud ? uq._fbAuthorUid! : user.uid,
            qCloud ? uq._fbCreatedAt : null,
            qCloud
          ),
        };
      });
      await commitBatchOps(ops);
      void refreshCloudCatalog(['questions']);
      return true;
    } catch (err) {
      showToast(formatFriendlyFirestoreError(err, lang), 'error');
      return false;
    }
  };

  const updateSiteSettings = async (next: Partial<SiteSettings>): Promise<boolean> => {
    if (!user || !isAdmin) return false;
    const merged: SiteSettings = { ...siteSettings, ...next };
    try {
      await saveSiteSettingsToFirestore(merged);
      setSiteSettings(merged);
      showToast(bn('APK ও সাইট সেটিংস সংরক্ষিত হয়েছে!', 'APK & site settings saved!'), 'success');
      return true;
    } catch (err) {
      showToast(formatFriendlyFirestoreError(err, lang), 'error');
      return false;
    }
  };

  const addAdminByEmail = async (emailRaw: string, displayNameRaw?: string): Promise<boolean> => {
    if (!user || !isAdmin) {
      showToast(bn('অ্যাডমিন Google অ্যাকাউন্ট দিয়ে সাইন-ইন করুন।', 'Sign in with an authorized admin Google account.'), 'error');
      return false;
    }
    const email = normalizeAdminEmail(emailRaw);
    if (!isValidAdminEmailFormat(email)) {
      showToast(bn('সঠিক ইমেইল ঠিকানা লিখুন।', 'Please enter a valid email address.'), 'error');
      return false;
    }
    if (isBuiltInAdminEmail(email)) {
      showToast(bn('এই ইমেইলটি আগে থেকেই স্থায়ী অ্যাডমিন।', 'This email is already a built-in admin.'), 'info');
      return false;
    }
    if (adminEmails.some((a) => normalizeAdminEmail(a.email) === email)) {
      showToast(bn('এই ইমেইলটি ইতিমধ্যে অ্যাডমিন তালিকায় রয়েছে।', 'This email is already in the admin list.'), 'info');
      return false;
    }
    const currentCoAdmins = adminEmails.filter(
      (a) => !isBuiltInAdminEmail(a.email)
    );
    if (currentCoAdmins.length >= MAX_CO_ADMINS) {
      showToast(
        bn(
          `সর্বোচ্চ ${MAX_TOTAL_ADMINS} জন অ্যাডমিন অনুমোদিত (${AUTHORIZED_ADMIN_EMAILS.length} জন স্থায়ী ও ${MAX_CO_ADMINS} জন সহকারী)। নতুন কাউকে যুক্ত করতে হলে আগের সহকারী অ্যাডমিনকে আগে সরান।`,
          `Maximum ${MAX_TOTAL_ADMINS} admins allowed (${AUTHORIZED_ADMIN_EMAILS.length} built-in + ${MAX_CO_ADMINS} co-admin). Remove the existing co-admin first.`
        ),
        'error'
      );
      return false;
    }
    try {
      await addAdminEmailDoc(email, displayNameRaw || '', user);
      showToast(bn(`${email} কে অ্যাডমিন হিসেবে যুক্ত করা হয়েছে!`, `Added ${email} as admin!`), 'success');
      return true;
    } catch (err) {
      showToast(formatFriendlyFirestoreError(err, lang), 'error');
      return false;
    }
  };

  const removeAdminByEmail = async (emailRaw: string): Promise<boolean> => {
    if (!user || !isAdmin) return false;
    const email = normalizeAdminEmail(emailRaw);
    if (isBuiltInAdminEmail(email)) {
      showToast(bn('স্থায়ী অ্যাডমিনকে সরানো যাবে না।', 'Built-in admins cannot be removed.'), 'error');
      return false;
    }
    try {
      await removeAdminEmailDoc(email);
      showToast(bn(`${email} কে অ্যাডমিন তালিকা থেকে সরানো হয়েছে।`, `Removed ${email} from admin team.`), 'info');
      return true;
    } catch (err) {
      showToast(formatFriendlyFirestoreError(err, lang), 'error');
      return false;
    }
  };

  const seedDefaults = async (): Promise<boolean> => {
    if (!user || !isAdmin) return false;
    try {
      showToast(bn('ডিফল্ট ডেটা লোড ও Firebase-এ আপলোড হচ্ছে...', 'Loading & uploading default data to Firebase...'), 'info');
      const fullSeed = await ensureSeedScope('all');
      await seedDefaultsToFirestore(user, SEED_SEGMENTS, fullSeed.questions, fullSeed.exams);
      void refreshCloudCatalog(['segments', 'questions', 'exams']);
      showToast(bn('সব ডিফল্ট বিভাগ, প্রশ্ন ও পরীক্ষা ক্লাউডে সংরক্ষিত হয়েছে!', 'Default data synced to Firebase!'), 'success');
      return true;
    } catch (err) {
      showToast(formatFriendlyFirestoreError(err, lang), 'error');
      return false;
    }
  };

  const activeNotifications = useMemo(
    () => cloudNotifications.filter((n) => n.active),
    [cloudNotifications]
  );

  const unreadNotificationCount = useMemo(() => {
    const readSet = new Set(readNotificationIds);
    return activeNotifications.filter((n) => !readSet.has(n.id)).length;
  }, [activeNotifications, readNotificationIds]);

  const markNotificationRead = useCallback((notifId: string) => {
    setReadNotificationIds((prev) => {
      if (prev.includes(notifId)) return prev;
      const next = [notifId, ...prev].slice(0, 200);
      try {
        localStorage.setItem(READ_NOTIFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setReadNotificationIds((prev) => {
      const merged = Array.from(new Set([...activeNotifications.map((n) => n.id), ...prev])).slice(0, 200);
      try {
        localStorage.setItem(READ_NOTIFS_STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // ignore
      }
      return merged;
    });
  }, [activeNotifications]);

  const toggleBrowserNotifications = async (enabled: boolean): Promise<boolean> => {
    if (!enabled) {
      setBrowserNotifEnabled(false);
      try {
        localStorage.setItem(BROWSER_NOTIF_STORAGE_KEY, 'false');
      } catch {
        // ignore
      }
      showToast(bn('ডিভাইস নোটিফিকেশন অ্যালার্ট বন্ধ করা হয়েছে।', 'Device notification alerts turned off.'), 'info');
      return false;
    }

    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast(
        bn('আপনার ব্রাউজারে ডিভাইস নোটিফিকেশন সাপোর্ট করে না।', 'Browser notifications are not supported here.'),
        'error'
      );
      return false;
    }

    let perm = Notification.permission;
    if (perm === 'default') {
      try {
        perm = await Notification.requestPermission();
      } catch {
        perm = Notification.permission;
      }
    }
    if (perm !== 'granted') {
      setBrowserNotifEnabled(false);
      try {
        localStorage.setItem(BROWSER_NOTIF_STORAGE_KEY, 'false');
      } catch {
        // ignore
      }
      showToast(
        bn(
          'ব্রাউজার সেটিংস থেকে নোটিফিকেশন পারমিশন Allow করুন।',
          'Please allow notification permission in your browser settings.'
        ),
        'error'
      );
      return false;
    }

    setBrowserNotifEnabled(true);
    try {
      localStorage.setItem(BROWSER_NOTIF_STORAGE_KEY, 'true');
    } catch {
      // ignore
    }
    showToast(bn('ডিভাইস নোটিফিকেশন অ্যালার্ট চালু হয়েছে!', 'Device notification alerts enabled!'), 'success');
    return true;
  };

  const sendNotification = async (input: {
    title: string;
    message: string;
    category: NotificationCategory;
    targetSegmentId: string;
    actionRoute: NotificationActionRoute;
  }): Promise<boolean> => {
    if (!user || !isAdmin) {
      showToast(bn('নোটিফিকেশন পাঠাতে অ্যাডমিন লগইন প্রয়োজন।', 'Admin sign-in required to send notifications.'), 'error');
      return false;
    }
    try {
      await createNotificationDoc(input, user);
      showToast(bn('সব ইউজারের কাছে নোটিফিকেশন পাঠানো হয়েছে!', 'Notification sent to all users!'), 'success');
      return true;
    } catch (err) {
      showToast(formatFriendlyFirestoreError(err, lang), 'error');
      return false;
    }
  };

  const toggleNotificationActive = async (notifId: string, active: boolean): Promise<boolean> => {
    if (!user || !isAdmin) return false;
    try {
      await setNotificationActiveDoc(notifId, active);
      showToast(
        active
          ? bn('নোটিফিকেশন পুনরায় চালু করা হয়েছে।', 'Notification activated.')
          : bn('নোটিফিকেশন বন্ধ রাখা হয়েছে।', 'Notification paused.'),
        'info'
      );
      return true;
    } catch (err) {
      showToast(formatFriendlyFirestoreError(err, lang), 'error');
      return false;
    }
  };

  const deleteNotification = async (notifId: string): Promise<boolean> => {
    if (!user || !isAdmin) return false;
    try {
      await deleteNotificationDoc(notifId);
      showToast(bn('নোটিফিকেশন মুছে ফেলা হয়েছে।', 'Notification deleted.'), 'info');
      return true;
    } catch (err) {
      showToast(formatFriendlyFirestoreError(err, lang), 'error');
      return false;
    }
  };

  const jobSyncSources = useMemo(() => {
    const byId = new Map<string, JobSyncSource>();
    for (const s of DEFAULT_BUILT_IN_SYNC_SOURCES) {
      byId.set(s.id, s);
    }
    for (const s of cloudSyncSources) {
      byId.set(s.id, s);
    }
    return Array.from(byId.values());
  }, [cloudSyncSources]);

  const allJobCirculars = useMemo(() => {
    void dhakaDateTick;
    const map = new Map<string, JobCircular>();
    for (const c of cloudJobCirculars) {
      if (!isCircularExpiredForAutoDelete(c.deadline)) {
        map.set(c.id, c);
      }
    }
    for (const c of syncedJobCirculars) {
      if (!map.has(c.id) && !isCircularExpiredForAutoDelete(c.deadline)) {
        map.set(c.id, c);
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.featured !== b.featured) return a.featured ? -1 : 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [cloudJobCirculars, syncedJobCirculars, dhakaDateTick]);

  const activeJobCirculars = useMemo(
    () => allJobCirculars.filter((item) => item.active !== false),
    [allJobCirculars]
  );

  const buildSourcePayloadList = (sources: JobSyncSource[]) =>
    sources.map((s) => ({
      id: s.id,
      name: s.name,
      url: s.url,
      defaultKind: s.defaultKind,
      defaultCategory: s.defaultCategory,
      enabled: s.enabled,
      isBuiltIn: Boolean(s.isBuiltIn),
    }));

  const pushSourcesCacheToServer = async (sources: JobSyncSource[]) => {
    try {
      const token = await getFirebaseIdToken();
      if (!token) return;
      await fetch('/api/admin/sync-sources-cache', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ sources: buildSourcePayloadList(sources) }),
      });
    } catch {
      // non-fatal cache sync
    }
  };

  const syncJobCircularsNow = async (opts?: {
    saveToFirestore?: boolean;
    notifyUsers?: boolean;
  }): Promise<boolean> => {
    if (!user || !isAdmin) {
      showToast(bn('সিংক করতে অ্যাডমিন লগইন প্রয়োজন।', 'Admin sign-in required to sync.'), 'error');
      return false;
    }
    if (syncingJobCirculars) return false;
    setSyncingJobCirculars(true);
    try {
      const token = await getFirebaseIdToken();
      if (!token) throw new Error('অ্যাডমিন সেশন পাওয়া যায়নি।');
      const resp = await fetch('/api/admin/sync-job-circulars', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          sources: buildSourcePayloadList(jobSyncSources),
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        lastSyncedAt?: string;
        lastDhakaDate?: string;
        lastTrigger?: 'auto_8am' | 'manual_admin' | 'startup';
        scheduleLabelBn?: string;
        autoSyncEnabled?: boolean;
        sourceReports?: JobSourceSyncReport[];
        circulars?: JobCircular[];
      };
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'জব সার্কুলার সিংক ব্যর্থ হয়েছে।');
      }

      const fetchedCirculars = Array.isArray(data.circulars) ? data.circulars : [];
      setSyncedJobCirculars(fetchedCirculars);
      setJobSyncStatus({
        lastSyncedAt: String(data.lastSyncedAt || new Date().toISOString()),
        lastDhakaDate: String(data.lastDhakaDate || ''),
        lastTrigger: data.lastTrigger || 'manual_admin',
        scheduleLabelBn: String(data.scheduleLabelBn || 'প্রতিদিন সকাল ৮:০০ (বাংলাদেশ সময়)'),
        autoSyncEnabled: data.autoSyncEnabled !== false,
        sourceReports: Array.isArray(data.sourceReports) ? data.sourceReports : [],
      });

      // Update per-source reports on Firestore custom source docs if present
      if (Array.isArray(data.sourceReports)) {
        const updatePromises: Array<Promise<void>> = [];
        for (const rep of data.sourceReports) {
          if (cloudSyncSources.some((cs) => cs.id === rep.sourceId)) {
            updatePromises.push(
              updateJobSyncSourceDoc(rep.sourceId, {
                lastSyncedAt: rep.syncedAt,
                lastSyncedCount: rep.count,
                lastError: rep.ok ? '' : rep.error || 'Sync failed',
              }).catch(() => {})
            );
          }
        }
        if (updatePromises.length > 0) {
          void Promise.allSettled(updatePromises).then(() => refreshCloudCatalog(['syncSources']));
        }
      }

      let savedCount = 0;
      if (opts?.saveToFirestore && fetchedCirculars.length > 0) {
        const cloudIds = new Set(cloudJobCirculars.map((c) => c.id));
        savedCount = await publishNewSyncedCircularsBatch(fetchedCirculars, cloudIds, user);
      }

      if (opts?.notifyUsers && fetchedCirculars.length > 0) {
        const first = fetchedCirculars[0];
        await sendNotification({
          title: `নতুন ${fetchedCirculars.length}টি জব সার্কুলার সিংক হয়েছে`,
          message: `${first.title} (${first.organization}) সহ সকল নতুন বিজ্ঞপ্তি জব সার্কুলার পেজে প্রকাশিত হয়েছে।`.slice(
            0,
            990
          ),
          category: 'announcement',
          targetSegmentId: 'all',
          actionRoute: 'job_circulars',
        });
      }

      showToast(
        savedCount > 0
          ? bn(
              `মোট ${fetchedCirculars.length}টি সার্কুলার সিংক ও ${savedCount}টি নতুন সার্কুলার ডাটাবেজে সংরক্ষিত হয়েছে!`,
              `Synced ${fetchedCirculars.length} circulars (${savedCount} newly saved to database)!`
            )
          : bn(
              `মোট ${fetchedCirculars.length}টি সার্কুলার সফলভাবে সিংক ও প্রকাশিত হয়েছে!`,
              `Successfully synced and published ${fetchedCirculars.length} circulars!`
            ),
        'success'
      );
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : formatFriendlyFirestoreError(err, lang), 'error');
      return false;
    } finally {
      setSyncingJobCirculars(false);
    }
  };

  const addJobSyncSource = async (input: JobSyncSourceInput): Promise<string | null> => {
    if (!user || !isAdmin) {
      showToast(bn('সোর্স সাইট যুক্ত করতে অ্যাডমিন লগইন প্রয়োজন।', 'Admin sign-in required.'), 'error');
      return null;
    }
    try {
      const token = await getFirebaseIdToken();
      if (!token) throw new Error('অ্যাডমিন সেশন পাওয়া যায়নি।');
      const valResp = await fetch('/api/admin/validate-sync-source', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ url: input.url }),
      });
      const valJson = (await valResp.json()) as { ok?: boolean; normalizedUrl?: string; error?: string };
      if (!valResp.ok || !valJson.ok || !valJson.normalizedUrl) {
        throw new Error(valJson.error || 'অবৈধ বা অনিরাপদ ওয়েবসাইট লিংক।');
      }

      const id = await createJobSyncSourceDoc(
        {
          ...input,
          url: valJson.normalizedUrl,
          enabled: input.enabled !== false,
        },
        user
      );

      const nextList: JobSyncSource[] = [
        ...jobSyncSources,
        {
          id,
          name: input.name.trim(),
          url: valJson.normalizedUrl,
          defaultKind: input.defaultKind,
          defaultCategory: input.defaultCategory,
          enabled: input.enabled !== false,
          authorUid: user.uid,
          createdAt: new Date().toISOString(),
        },
      ];
      await pushSourcesCacheToServer(nextList);
      void refreshCloudCatalog(['syncSources']);

      showToast(bn('নতুন জব সার্কুলার সাইট যুক্ত করা হয়েছে!', 'New job circular website added!'), 'success');
      return id;
    } catch (err) {
      showToast(err instanceof Error ? err.message : formatFriendlyFirestoreError(err, lang), 'error');
      return null;
    }
  };

  const toggleJobSyncSource = async (sourceId: string, enabled: boolean): Promise<boolean> => {
    if (!user || !isAdmin) return false;
    try {
      const existsInCloud = cloudSyncSources.some((s) => s.id === sourceId);
      const builtInMatch = DEFAULT_BUILT_IN_SYNC_SOURCES.find((s) => s.id === sourceId);
      if (existsInCloud) {
        await updateJobSyncSourceDoc(sourceId, { enabled });
      } else if (builtInMatch) {
        await createJobSyncSourceDoc(
          {
            name: builtInMatch.name,
            url: builtInMatch.url,
            defaultKind: builtInMatch.defaultKind,
            defaultCategory: builtInMatch.defaultCategory,
            enabled,
            isBuiltIn: true,
          },
          user,
          builtInMatch.id
        );
      }
      const nextList = jobSyncSources.map((s) => (s.id === sourceId ? { ...s, enabled } : s));
      await pushSourcesCacheToServer(nextList);
      void refreshCloudCatalog(['syncSources']);
      showToast(
        enabled
          ? bn('অটো-সিংক সাইট চালু করা হয়েছে।', 'Sync source enabled.')
          : bn('অটো-সিংক সাইট সাময়িক বন্ধ করা হয়েছে।', 'Sync source paused.'),
        'info'
      );
      return true;
    } catch (err) {
      showToast(formatFriendlyFirestoreError(err, lang), 'error');
      return false;
    }
  };

  const deleteJobSyncSource = async (sourceId: string): Promise<boolean> => {
    if (!user || !isAdmin) return false;
    if (DEFAULT_BUILT_IN_SYNC_SOURCES.some((s) => s.id === sourceId)) {
      showToast(
        bn(
          'বিল্ট-ইন জব সোর্স মুছে ফেলা যাবে না; চাইলে বিরতি (Pause) দিতে পারেন।',
          'Built-in job source cannot be deleted; pause it instead.'
        ),
        'info'
      );
      return false;
    }
    try {
      await deleteJobSyncSourceDoc(sourceId);
      const nextList = jobSyncSources.filter((s) => s.id !== sourceId);
      await pushSourcesCacheToServer(nextList);
      void refreshCloudCatalog(['syncSources']);
      showToast(bn('জব সোর্স সাইট মুছে ফেলা হয়েছে।', 'Sync source removed.'), 'info');
      return true;
    } catch (err) {
      showToast(formatFriendlyFirestoreError(err, lang), 'error');
      return false;
    }
  };

  const createJobCircular = async (input: JobCircularInput): Promise<string | null> => {
    if (!user || !isAdmin) {
      showToast(bn('জব সার্কুলার প্রকাশ করতে অ্যাডমিন লগইন প্রয়োজন।', 'Admin sign-in required to publish circulars.'), 'error');
      return null;
    }
    try {
      const id = await createJobCircularDoc(input, user);
      showToast(bn('নতুন জব সার্কুলার প্রকাশিত হয়েছে!', 'Job circular published!'), 'success');
      return id;
    } catch (err) {
      showToast(formatFriendlyFirestoreError(err, lang), 'error');
      return null;
    }
  };

  const updateJobCircular = async (circularId: string, input: JobCircularInput): Promise<boolean> => {
    if (!user || !isAdmin) return false;
    try {
      const existsInCloud = cloudJobCirculars.some((c) => c.id === circularId);
      if (existsInCloud) {
        await updateJobCircularDoc(circularId, input);
      } else {
        await createJobCircularDoc(input, user, circularId);
      }
      showToast(bn('জব সার্কুলার আপডেট করা হয়েছে!', 'Job circular updated!'), 'success');
      return true;
    } catch (err) {
      showToast(formatFriendlyFirestoreError(err, lang), 'error');
      return false;
    }
  };

  const suppressServerSyncedCircular = async (circularId: string, suppressed: boolean) => {
    try {
      const token = await getFirebaseIdToken();
      if (!token) return;
      const resp = await fetch('/api/admin/synced-circulars/suppress', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id: circularId, suppressed }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { circulars?: JobCircular[] };
        if (Array.isArray(data.circulars)) {
          setSyncedJobCirculars(data.circulars);
        }
      }
    } catch {
      // ignore non-fatal suppress sync error
    }
  };

  const toggleJobCircularActive = async (circularId: string, active: boolean): Promise<boolean> => {
    if (!user || !isAdmin) return false;
    try {
      const existsInCloud = cloudJobCirculars.some((c) => c.id === circularId);
      if (existsInCloud) {
        await setJobCircularActiveDoc(circularId, active);
      } else {
        const target = allJobCirculars.find((c) => c.id === circularId);
        if (target) {
          await createJobCircularDoc(
            {
              title: target.title,
              organization: target.organization,
              category: target.category,
              circularKind: target.circularKind,
              vacancies: target.vacancies,
              qualification: target.qualification,
              salaryGrade: target.salaryGrade,
              applicationFee: target.applicationFee,
              startDate: target.startDate,
              deadline: target.deadline,
              applyUrl: target.applyUrl,
              sourceUrl: target.sourceUrl,
              sourceName: target.sourceName,
              noticePdfUrl: target.noticePdfUrl,
              positions: target.positions,
              syncSourceId: target.syncSourceId,
              summary: target.summary,
              featured: target.featured,
              active,
            },
            user,
            circularId
          );
        }
      }
      if (circularId.startsWith('sync_')) {
        await suppressServerSyncedCircular(circularId, !active);
      }
      showToast(
        active
          ? bn('জব সার্কুলারটি পুনরায় চালু করা হয়েছে।', 'Job circular activated.')
          : bn('জব সার্কুলারটি সাময়িক বন্ধ রাখা হয়েছে।', 'Job circular paused.'),
        'info'
      );
      return true;
    } catch (err) {
      showToast(formatFriendlyFirestoreError(err, lang), 'error');
      return false;
    }
  };

  const deleteJobCircular = async (circularId: string): Promise<boolean> => {
    if (!user || !isAdmin) return false;
    try {
      const existsInCloud = cloudJobCirculars.some((c) => c.id === circularId);
      if (existsInCloud) {
        await deleteJobCircularDoc(circularId);
      }
      if (circularId.startsWith('sync_')) {
        await suppressServerSyncedCircular(circularId, true);
        setSyncedJobCirculars((prev) => prev.filter((c) => c.id !== circularId));
      }
      showToast(bn('জব সার্কুলারটি মুছে ফেলা হয়েছে।', 'Job circular deleted.'), 'info');
      return true;
    } catch (err) {
      showToast(formatFriendlyFirestoreError(err, lang), 'error');
      return false;
    }
  };

  const value: AppContextValue = {
    lang,
    bn,
    toggleLanguage,
    route,
    activeSegmentId,
    canGoBack: route !== 'home' || history.length > 0,
    navigate,
    goBack,
    registerBackHandler,
    readingSegFilter,
    setReadingSegFilter,
    launchReadingForSegment,
    selectedExamForStart,
    setSelectedExamForStart,
    openExamInstructions,
    user,
    authReady,
    isAdmin,
    authErrorHint,
    clearAuthErrorHint: () => setAuthErrorHint(''),
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resendVerificationEmail,
    refreshEmailVerification,
    sendPasswordReset,
    signOutUser,
    siteSettings,
    segments,
    questions,
    exams,
    userAttempts,
    leaderboard,
    profile,
    pendingLeaderboardAttempt,
    pendingProfileAttempt,
    updateProfile,
    toggleBookmark,
    markStudied,
    recordExamAttempt,
    publishPendingAttempt,
    savePendingProfileAttempt,
    publishQuestionsAndExam,
    updateQuestion,
    deleteQuestion,
    updateExamAndQuestions,
    updateExamStatus,
    batchUpdateQuestionExplanations,
    updateSiteSettings,
    adminEmails,
    addAdminByEmail,
    removeAdminByEmail,
    seedDefaults,
    seedStatus: {
      regularLoaded,
      previousLoaded,
      loadingRegular,
      loadingPrevious,
    },
    ensureSeedScope,
    toast,
    showToast,
    clearToast: () => setToast(null),
    cloudSyncedCount: {
      questions: cloudQuestions.length,
      exams: cloudExams.length,
      leaderboard: cloudLeaderboard.filter((item) => isAttemptFromLiveExam(item, examStatusById)).length,
    },
    notifications: activeNotifications,
    allNotifications: cloudNotifications,
    readNotificationIds,
    unreadNotificationCount,
    browserNotifEnabled,
    toggleBrowserNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    sendNotification,
    toggleNotificationActive,
    deleteNotification,
    jobCirculars: activeJobCirculars,
    allJobCirculars,
    jobSyncSources,
    jobSyncStatus,
    syncingJobCirculars,
    syncJobCircularsNow,
    addJobSyncSource,
    toggleJobSyncSource,
    deleteJobSyncSource,
    createJobCircular,
    updateJobCircular,
    toggleJobCircularActive,
    deleteJobCircular,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

export { handleFirestoreError, OperationType };
