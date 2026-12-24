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
export type SegmentTabKey = 'tests' | 'questions';
export type DashboardTabKey = 'history' | 'bookmarks' | 'studied';
export type LeaderboardRangeKey = 'daily' | 'weekly' | 'monthly' | 'all';
export type AdminCreateModeKey = 'single' | 'bulk';

export interface ParsedAppLocation {
  route: AppRoute;
  segmentId?: string;
  segmentTab?: SegmentTabKey;
  examId?: string;
  examStatus?: string;
  prevSlot?: string;
  paperName?: string;
  subjectFilter?: string;
  savedOnly?: boolean;
  dashboardTab?: DashboardTabKey;
  leaderboardRange?: LeaderboardRangeKey;
  circularKind?: 'all' | JobCircularKind;
  circularId?: string;
  adminTab?: AdminTabKey;
  adminCreateMode?: AdminCreateModeKey;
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
      const rawTab = (params.get('tab') || third || '').toLowerCase();
      const segmentTab: SegmentTabKey = rawTab === 'questions' ? 'questions' : 'tests';
      return { route: 'segment_detail', segmentId: second, segmentTab };
    }
    return { route: 'segments' };
  }

  if (first === 'reading') {
    const seg = params.get('segment') || second || undefined;
    const savedOnly = params.get('saved') === '1';
    return { route: 'reading', segmentId: seg || undefined, savedOnly };
  }

  if (first === 'latest-questions' || first === 'latest_questions' || first === 'latest') {
    const seg = params.get('segment') || second || undefined;
    const savedOnly = params.get('saved') === '1';
    return { route: 'latest_questions', segmentId: seg || undefined, savedOnly };
  }

  if (first === 'previous-year' || first === 'previous_year' || first === 'previous') {
    const seg = second || params.get('segment') || undefined;
    const prevSlot = (params.get('slot') || '').trim() || undefined;
    const paperName = (params.get('paper') || '').trim() || undefined;
    const subjectFilter = (params.get('subject') || '').trim() || undefined;
    const savedOnly = params.get('saved') === '1';
    return {
      route: 'previous_year',
      segmentId: seg || undefined,
      prevSlot,
      paperName,
      subjectFilter,
      savedOnly,
    };
  }

  if (first === 'job-circulars' || first === 'job_circulars' || first === 'circulars' || first === 'jobs') {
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

    return {
      route: 'job_circulars',
      circularKind: 'all',
      circularId: second,
    };
  }

  if (first === 'exam' || first === 'exams') {
    const examId = second || (params.get('exam') || '').trim() || undefined;
    const segmentId = (params.get('segment') || '').trim() || undefined;
    const examStatus = (params.get('status') || '').trim() || undefined;
    return { route: 'exam', examId, segmentId, examStatus };
  }

  if (first === 'live-exams' || first === 'live_exams' || first === 'live') {
    const examId = second || (params.get('exam') || '').trim() || undefined;
    const segmentId = (params.get('segment') || '').trim() || undefined;
    return { route: 'live_exams', examId, segmentId };
  }

  if (first === 'leaderboard' || first === 'results' || first === 'result') {
    const route: AppRoute = first === 'leaderboard' ? 'leaderboard' : 'results';
    const segmentId = (params.get('segment') || '').trim() || undefined;
    const examId = (params.get('exam') || '').trim() || undefined;
    const rawRange = (params.get('range') || '').toLowerCase();
    const leaderboardRange: LeaderboardRangeKey =
      rawRange === 'daily' || rawRange === 'weekly' || rawRange === 'monthly'
        ? rawRange
        : 'all';
    return { route, segmentId, examId, leaderboardRange };
  }

  if (first === 'dashboard' || first === 'profile') {
    const rawTab = (second || params.get('tab') || '').toLowerCase();
    const dashboardTab: DashboardTabKey =
      rawTab === 'bookmarks' || rawTab === 'saved'
        ? 'bookmarks'
        : rawTab === 'studied'
          ? 'studied'
          : 'history';
    return { route: 'dashboard', dashboardTab };
  }

  if (first === 'admin') {
    const tab = SLUG_TO_ADMIN_TAB[second.toLowerCase()] || 'create';
    if (tab === 'create') {
      const modeRaw = (params.get('mode') || '').toLowerCase();
      return {
        route: 'admin',
        adminTab: 'create',
        adminCreateMode: modeRaw === 'bulk' ? 'bulk' : 'single',
      };
    }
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
    segmentTab?: SegmentTabKey;
    examId?: string;
    examStatus?: string;
    prevSlot?: string;
    paperName?: string;
    subjectFilter?: string;
    savedOnly?: boolean;
    dashboardTab?: DashboardTabKey;
    leaderboardRange?: LeaderboardRangeKey;
    circularKind?: 'all' | JobCircularKind;
    circularId?: string;
    adminTab?: AdminTabKey;
    adminCreateMode?: AdminCreateModeKey;
    adminCircularPage?: AdminCircularPageKey;
    adminCircularKind?: 'all' | JobCircularKind;
  }
): string {
  switch (route) {
    case 'home':
      return '/';
    case 'segments':
      return '/segments';
    case 'segment_detail': {
      const base = options?.segmentId
        ? `/segments/${encodeURIComponent(options.segmentId)}`
        : '/segments';
      if (options?.segmentTab === 'questions') return `${base}?tab=questions`;
      return base;
    }
    case 'reading': {
      const qs = new URLSearchParams();
      if (options?.segmentId && options.segmentId !== 'all') qs.set('segment', options.segmentId);
      if (options?.savedOnly) qs.set('saved', '1');
      const s = qs.toString();
      return s ? `/reading?${s}` : '/reading';
    }
    case 'latest_questions': {
      const qs = new URLSearchParams();
      if (options?.segmentId && options.segmentId !== 'all') qs.set('segment', options.segmentId);
      if (options?.savedOnly) qs.set('saved', '1');
      const s = qs.toString();
      return s ? `/latest-questions?${s}` : '/latest-questions';
    }
    case 'previous_year': {
      const base =
        options?.segmentId && options.segmentId !== 'all'
          ? `/previous-year/${encodeURIComponent(options.segmentId)}`
          : '/previous-year';
      const qs = new URLSearchParams();
      if (options?.prevSlot) qs.set('slot', options.prevSlot);
      if (options?.paperName) qs.set('paper', options.paperName);
      if (options?.subjectFilter && options.subjectFilter !== 'all') qs.set('subject', options.subjectFilter);
      if (options?.savedOnly) qs.set('saved', '1');
      const s = qs.toString();
      return s ? `${base}?${s}` : base;
    }
    case 'job_circulars': {
      const kind = options?.circularKind && options.circularKind !== 'all' ? options.circularKind : null;
      const cid = options?.circularId ? encodeURIComponent(options.circularId) : '';
      if (kind && cid) return `/job-circulars/${circularKindToSlug(kind)}/${cid}`;
      if (kind) return `/job-circulars/${circularKindToSlug(kind)}`;
      if (cid) return `/job-circulars/view/${cid}`;
      return '/job-circulars';
    }
    case 'exam': {
      if (options?.examId) return `/exam/${encodeURIComponent(options.examId)}`;
      const qs = new URLSearchParams();
      if (options?.segmentId && options.segmentId !== 'all') qs.set('segment', options.segmentId);
      if (options?.examStatus && options.examStatus !== 'all') qs.set('status', options.examStatus);
      const s = qs.toString();
      return s ? `/exam?${s}` : '/exam';
    }
    case 'live_exams': {
      if (options?.examId) return `/live-exams/${encodeURIComponent(options.examId)}`;
      const qs = new URLSearchParams();
      if (options?.segmentId && options.segmentId !== 'all') qs.set('segment', options.segmentId);
      const s = qs.toString();
      return s ? `/live-exams?${s}` : '/live-exams';
    }
    case 'leaderboard':
    case 'results': {
      const base = route === 'leaderboard' ? '/leaderboard' : '/results';
      const qs = new URLSearchParams();
      if (options?.segmentId && options.segmentId !== 'all') qs.set('segment', options.segmentId);
      if (options?.examId && options.examId !== 'all') qs.set('exam', options.examId);
      if (options?.leaderboardRange && options.leaderboardRange !== 'all') {
        qs.set('range', options.leaderboardRange);
      }
      const s = qs.toString();
      return s ? `${base}?${s}` : base;
    }
    case 'dashboard': {
      if (options?.dashboardTab === 'bookmarks') return '/dashboard/bookmarks';
      if (options?.dashboardTab === 'studied') return '/dashboard/studied';
      return '/dashboard';
    }
    case 'admin': {
      const tab = options?.adminTab || 'create';
      if (tab === 'create') {
        return options?.adminCreateMode === 'bulk' ? '/admin/create?mode=bulk' : '/admin/create';
      }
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
