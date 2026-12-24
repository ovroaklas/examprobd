import type { AppRoute, JobCircularKind } from '../types';

export type AdminTabKey =
  | 'create'
  | 'live_exams'
  | 'edit'
  | 'diagnostics'
  | 'circulars'
  | 'notifications'
  | 'apk'
  | 'admins';

export type AdminCircularPageKey = 'list' | 'editor' | 'sync';

export interface ParsedAppLocation {
  route: AppRoute;
  segmentId?: string;
  examId?: string;
  circularKind?: 'all' | JobCircularKind;
  circularId?: string;
  adminTab?: AdminTabKey;
  adminCircularPage?: AdminCircularPageKey;
  adminCircularKind?: 'all' | JobCircularKind;
}

const VALID_CIRCULAR_KINDS: JobCircularKind[] = ['govt', 'private', 'admit_card', 'notice'];

export function circularKindToSlug(kind: JobCircularKind): string {
  switch (kind) {
    case 'admit_card':
      return 'admit-card';
    case 'govt':
    case 'private':
    case 'notice':
      return kind;
  }
}

export function slugToCircularKind(raw: string): JobCircularKind | null {
  const clean = raw.trim().toLowerCase();
  if (clean === 'govt' || clean === 'government') return 'govt';
  if (clean === 'private') return 'private';
  if (clean === 'admit-card' || clean === 'admit_card' || clean === 'admit') return 'admit_card';
  if (clean === 'notice' || clean === 'notices' || clean === 'result' || clean === 'results') return 'notice';
  return null;
}

const ADMIN_TAB_TO_SLUG: Record<AdminTabKey, string> = {
  create: 'create',
  live_exams: 'live-exams',
  edit: 'edit',
  diagnostics: 'diagnostics',
  circulars: 'circulars',
  notifications: 'notifications',
  apk: 'apk',
  admins: 'admins',
};

const SLUG_TO_ADMIN_TAB: Record<string, AdminTabKey> = {
  create: 'create',
  'live-exams': 'live_exams',
  live_exams: 'live_exams',
  edit: 'edit',
  diagnostics: 'diagnostics',
  circulars: 'circulars',
  notifications: 'notifications',
  apk: 'apk',
  admins: 'admins',
};

function safeDecode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

function normalizeParts(pathname: string): string[] {
  return pathname
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean);
}

export function parseAppLocation(pathname: string, search = ''): ParsedAppLocation {
  const parts = normalizeParts(pathname);
  const first = (parts[0] || '').toLowerCase();
  const second = parts[1] ? safeDecode(parts[1]) : '';
  const third = parts[2] ? safeDecode(parts[2]) : '';
  const params = new URLSearchParams(search);

  if (!first || first === 'home') {
    return { route: 'home' };
  }

  if (first === 'segments' || first === 'segment') {
    if (second) {
      return { route: 'segment_detail', segmentId: second };
    }
    return { route: 'segments' };
  }

  if (first === 'reading') {
    const seg = params.get('segment') || second || undefined;
    return { route: 'reading', segmentId: seg || undefined };
  }

  if (first === 'latest-questions' || first === 'latest_questions' || first === 'latest') {
    const seg = params.get('segment') || second || undefined;
    return { route: 'latest_questions', segmentId: seg || undefined };
  }

  if (first === 'previous-year' || first === 'previous_year' || first === 'previous') {
    const seg = params.get('segment') || second || undefined;
    return { route: 'previous_year', segmentId: seg || undefined };
  }

  if (first === 'job-circulars' || first === 'job_circulars' || first === 'circulars' || first === 'jobs') {
    // Legacy query-param support (?kind=govt&circular=abc)
    const queryKind = params.get('kind') || '';
    const queryCircular = (params.get('circular') || '').trim();

    if (!second) {
      const parsedQueryKind = VALID_CIRCULAR_KINDS.includes(queryKind as JobCircularKind)
        ? (queryKind as JobCircularKind)
        : 'all';
      return {
        route: 'job_circulars',
        circularKind: parsedQueryKind,
        circularId: queryCircular || undefined,
      };
    }

    if (second.toLowerCase() === 'view' || second.toLowerCase() === 'circular') {
      return {
        route: 'job_circulars',
        circularKind: 'all',
        circularId: third || queryCircular || undefined,
      };
    }

    const kindFromPath = slugToCircularKind(second);
    if (kindFromPath) {
      return {
        route: 'job_circulars',
        circularKind: kindFromPath,
        circularId: third || queryCircular || undefined,
      };
    }

    // Fallback: /job-circulars/<circularId>
    return {
      route: 'job_circulars',
      circularKind: 'all',
      circularId: second,
    };
  }

  if (first === 'exam' || first === 'exams') {
    const examId = second || (params.get('exam') || '').trim() || undefined;
    return { route: 'exam', examId };
  }

  if (first === 'live-exams' || first === 'live_exams' || first === 'live') {
    return { route: 'live_exams' };
  }

  if (first === 'leaderboard') {
    return { route: 'leaderboard' };
  }

  if (first === 'results' || first === 'result') {
    return { route: 'results' };
  }

  if (first === 'dashboard' || first === 'profile') {
    return { route: 'dashboard' };
  }

  if (first === 'admin') {
    const tab = SLUG_TO_ADMIN_TAB[second.toLowerCase()] || 'create';
    if (tab === 'circulars') {
      const thirdLow = third.toLowerCase();
      if (thirdLow === 'editor' || thirdLow === 'new' || thirdLow === 'add') {
        return {
          route: 'admin',
          adminTab: 'circulars',
          adminCircularPage: 'editor',
          adminCircularKind: 'all',
        };
      }
      if (thirdLow === 'sync') {
        return {
          route: 'admin',
          adminTab: 'circulars',
          adminCircularPage: 'sync',
          adminCircularKind: 'all',
        };
      }
      const kindFromAdmin = slugToCircularKind(thirdLow);
      return {
        route: 'admin',
        adminTab: 'circulars',
        adminCircularPage: 'list',
        adminCircularKind: kindFromAdmin || 'all',
      };
    }
    return { route: 'admin', adminTab: tab };
  }

  return { route: 'home' };
}

export function buildAppPath(
  route: AppRoute,
  options?: {
    segmentId?: string;
    examId?: string;
    circularKind?: 'all' | JobCircularKind;
    circularId?: string;
    adminTab?: AdminTabKey;
    adminCircularPage?: AdminCircularPageKey;
    adminCircularKind?: 'all' | JobCircularKind;
  }
): string {
  switch (route) {
    case 'home':
      return '/';
    case 'segments':
      return '/segments';
    case 'segment_detail':
      return options?.segmentId ? `/segments/${encodeURIComponent(options.segmentId)}` : '/segments';
    case 'reading':
      return options?.segmentId && options.segmentId !== 'all'
        ? `/reading?segment=${encodeURIComponent(options.segmentId)}`
        : '/reading';
    case 'latest_questions':
      return options?.segmentId && options.segmentId !== 'all'
        ? `/latest-questions?segment=${encodeURIComponent(options.segmentId)}`
        : '/latest-questions';
    case 'previous_year':
      return options?.segmentId && options.segmentId !== 'all'
        ? `/previous-year?segment=${encodeURIComponent(options.segmentId)}`
        : '/previous-year';
    case 'job_circulars': {
      const kind = options?.circularKind && options.circularKind !== 'all' ? options.circularKind : null;
      const cid = options?.circularId ? encodeURIComponent(options.circularId) : '';
      if (kind && cid) return `/job-circulars/${circularKindToSlug(kind)}/${cid}`;
      if (kind) return `/job-circulars/${circularKindToSlug(kind)}`;
      if (cid) return `/job-circulars/view/${cid}`;
      return '/job-circulars';
    }
    case 'exam':
      return options?.examId ? `/exam/${encodeURIComponent(options.examId)}` : '/exam';
    case 'live_exams':
      return '/live-exams';
    case 'leaderboard':
      return '/leaderboard';
    case 'results':
      return '/results';
    case 'dashboard':
      return '/dashboard';
    case 'admin': {
      const tab = options?.adminTab || 'create';
      if (tab === 'circulars') {
        const sub = options?.adminCircularPage || 'list';
        if (sub === 'editor') return '/admin/circulars/editor';
        if (sub === 'sync') return '/admin/circulars/sync';
        const kind = options?.adminCircularKind;
        if (kind && kind !== 'all') return `/admin/circulars/${circularKindToSlug(kind)}`;
        return '/admin/circulars';
      }
      return `/admin/${ADMIN_TAB_TO_SLUG[tab]}`;
    }
    default:
      return '/';
  }
}

export function getRouteDocumentTitle(route: AppRoute, lang: 'bn' | 'en', siteName = 'JOB EXAM PRO'): string {
  const bn = (b: string, e: string) => (lang === 'bn' ? b : e);
  const labels: Record<AppRoute, string> = {
    home: bn('হোম', 'Home'),
    segments: bn('সকল বিভাগ', 'Exam Segments'),
    segment_detail: bn('বিভাগ বিস্তারিত', 'Segment Details'),
    reading: bn('রিডিং মোড', 'Reading Mode'),
    latest_questions: bn('সাম্প্রতিক প্রশ্ন', 'Latest Questions'),
    previous_year: bn('বিগত সালের প্রশ্ন', 'Previous Year Questions'),
    job_circulars: bn('জব সার্কুলার', 'Job Circulars'),
    exam: bn('মডেল এক্সাম', 'Mock Exam'),
    live_exams: bn('লাইভ এক্সাম', 'Live Exams'),
    leaderboard: bn('লিডারবোর্ড', 'Leaderboard'),
    results: bn('ফলাফল ও বিশ্লেষণ', 'Results & Analysis'),
    dashboard: bn('আমার ড্যাশবোর্ড', 'My Dashboard'),
    admin: bn('অ্যাডমিন প্যানেল', 'Admin Panel'),
  };
  if (route === 'home') return siteName;
  return `${labels[route]} · ${siteName}`;
}

export function currentBrowserUrlPath(): string {
  if (typeof window === 'undefined') return '/';
  return `${window.location.pathname}${window.location.search}`;
}

export function pushAppUrl(path: string, state?: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;
  try {
    if (currentBrowserUrlPath() === path) return;
    window.history.pushState({ ...(state || {}), __jobExamApp: true, path }, '', path);
  } catch {
    // ignore history restriction inside sandboxed frames
  }
}

export function replaceAppUrl(path: string, state?: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;
  try {
    const prevState =
      window.history.state && typeof window.history.state === 'object'
        ? (window.history.state as Record<string, unknown>)
        : {};
    window.history.replaceState({ ...prevState, ...(state || {}), __jobExamApp: true, path }, '', path);
  } catch {
    // ignore history restriction inside sandboxed frames
  }
}
