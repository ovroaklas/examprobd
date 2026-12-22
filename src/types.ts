export type OptionKey = 'A' | 'B' | 'C' | 'D';

export type AppRoute =
  | 'home'
  | 'segments'
  | 'segment_detail'
  | 'reading'
  | 'latest_questions'
  | 'previous_year'
  | 'job_circulars'
  | 'exam'
  | 'live_exams'
  | 'leaderboard'
  | 'results'
  | 'dashboard'
  | 'admin';

export interface SiteSettings {
  siteName: string;
  taglineBn: string;
  taglineEn: string;
  contactEmail: string;
  aboutBn: string;
  aboutEn: string;
  helpBn: string;
  helpEn: string;
  defaultLanguage: 'bn' | 'en';
  apkDownloadUrl?: string;
  apkVersion?: string;
  apkSizeLabel?: string;
}

export interface AdminEmailRecord {
  email: string;
  displayName: string;
  addedByUid: string;
  addedByEmail: string;
  createdAt: string;
}

export type NotificationCategory = 'exam' | 'question' | 'announcement' | 'update';

export type NotificationActionRoute =
  | ''
  | 'home'
  | 'segments'
  | 'live_exams'
  | 'latest_questions'
  | 'previous_year'
  | 'job_circulars'
  | 'exam'
  | 'reading'
  | 'leaderboard';

export type JobCircularCategory =
  | 'bcs_psc'
  | 'govt'
  | 'bank'
  | 'teacher'
  | 'defence'
  | 'railway'
  | 'other';

export type JobCircularKind = 'govt' | 'private' | 'admit_card' | 'notice';

export interface JobCircularPosition {
  postName: string;
  vacancies: string;
  qualification: string;
  applicationFee: string;
  salaryGrade?: string;
  applyUrl?: string;
}

export interface JobCircular {
  id: string;
  title: string;
  organization: string;
  category: JobCircularCategory;
  circularKind?: JobCircularKind;
  vacancies: string;
  qualification: string;
  salaryGrade: string;
  applicationFee: string;
  startDate: string;
  deadline: string;
  applyUrl: string;
  sourceUrl: string;
  sourceName: string;
  noticePdfUrl?: string;
  positions?: JobCircularPosition[];
  syncSourceId?: string;
  summary: string;
  featured: boolean;
  active: boolean;
  authorUid: string;
  authorName: string;
  createdAt: string;
  updatedAt?: string;
}

export interface JobSyncSource {
  id: string;
  name: string;
  url: string;
  defaultKind: JobCircularKind;
  defaultCategory: JobCircularCategory;
  enabled: boolean;
  isBuiltIn?: boolean;
  lastSyncedAt?: string;
  lastSyncedCount?: number;
  lastError?: string;
  authorUid: string;
  createdAt: string;
  updatedAt?: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  category: NotificationCategory;
  targetSegmentId: string;
  actionRoute: NotificationActionRoute;
  active: boolean;
  authorUid: string;
  authorName: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ExamSegment {
  id: string;
  slug: string;
  nameBn: string;
  nameEn: string;
  descriptionBn: string;
  descriptionEn: string;
  icon: string;
  color: string;
  order: number;
  enabled: boolean;
  defaultDurationMinutes: number;
  defaultNegativeMark: number;
  defaultPassMarks: number;
  fromFirestore?: boolean;
}

export interface QuestionOptions {
  A: string;
  B: string;
  C: string;
  D: string;
}

export interface Question {
  id: string;
  segmentId: string;
  question: string;
  options: QuestionOptions;
  correctAnswer: OptionKey;
  explanation?: string;
  hideExplanation?: boolean;
  marksDistribution?: string;
  sourceName?: string;
  sourceUrl?: string;
  googleSearchUrl?: string;
  subject?: string;
  topic?: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  createdAt: string;
  publishedAt?: string;
  verificationStatus?: string;
  publicationStatus: 'published' | 'draft';
  isPreviousYear?: boolean;
  previousArchiveOnly?: boolean;
  noSingleAnswer?: boolean;
  examYear?: string;
  fromFirestore?: boolean;
  _fbAuthorUid?: string;
  _fbCreatedAt?: unknown;
  _hasDirtyExternalRef?: boolean;
}

export interface Exam {
  id: string;
  titleBn: string;
  titleEn: string;
  segmentId: string;
  questionIds: string[];
  totalQuestions: number;
  totalMarks: number;
  marksDistribution?: string;
  durationMinutes: number;
  negativeMarkPerWrong: number;
  passingMarks: number;
  randomQuestionOrder: boolean;
  randomOptionOrder: boolean;
  maxAttempts: number;
  startDate?: string;
  endDate?: string;
  resultPublishedDate?: string;
  instructionsBn: string;
  instructionsEn: string;
  status: 'live' | 'practice' | 'upcoming' | 'archived';
  featured: boolean;
  fromFirestore?: boolean;
  _fbAuthorUid?: string;
  _fbCreatedAt?: unknown;
  _hasDirtyExternalRef?: boolean;
}

export interface ExamAttempt {
  id: string;
  uid?: string;
  examId: string;
  examTitle: string;
  segmentId: string;
  examStatus?: Exam['status'];
  studentName: string;
  submittedAt: string;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  totalMarks: number;
  marksObtained: number;
  accuracyPercent: number;
  passed: boolean;
  cloudSynced?: boolean;
}

export interface UserProfile {
  name: string;
  targetSegmentId: string;
  bookmarkedIds: string[];
  studiedIds: string[];
  email?: string;
  photoURL?: string;
  role?: 'Student' | 'Admin';
}

export type PdfEngineMode = 'auto' | 'ocr' | 'text';
export type PdfOcrLang = 'ben+eng' | 'ben' | 'eng' | 'ben+ara+eng' | 'ben+hin+eng' | 'ben+urd+eng';
export type PdfColMode = 'auto' | '2col' | '1col';

export interface DraftQuestion {
  id: string;
  segmentId: string;
  question: string;
  options: QuestionOptions;
  correctAnswer: OptionKey;
  explanation: string;
  autoExplanation: string;
  showExp: boolean;
  sourceName: string;
  sourceUrl?: string;
  googleSearchUrl: string;
  needsVerify?: boolean;
  publicationStatus: 'published' | 'draft';
}

export interface PaperMeta {
  segmentId: string;
  examName: string;
  durationMinutes: number;
  marksDistribution: string;
  totalMarks: number;
  negativeMark: number;
}

export interface BulkPaper extends PaperMeta {
  id: string;
  questions: DraftQuestion[];
  includeExp: boolean;
  published: boolean;
  expanded: boolean;
  publishStatus?: 'live' | 'practice' | 'upcoming';
  publishedExamId?: string;
}

export interface PdfPageDiagnostic {
  pageNumber: number;
  rawCharCount: number;
  normalizedCharCount: number;
  unreadable: boolean;
  reason: string;
  fonts: string[];
  rawSample: string;
  normalizedSample: string;
}

export interface ProcessedChunkDiagnostic {
  index: number;
  num: string;
  hasNumber: boolean;
  rawBlock: string;
  lineCount: number;
  detectedOptionCount: number;
  hasAnswerKey: boolean;
  hasExplanation: boolean;
  status: 'mapped' | 'mapped_fallback' | 'skipped';
  reason: string;
  mappedQuestionIndex?: number;
}

export interface AiBatchDiagnostic {
  batchLabel: string;
  mode: 'text' | 'pdf_binary' | 'page_images';
  status: 'success' | 'error';
  durationMs: number;
  modelUsed?: string;
  questionsReturned: number;
  error?: string;
}

export interface TextPreprocessingStats {
  rawCharCount: number;
  normalizedCharCount: number;
  lineCount: number;
  numberDotsNormalized: number;
  letterBulletsNormalized: number;
  indentationLinesNormalized: number;
  whitespaceCollapsedCount: number;
  wrappedMarkersJoined: number;
  inlineOptionsSplit: number;
}

export interface ExtractionDiagnosticTrace {
  id: string;
  timestamp: string;
  sourceMode: 'single_upload' | 'single_paste' | 'bulk_upload' | 'bulk_paste' | 'diagnostic_lab';
  fileName?: string;
  fileSizeBytes?: number;
  mimeType?: string;
  engineMode: PdfEngineMode;
  colMode: PdfColMode;
  ocrLang: PdfOcrLang;
  executionPath: string;
  durationMs: number;
  rawInputText: string;
  normalizedInputText: string;
  preprocessingStats?: TextPreprocessingStats;
  pages: PdfPageDiagnostic[];
  answerKeyMap: Record<string, OptionKey>;
  chunks: ProcessedChunkDiagnostic[];
  aiBatches: AiBatchDiagnostic[];
  qualityCheck: {
    isLowQuality: boolean;
    reasons: string[];
  };
  finalDrafts: DraftQuestion[];
  error?: string;
}

