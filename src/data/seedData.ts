import type { Exam, ExamSegment, Question, SiteSettings } from '../types';
import { buildSegmentModelTests } from './modelTestBuilder';
import { BCS_EXTRA_QUESTIONS } from './banks/bcsBank';
import { PRIMARY_EXTRA_QUESTIONS } from './banks/primaryBank';
import { NTRCA_EXTRA_QUESTIONS } from './banks/ntrcaBank';
import { BANK_EXTRA_QUESTIONS } from './banks/bankJobBank';
import { RAILWAY_EXTRA_QUESTIONS } from './banks/railwayBank';
import { GOVT_EXTRA_QUESTIONS } from './banks/govtBank';
import { MINISTRY_EXTRA_QUESTIONS } from './banks/ministryBank';
import { DEFENCE_EXTRA_QUESTIONS } from './banks/defenceBank';
import { BCS_50TH_QUESTIONS } from './banks/bcs50thBank';
import { BCS_PREV_40_49_QUESTIONS } from './banks/bcsPrev40to49Bank';
import { BCS_PREV_30_39_QUESTIONS } from './banks/bcsPrev30to39Bank';
import { BCS_PREV_20_29_QUESTIONS } from './banks/bcsPrev20to29Bank';
import { BCS_PREV_10_19_QUESTIONS } from './banks/bcsPrev10to19Bank';
import { PREVIOUS_EXTRA_QUESTIONS } from './banks/previousBank';
import { OTHER_EXTRA_QUESTIONS } from './banks/otherBank';
import { BCS_EXTRA_QUESTIONS_2 } from './banks/bcsBank2';
import { PRIMARY_EXTRA_QUESTIONS_2 } from './banks/primaryBank2';
import { NTRCA_EXTRA_QUESTIONS_2 } from './banks/ntrcaBank2';
import { BANK_EXTRA_QUESTIONS_2 } from './banks/bankJobBank2';
import { RAILWAY_EXTRA_QUESTIONS_2 } from './banks/railwayBank2';
import { GOVT_EXTRA_QUESTIONS_2 } from './banks/govtBank2';
import { MINISTRY_EXTRA_QUESTIONS_2 } from './banks/ministryBank2';
import { DEFENCE_EXTRA_QUESTIONS_2 } from './banks/defenceBank2';
import { PREVIOUS_EXTRA_QUESTIONS_2 } from './banks/previousBank2';
import { OTHER_EXTRA_QUESTIONS_2 } from './banks/otherBank2';
import { BCS_EXTRA_QUESTIONS_3 } from './banks/bcsBank3';
import { PRIMARY_EXTRA_QUESTIONS_3 } from './banks/primaryBank3';
import { NTRCA_EXTRA_QUESTIONS_3 } from './banks/ntrcaBank3';
import { BANK_EXTRA_QUESTIONS_3 } from './banks/bankJobBank3';
import { RAILWAY_EXTRA_QUESTIONS_3 } from './banks/railwayBank3';
import { GOVT_EXTRA_QUESTIONS_3 } from './banks/govtBank3';
import { MINISTRY_EXTRA_QUESTIONS_3 } from './banks/ministryBank3';
import { DEFENCE_EXTRA_QUESTIONS_3 } from './banks/defenceBank3';
import { PREVIOUS_EXTRA_QUESTIONS_3 } from './banks/previousBank3';
import { OTHER_EXTRA_QUESTIONS_3 } from './banks/otherBank3';
import { BCS_EXTRA_QUESTIONS_4 } from './banks/bcsBank4';
import { PRIMARY_EXTRA_QUESTIONS_4 } from './banks/primaryBank4';
import { NTRCA_EXTRA_QUESTIONS_4 } from './banks/ntrcaBank4';
import { BANK_EXTRA_QUESTIONS_4 } from './banks/bankJobBank4';
import { RAILWAY_EXTRA_QUESTIONS_4 } from './banks/railwayBank4';
import { GOVT_EXTRA_QUESTIONS_4 } from './banks/govtBank4';
import { MINISTRY_EXTRA_QUESTIONS_4 } from './banks/ministryBank4';
import { DEFENCE_EXTRA_QUESTIONS_4 } from './banks/defenceBank4';
import { PREVIOUS_EXTRA_QUESTIONS_4 } from './banks/previousBank4';
import { OTHER_EXTRA_QUESTIONS_4 } from './banks/otherBank4';
import { BCS_EXTRA_QUESTIONS_5 } from './banks/bcsBank5';
import { PRIMARY_EXTRA_QUESTIONS_5 } from './banks/primaryBank5';
import { NTRCA_EXTRA_QUESTIONS_5 } from './banks/ntrcaBank5';
import { BANK_EXTRA_QUESTIONS_5 } from './banks/bankJobBank5';
import { RAILWAY_EXTRA_QUESTIONS_5 } from './banks/railwayBank5';
import { GOVT_EXTRA_QUESTIONS_5 } from './banks/govtBank5';
import { MINISTRY_EXTRA_QUESTIONS_5 } from './banks/ministryBank5';
import { DEFENCE_EXTRA_QUESTIONS_5 } from './banks/defenceBank5';
import { PREVIOUS_EXTRA_QUESTIONS_5 } from './banks/previousBank5';
import { OTHER_EXTRA_QUESTIONS_5 } from './banks/otherBank5';
import { BCS_EXTRA_QUESTIONS_6 } from './banks/bcsBank6';
import { PRIMARY_EXTRA_QUESTIONS_6 } from './banks/primaryBank6';
import { NTRCA_EXTRA_QUESTIONS_6 } from './banks/ntrcaBank6';
import { BANK_EXTRA_QUESTIONS_6 } from './banks/bankJobBank6';
import { RAILWAY_EXTRA_QUESTIONS_6 } from './banks/railwayBank6';
import { GOVT_EXTRA_QUESTIONS_6 } from './banks/govtBank6';
import { MINISTRY_EXTRA_QUESTIONS_6 } from './banks/ministryBank6';
import { DEFENCE_EXTRA_QUESTIONS_6 } from './banks/defenceBank6';
import { PREVIOUS_EXTRA_QUESTIONS_6 } from './banks/previousBank6';
import { OTHER_EXTRA_QUESTIONS_6 } from './banks/otherBank6';
import { BCS_EXTRA_QUESTIONS_7 } from './banks/bcsBank7';
import { PRIMARY_EXTRA_QUESTIONS_7 } from './banks/primaryBank7';
import { NTRCA_EXTRA_QUESTIONS_7 } from './banks/ntrcaBank7';
import { BANK_EXTRA_QUESTIONS_7 } from './banks/bankJobBank7';
import { RAILWAY_EXTRA_QUESTIONS_7 } from './banks/railwayBank7';
import { GOVT_EXTRA_QUESTIONS_7 } from './banks/govtBank7';
import { MINISTRY_EXTRA_QUESTIONS_7 } from './banks/ministryBank7';
import { DEFENCE_EXTRA_QUESTIONS_7 } from './banks/defenceBank7';
import { PREVIOUS_EXTRA_QUESTIONS_7 } from './banks/previousBank7';
import { OTHER_EXTRA_QUESTIONS_7 } from './banks/otherBank7';
import { HM_2012_SET1_QUESTIONS } from './banks/hm2012Set1Bank';
import { HM_2012_SET2_QUESTIONS } from './banks/hm2012Set2Bank';
import { HM_2012_SET3_QUESTIONS } from './banks/hm2012Set3Bank';
import { HM_2009_SET1_QUESTIONS } from './banks/hm2009Set1Bank';
import { HM_2009_SET2_QUESTIONS } from './banks/hm2009Set2Bank';
import { HM_2009_SET3_QUESTIONS } from './banks/hm2009Set3Bank';
import { NTRCA_PREV_18TH_QUESTIONS } from './banks/ntrcaPrev18thBank';
import { NTRCA_PREV_17TH_QUESTIONS } from './banks/ntrcaPrev17thBank';
import { NTRCA_PREV_16TH_QUESTIONS } from './banks/ntrcaPrev16thBank';
import { NTRCA_PREV_15TH_QUESTIONS } from './banks/ntrcaPrev15thBank';
import { NTRCA_PREV_12_TO_14_QUESTIONS } from './banks/ntrcaPrev12to14Bank';
import { NTRCA_PREV_9_TO_11_QUESTIONS } from './banks/ntrcaPrev9to11Bank';
import { NTRCA_PREV_6_TO_8_QUESTIONS } from './banks/ntrcaPrev6to8Bank';

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  siteName: 'JOB EXAM PRO',
  taglineBn: 'চাকরি পরীক্ষার স্মার্ট প্রস্তুতি ও মডেল টেস্ট প্ল্যাটফর্ম',
  taglineEn: 'Competitive Job Examination Preparation & Live Mock Test Platform',
  contactEmail: 'support@jobexampro.example',
  aboutBn:
    'JOB EXAM PRO একটি সম্পূর্ণ ক্লাউড-সংযুক্ত অনলাইন চাকরি পরীক্ষার প্রস্তুতি প্ল্যাটফর্ম। এখানে বিসিএস, প্রাথমিক শিক্ষক নিয়োগ, এনটিআরসিএ, ব্যাংক ও অন্যান্য সরকারি চাকরির পরীক্ষাভিত্তিক প্রশ্নব্যাংক, রিডিং মোড, এক্সাম মোড এবং রিয়েল-টাইম লিডারবোর্ড রয়েছে।',
  aboutEn:
    'JOB EXAM PRO is a cloud-synced competitive job examination preparation platform organized by exam segments with Reading Mode, timed Exam Mode, and a real-time Global Leaderboard.',
  helpBn:
    'রিডিং মোডে আপনি উত্তর ও ব্যাখ্যা দেখে বা লুকিয়ে অনুশীলন করতে পারবেন। এক্সাম মোডে নির্দিষ্ট সময়ে নেগেটিভ মার্কিংসহ পরীক্ষা দিয়ে তাৎক্ষণিক ফলাফল দেখতে পারবেন এবং Google সাইন-ইন করে আপনার প্রোফাইল ও স্কোর সেভ করতে পারবেন।',
  helpEn:
    'Use Reading Mode to study with toggleable answers and explanations. Use Exam Mode for timed assessments with negative marking, and sign in with Google to save your progress and global leaderboard scores.',
  defaultLanguage: 'bn',
};

export const SEED_SEGMENTS: ExamSegment[] = [
  {
    id: 'seg-bcs',
    slug: 'bcs-preparation',
    nameBn: 'বিসিএস প্রস্তুতি',
    nameEn: 'BCS Preparation',
    descriptionBn: 'বিসিএস প্রিলিমিনারি ও লিখিত পরীক্ষার পূর্ণাঙ্গ প্রশ্নব্যাংক, মডেল টেস্ট এবং বিগত বিসিএস সমাধান।',
    descriptionEn: 'Comprehensive BCS Preliminary question bank, full model tests, and previous BCS solutions.',
    icon: 'Award',
    color: 'indigo',
    order: 1,
    enabled: true,
    defaultDurationMinutes: 60,
    defaultNegativeMark: 0.5,
    defaultPassMarks: 50,
  },
  {
    id: 'seg-primary',
    slug: 'primary-teacher-recruitment',
    nameBn: 'প্রাথমিক শিক্ষক নিয়োগ',
    nameEn: 'Primary Teacher Recruitment',
    descriptionBn: 'সরকারি প্রাথমিক বিদ্যালয়ের সহকারী শিক্ষক নিয়োগ পরীক্ষার বিশেষ প্রস্তুতি ও বিগত প্রশ্ন।',
    descriptionEn: 'Focused preparation and past papers for Government Primary Assistant Teacher Recruitment.',
    icon: 'BookOpen',
    color: 'emerald',
    order: 2,
    enabled: true,
    defaultDurationMinutes: 60,
    defaultNegativeMark: 0.25,
    defaultPassMarks: 45,
  },
  {
    id: 'seg-ntrca',
    slug: 'ntrca-examination',
    nameBn: 'এনটিআরসিএ শিক্ষক নিবন্ধন',
    nameEn: 'NTRCA Examination',
    descriptionBn: 'স্কুল, কলেজ ও মাদ্রাসা পর্যায়ের শিক্ষক নিবন্ধন প্রিলিমিনারি ও বিষয়ভিত্তিক অনুশীলন।',
    descriptionEn: 'School and college level teacher registration preliminary and mock examination bank.',
    icon: 'GraduationCap',
    color: 'purple',
    order: 3,
    enabled: true,
    defaultDurationMinutes: 60,
    defaultNegativeMark: 0.25,
    defaultPassMarks: 40,
  },
  {
    id: 'seg-bank',
    slug: 'bank-job-preparation',
    nameBn: 'ব্যাংক জব প্রস্তুতি',
    nameEn: 'Bank Job Preparation',
    descriptionBn: 'বাংলাদেশ ব্যাংক ও সমন্বিত সরকারি-বেসরকারি ব্যাংকের প্রিলিমিনারি প্রশ্ন ও গণিত-ইংরেজি সমাধান।',
    descriptionEn: 'Bangladesh Bank and Combined Bank Recruitment MCQ preparation with analytical drills.',
    icon: 'Landmark',
    color: 'blue',
    order: 4,
    enabled: true,
    defaultDurationMinutes: 60,
    defaultNegativeMark: 0.25,
    defaultPassMarks: 50,
  },
  {
    id: 'seg-railway',
    slug: 'railway-recruitment',
    nameBn: 'রেলওয়ে নিয়োগ পরীক্ষা',
    nameEn: 'Railway Recruitment',
    descriptionBn: 'বাংলাদেশ রেলওয়ের সহকারী স্টেশন মাস্টার, পয়েন্টসম্যান ও অন্যান্য পদের পূর্ণাঙ্গ অনুশীলন।',
    descriptionEn: 'Bangladesh Railway Assistant Station Master, Pointsman, and technical post exam practice.',
    icon: 'Train',
    color: 'amber',
    order: 5,
    enabled: true,
    defaultDurationMinutes: 45,
    defaultNegativeMark: 0.25,
    defaultPassMarks: 40,
  },
  {
    id: 'seg-govt',
    slug: 'government-job-preparation',
    nameBn: 'সরকারি চাকরি প্রস্তুতি (১১-২০ গ্রেড)',
    nameEn: 'Government Job Preparation',
    descriptionBn: 'সকল গ্রেডের সরকারি নিয়োগ, অডিটর, খাদ্য অধিদপ্তর ও সমাজসেবা পরীক্ষার সমন্বিত প্রস্তুতি।',
    descriptionEn: 'Combined preparation for Auditor, Food Directorate, Social Welfare, and Grade 11-20 govt posts.',
    icon: 'Briefcase',
    color: 'cyan',
    order: 6,
    enabled: true,
    defaultDurationMinutes: 60,
    defaultNegativeMark: 0.25,
    defaultPassMarks: 45,
  },
  {
    id: 'seg-ministry',
    slug: 'ministry-department-recruitment',
    nameBn: 'মন্ত্রণালয় ও অধিদপ্তর নিয়োগ',
    nameEn: 'Ministry and Department Recruitment',
    descriptionBn: 'বিভিন্ন মন্ত্রণালয় ও স্বায়ত্তশাসিত সংস্থার অফিস সহকারী ও প্রশাসনিক কর্মকর্তা পদের প্রস্তুতি।',
    descriptionEn: 'Ministry administrative officer, office assistant, and departmental recruitment tests.',
    icon: 'Building2',
    color: 'teal',
    order: 7,
    enabled: true,
    defaultDurationMinutes: 50,
    defaultNegativeMark: 0.25,
    defaultPassMarks: 40,
  },
  {
    id: 'seg-defence',
    slug: 'defence-job-preparation',
    nameBn: 'প্রতিরক্ষা ও পুলিশ নিয়োগ',
    nameEn: 'Defence Job Preparation',
    descriptionBn: 'এসআই, সার্জেন্ট, সেনা-নৌ-বিমান বাহিনী ও আনসার-বিজিবি নিয়োগ পরীক্ষার বিশেষ প্রশ্নব্যাংক।',
    descriptionEn: 'Sub-Inspector, Sergeant, Armed Forces, and Border Guard recruitment preparation.',
    icon: 'Shield',
    color: 'rose',
    order: 8,
    enabled: true,
    defaultDurationMinutes: 45,
    defaultNegativeMark: 0.25,
    defaultPassMarks: 45,
  },
  {
    id: 'seg-previous',
    slug: 'previous-year-job-examinations',
    nameBn: 'বিগত বছরের নিয়োগ পরীক্ষা',
    nameEn: 'Previous Year Job Examinations',
    descriptionBn: 'সাম্প্রতিক ও বিগত ১০ বছরের বিভিন্ন সরকারি নিয়োগ পরীক্ষার মূল প্রশ্নপত্র ও ব্যাখ্যাসহ সমাধান।',
    descriptionEn: 'Archive of official past recruitment question papers with concise explanations.',
    icon: 'Archive',
    color: 'orange',
    order: 9,
    enabled: true,
    defaultDurationMinutes: 60,
    defaultNegativeMark: 0.25,
    defaultPassMarks: 45,
  },
  {
    id: 'seg-other',
    slug: 'other-competitive-examinations',
    nameBn: 'অন্যান্য প্রতিযোগিতামূলক পরীক্ষা',
    nameEn: 'Other Competitive Examinations',
    descriptionBn: 'বার কাউন্সিল, জুডিশিয়াল সার্ভিস, বিএসসি নার্সিং ও বিশেষায়িত পদের প্রস্তুতি।',
    descriptionEn: 'Bar Council, Judicial Service, Nursing, and specialized competitive test series.',
    icon: 'Layers',
    color: 'slate',
    order: 10,
    enabled: true,
    defaultDurationMinutes: 50,
    defaultNegativeMark: 0.25,
    defaultPassMarks: 40,
  },
];

export const SEED_QUESTIONS: Question[] = [
  {
    id: 'q-bcs-1',
    segmentId: 'seg-bcs',
    question: "বাংলাদেশের সংবিধানের কত নম্বর অনুচ্ছেদে 'আইনের দৃষ্টিতে সমতা' বর্ণিত হয়েছে?",
    options: { A: 'অনুচ্ছেদ ২৬', B: 'অনুচ্ছেদ ২৭', C: 'অনুচ্ছেদ ২৮', D: 'অনুচ্ছেদ ৩১' },
    correctAnswer: 'B',
    explanation: 'বাংলাদেশের সংবিধানের ২৭ নম্বর অনুচ্ছেদে বলা হয়েছে, সকল নাগরিক আইনের দৃষ্টিতে সমান এবং আইনের সমান আশ্রয় লাভের অধিকারী।',
    subject: 'বাংলাদেশ বিষয়াবলি',
    topic: 'সংবিধান',
    difficulty: 'easy',
    sourceName: '৪৫তম বিসিএস প্রশ্নব্যাংক',
    createdAt: '2026-10-12T08:00:00Z',
    publishedAt: '2026-10-12T08:30:00Z',
    verificationStatus: 'approved',
    publicationStatus: 'published',
    isPreviousYear: true,
    examYear: '2023',
  },
  {
    id: 'q-bcs-2',
    segmentId: 'seg-bcs',
    question: 'চর্যাপদের কোন পদকর্তা সবচেয়ে বেশি পদ রচনা করেছেন?',
    options: { A: 'লুইপা', B: 'ভুসুকুপা', C: 'কাহ্নপা', D: 'সরহপা' },
    correctAnswer: 'C',
    explanation: 'চর্যাপদের প্রাপ্ত পদগুলোর মধ্যে কাহ্নপা সর্বাধিক ১৩টি পদ রচনা করেছেন।',
    subject: 'বাংলা সাহিত্য',
    topic: 'প্রাচীন যুগ',
    difficulty: 'easy',
    sourceName: '৪৪তম বিসিএস প্রিলিমিনারি',
    createdAt: '2026-10-14T09:00:00Z',
    publishedAt: '2026-10-14T09:15:00Z',
    verificationStatus: 'approved',
    publicationStatus: 'published',
    isPreviousYear: true,
    examYear: '2022',
  },
  {
    id: 'q-bcs-3',
    segmentId: 'seg-bcs',
    question: 'কোনটি একটি মৌলিক স্বরধ্বনির উদাহরণ নয়?',
    options: { A: 'অ', B: 'আ', C: 'ঐ', D: 'উ' },
    correctAnswer: 'C',
    explanation: "বাংলা বর্ণমালায় 'ঐ' এবং 'ঔ' হলো যৌগিক স্বরধ্বনি, যা দুটি স্বরের মিলনে গঠিত।",
    subject: 'বাংলা ব্যাকরণ',
    topic: 'ধ্বনি ও বর্ণ',
    difficulty: 'medium',
    sourceName: 'বিসিএস মডেল টেস্ট সিরিজ',
    createdAt: '2026-10-18T10:00:00Z',
    publishedAt: '2026-10-18T10:15:00Z',
    verificationStatus: 'approved',
    publicationStatus: 'published',
  },
  {
    id: 'q-bcs-4',
    segmentId: 'seg-bcs',
    question: 'জাতিসংঘের পরিবেশ বিষয়ক সংস্থা UNEP-এর সদর দপ্তর কোথায় অবস্থিত?',
    options: { A: 'জেনেভা', B: 'নাইরোবি', C: 'ভিয়েনা', D: 'রোম' },
    correctAnswer: 'B',
    explanation: 'United Nations Environment Programme (UNEP)-এর সদর দপ্তর কেনিয়ার রাজধানী নাইরোবিতে অবস্থিত।',
    subject: 'আন্তর্জাতিক বিষয়াবলি',
    topic: 'আন্তর্জাতিক সংস্থা',
    difficulty: 'medium',
    sourceName: 'বিসিএস আন্তর্জাতিক গাইড',
    createdAt: '2026-10-20T11:00:00Z',
    publishedAt: '2026-10-20T11:30:00Z',
    verificationStatus: 'approved',
    publicationStatus: 'published',
  },
  {
    id: 'q-bcs-5',
    segmentId: 'seg-bcs',
    question: "Choose the correct passive form of: 'Who gave you this pen?'",
    options: {
      A: 'By whom were you given this pen?',
      B: 'Who was given you this pen?',
      C: 'By whom was you given this pen?',
      D: 'Whom were you given this pen by?',
    },
    correctAnswer: 'A',
    explanation: "'Who' দিয়ে শুরু হওয়া Past Indefinite বাক্যের Passive গঠনে 'By whom + were/was + subject + V3' ব্যবহৃত হয়।",
    subject: 'English Grammar',
    topic: 'Voice Change',
    difficulty: 'medium',
    sourceName: '৪৩তম বিসিএস প্রিলিমিনারি',
    createdAt: '2026-10-21T12:00:00Z',
    publishedAt: '2026-10-21T12:20:00Z',
    verificationStatus: 'approved',
    publicationStatus: 'published',
    isPreviousYear: true,
    examYear: '2021',
  },
  {
    id: 'q-primary-1',
    segmentId: 'seg-primary',
    question: 'কোন বানানটি শুদ্ধ?',
    options: { A: 'মুমূর্ষু', B: 'মুমুর্ষু', C: 'মূমূর্ষু', D: 'মুমূর্ষূ' },
    correctAnswer: 'A',
    explanation: "শুদ্ধ বানান হলো 'মুমূর্ষু' যেখানে প্রথম ও তৃতীয় অক্ষরে হ্রস্ব-উ কার এবং দ্বিতীয় অক্ষরে দীর্ঘ-ঊ কার হয়।",
    subject: 'বাংলা',
    topic: 'বানান শুদ্ধি',
    difficulty: 'easy',
    sourceName: 'প্রাথমিক শিক্ষক নিয়োগ ২০২৩',
    createdAt: '2026-10-22T09:00:00Z',
    publishedAt: '2026-10-22T09:10:00Z',
    verificationStatus: 'approved',
    publicationStatus: 'published',
    isPreviousYear: true,
    examYear: '2023',
  },
  {
    id: 'q-primary-2',
    segmentId: 'seg-primary',
    question: 'দুটি সংখ্যার অনুপাত ৫:৮ এবং উভয়ের সাথে ২ যোগ করলে অনুপাত ২:৩ হয়। সংখ্যা দুটি কী কী?',
    options: { A: '১০ ও ১৬', B: '১৫ ও ২৪', C: '২০ ও ৩২', D: '৫ ও ৮' },
    correctAnswer: 'A',
    explanation: 'ধরি সংখ্যা দুটি ৫ক ও ৮ক; শর্তমতে (৫ক+২)/(৮ক+২) = ২/৩ সমাধান করলে ক=২ পাওয়া যায়, অর্থাৎ সংখ্যা দুটি ১০ ও ১৬।',
    subject: 'গণিত',
    topic: 'অনুপাত ও সমানুপাত',
    difficulty: 'medium',
    sourceName: 'প্রাইমারি মডেল টেস্ট',
    createdAt: '2026-10-24T10:00:00Z',
    publishedAt: '2026-10-24T10:30:00Z',
    verificationStatus: 'approved',
    publicationStatus: 'published',
  },
  {
    id: 'q-ntrca-1',
    segmentId: 'seg-ntrca',
    question: "'সবার উপরে মানুষ সত্য, তাহার উপরে নাই' — চরণটির রচয়িতা কে?",
    options: { A: 'বিদ্যাপতি', B: 'চণ্ডীদাস', C: 'জ্ঞানদাস', D: 'আলাওল' },
    correctAnswer: 'B',
    explanation: 'মধ্যযুগের বৈষ্ণব পদাবলীর অন্যতম শ্রেষ্ঠ কবি বড়ু চণ্ডীদাস এই বিখ্যাত মানবতাবাদী চরণটির রচয়িতা।',
    subject: 'বাংলা',
    topic: 'মধ্যযুগের সাহিত্য',
    difficulty: 'easy',
    sourceName: '১৮তম শিক্ষক নিবন্ধন প্রস্তুতি',
    createdAt: '2026-10-25T14:00:00Z',
    publishedAt: '2026-10-25T14:20:00Z',
    verificationStatus: 'approved',
    publicationStatus: 'published',
  },
  {
    id: 'q-bank-1',
    segmentId: 'seg-bank',
    question: 'What is the primary monetary policy instrument used by central banks to control short-term liquidity?',
    options: {
      A: 'Repo Rate and Open Market Operations',
      B: 'Corporate Income Tax Rate',
      C: 'Foreign Direct Investment Quota',
      D: 'Customs Tariff Schedule',
    },
    correctAnswer: 'A',
    explanation: 'Central banks adjust the repo rate and conduct open market operations to expand or absorb short-term banking liquidity.',
    subject: 'Banking & Economics',
    topic: 'Monetary Policy',
    difficulty: 'medium',
    sourceName: 'Combined 8 Bank Senior Officer',
    createdAt: '2026-10-27T08:30:00Z',
    publishedAt: '2026-10-27T09:00:00Z',
    verificationStatus: 'approved',
    publicationStatus: 'published',
  },
  {
    id: 'q-bank-2',
    segmentId: 'seg-bank',
    question: 'If a sum of money doubles itself in 8 years at simple interest, what is the annual rate of interest?',
    options: { A: '10%', B: '12.5%', C: '15%', D: '8.5%' },
    correctAnswer: 'B',
    explanation: 'With simple interest, doubling in 8 years means 100% interest over 8 years, giving 100 / 8 = 12.5% per annum.',
    subject: 'Quantitative Aptitude',
    topic: 'Simple Interest',
    difficulty: 'easy',
    sourceName: 'Bangladesh Bank AD Practice',
    createdAt: '2026-10-28T11:00:00Z',
    publishedAt: '2026-10-28T11:15:00Z',
    verificationStatus: 'approved',
    publicationStatus: 'published',
  },
  {
    id: 'q-railway-1',
    segmentId: 'seg-railway',
    question: 'বাংলাদেশের দীর্ঘতম রেলসেতু কোন নদীর উপর নির্মিত হয়েছে?',
    options: { A: 'মেঘনা', B: 'যমুনা', C: 'সুরমা', D: 'কর্ণফুলী' },
    correctAnswer: 'B',
    explanation: 'যমুনা নদীর উপর নির্মিত যমুনা রেলসেতু বাংলাদেশের দীর্ঘতম একক ডেডিকেটেড রেলসেতু।',
    subject: 'সাধারণ জ্ঞান',
    topic: 'বাংলাদেশের যোগাযোগ ব্যবস্থা',
    difficulty: 'easy',
    sourceName: 'রেলওয়ে সহকারী স্টেশন মাস্টার',
    createdAt: '2026-11-01T09:00:00Z',
    publishedAt: '2026-11-01T09:10:00Z',
    verificationStatus: 'approved',
    publicationStatus: 'published',
  },
  {
    id: 'q-govt-1',
    segmentId: 'seg-govt',
    question: 'কম্পিউটারের স্থায়ী মেমোরি কোনটি?',
    options: { A: 'RAM', B: 'Cache', C: 'ROM', D: 'Register' },
    correctAnswer: 'C',
    explanation: 'ROM (Read Only Memory) হলো একটি নন-ভোলাটাইল বা স্থায়ী মেমোরি যা বিদ্যুৎ সংযোগ বিচ্ছিন্ন হলেও ডেটা ধরে রাখে।',
    subject: 'কম্পিউটার ও তথ্যপ্রযুক্তি',
    topic: 'হার্ডওয়্যার ও মেমোরি',
    difficulty: 'easy',
    sourceName: 'অডিটর নিয়োগ পরীক্ষা ২০২৪',
    createdAt: '2026-11-03T10:00:00Z',
    publishedAt: '2026-11-03T10:15:00Z',
    verificationStatus: 'approved',
    publicationStatus: 'published',
    isPreviousYear: true,
    examYear: '2024',
  },
  {
    id: 'q-ministry-1',
    segmentId: 'seg-ministry',
    question: 'বাংলাদেশের প্রথম অস্থায়ী সরকার কবে গঠিত হয়?',
    options: { A: '৭ মার্চ ১৯৭১', B: '১০ এপ্রিল ১৯৭১', C: '১৭ এপ্রিল ১৯৭১', D: '১৬ ডিসেম্বর ১৯৭১' },
    correctAnswer: 'B',
    explanation: '১৯৭১ সালের ১০ এপ্রিল মুজিবনগর বা বাংলাদেশের প্রথম অস্থায়ী সরকার গঠিত হয় এবং ১৭ এপ্রিল শপথ গ্রহণ করে।',
    subject: 'মুক্তিযুদ্ধ ও ইতিহাস',
    topic: 'মুজিবনগর সরকার',
    difficulty: 'easy',
    sourceName: 'মন্ত্রণালয় অফিস সহকারী ২০২৩',
    createdAt: '2026-11-05T13:00:00Z',
    publishedAt: '2026-11-05T13:30:00Z',
    verificationStatus: 'approved',
    publicationStatus: 'published',
    isPreviousYear: true,
    examYear: '2023',
  },
  {
    id: 'q-defence-1',
    segmentId: 'seg-defence',
    question: 'কোন ভিটামিনের অভাবে স্কার্ভি রোগ হয়?',
    options: { A: 'ভিটামিন এ', B: 'ভিটামিন বি', C: 'ভিটামিন সি', D: 'ভিটামিন ডি' },
    correctAnswer: 'C',
    explanation: 'ভিটামিন সি (অ্যাসকরবিক অ্যাসিড)-এর অভাবে মাড়ি দিয়ে রক্ত পড়া বা স্কার্ভি রোগ হয়ে থাকে।',
    subject: 'সাধারণ বিজ্ঞান',
    topic: 'পুষ্টি ও ভিটামিন',
    difficulty: 'easy',
    sourceName: 'পুলিশ এসআই নিয়োগ গাইড',
    createdAt: '2026-11-07T09:00:00Z',
    publishedAt: '2026-11-07T09:20:00Z',
    verificationStatus: 'approved',
    publicationStatus: 'published',
  },
  {
    id: 'q-prev-1',
    segmentId: 'seg-previous',
    question: "'অগ্নিবীণা' কাব্যগ্রন্থের প্রথম কবিতা কোনটি?",
    options: { A: 'বিদ্রোহী', B: 'ধূমকেতু', C: 'প্রলয়োল্লাস', D: 'কামাল পাশা' },
    correctAnswer: 'C',
    explanation: "কাজী নজরুল ইসলামের প্রথম কাব্যগ্রন্থ 'অগ্নিবীণা' (১৯২২)-এর প্রথম কবিতা হলো 'প্রলয়োল্লাস'।",
    subject: 'বাংলা সাহিত্য',
    topic: 'কাজী নজরুল ইসলাম',
    difficulty: 'medium',
    sourceName: 'বিগত নিয়োগ প্রশ্ন সংকলন',
    createdAt: '2026-11-10T10:00:00Z',
    publishedAt: '2026-11-10T10:15:00Z',
    verificationStatus: 'approved',
    publicationStatus: 'published',
    isPreviousYear: true,
    examYear: '2024',
  },
  {
    id: 'q-other-1',
    segmentId: 'seg-other',
    question: 'বাংলাদেশের একমাত্র প্রবাল দ্বীপ কোনটি?',
    options: { A: 'সন্দ্বীপ', B: 'হাতিয়া', C: 'সেন্ট মার্টিন', D: 'মহেশখালী' },
    correctAnswer: 'C',
    explanation: 'কক্সবাজার জেলার টেকনাফ থেকে প্রায় ৯ কিমি দক্ষিণে অবস্থিত সেন্ট মার্টিন বাংলাদেশের একমাত্র প্রবাল দ্বীপ।',
    subject: 'বাংলাদেশ পরিচিতি',
    topic: 'ভৌগোলিক অবস্থান',
    difficulty: 'easy',
    sourceName: 'প্রতিযোগিতামূলক পরীক্ষা সংকলন',
    createdAt: '2026-11-12T12:00:00Z',
    publishedAt: '2026-11-12T12:15:00Z',
    verificationStatus: 'approved',
    publicationStatus: 'published',
  },
  ...BCS_EXTRA_QUESTIONS,
  ...PRIMARY_EXTRA_QUESTIONS,
  ...NTRCA_EXTRA_QUESTIONS,
  ...BANK_EXTRA_QUESTIONS,
  ...RAILWAY_EXTRA_QUESTIONS,
  ...GOVT_EXTRA_QUESTIONS,
  ...MINISTRY_EXTRA_QUESTIONS,
  ...DEFENCE_EXTRA_QUESTIONS,
  ...BCS_50TH_QUESTIONS,
  ...BCS_PREV_40_49_QUESTIONS,
  ...BCS_PREV_30_39_QUESTIONS,
  ...BCS_PREV_20_29_QUESTIONS,
  ...BCS_PREV_10_19_QUESTIONS,
  ...PREVIOUS_EXTRA_QUESTIONS,
  ...OTHER_EXTRA_QUESTIONS,
  ...BCS_EXTRA_QUESTIONS_2,
  ...PRIMARY_EXTRA_QUESTIONS_2,
  ...NTRCA_EXTRA_QUESTIONS_2,
  ...BANK_EXTRA_QUESTIONS_2,
  ...RAILWAY_EXTRA_QUESTIONS_2,
  ...GOVT_EXTRA_QUESTIONS_2,
  ...MINISTRY_EXTRA_QUESTIONS_2,
  ...DEFENCE_EXTRA_QUESTIONS_2,
  ...PREVIOUS_EXTRA_QUESTIONS_2,
  ...OTHER_EXTRA_QUESTIONS_2,
  ...BCS_EXTRA_QUESTIONS_3,
  ...PRIMARY_EXTRA_QUESTIONS_3,
  ...NTRCA_EXTRA_QUESTIONS_3,
  ...BANK_EXTRA_QUESTIONS_3,
  ...RAILWAY_EXTRA_QUESTIONS_3,
  ...GOVT_EXTRA_QUESTIONS_3,
  ...MINISTRY_EXTRA_QUESTIONS_3,
  ...DEFENCE_EXTRA_QUESTIONS_3,
  ...PREVIOUS_EXTRA_QUESTIONS_3,
  ...OTHER_EXTRA_QUESTIONS_3,
  ...BCS_EXTRA_QUESTIONS_4,
  ...PRIMARY_EXTRA_QUESTIONS_4,
  ...NTRCA_EXTRA_QUESTIONS_4,
  ...BANK_EXTRA_QUESTIONS_4,
  ...RAILWAY_EXTRA_QUESTIONS_4,
  ...GOVT_EXTRA_QUESTIONS_4,
  ...MINISTRY_EXTRA_QUESTIONS_4,
  ...DEFENCE_EXTRA_QUESTIONS_4,
  ...PREVIOUS_EXTRA_QUESTIONS_4,
  ...OTHER_EXTRA_QUESTIONS_4,
  ...BCS_EXTRA_QUESTIONS_5,
  ...PRIMARY_EXTRA_QUESTIONS_5,
  ...NTRCA_EXTRA_QUESTIONS_5,
  ...BANK_EXTRA_QUESTIONS_5,
  ...RAILWAY_EXTRA_QUESTIONS_5,
  ...GOVT_EXTRA_QUESTIONS_5,
  ...MINISTRY_EXTRA_QUESTIONS_5,
  ...DEFENCE_EXTRA_QUESTIONS_5,
  ...PREVIOUS_EXTRA_QUESTIONS_5,
  ...OTHER_EXTRA_QUESTIONS_5,
  ...BCS_EXTRA_QUESTIONS_6,
  ...PRIMARY_EXTRA_QUESTIONS_6,
  ...NTRCA_EXTRA_QUESTIONS_6,
  ...BANK_EXTRA_QUESTIONS_6,
  ...RAILWAY_EXTRA_QUESTIONS_6,
  ...GOVT_EXTRA_QUESTIONS_6,
  ...MINISTRY_EXTRA_QUESTIONS_6,
  ...DEFENCE_EXTRA_QUESTIONS_6,
  ...PREVIOUS_EXTRA_QUESTIONS_6,
  ...OTHER_EXTRA_QUESTIONS_6,
  ...BCS_EXTRA_QUESTIONS_7,
  ...PRIMARY_EXTRA_QUESTIONS_7,
  ...NTRCA_EXTRA_QUESTIONS_7,
  ...BANK_EXTRA_QUESTIONS_7,
  ...RAILWAY_EXTRA_QUESTIONS_7,
  ...GOVT_EXTRA_QUESTIONS_7,
  ...MINISTRY_EXTRA_QUESTIONS_7,
  ...DEFENCE_EXTRA_QUESTIONS_7,
  ...PREVIOUS_EXTRA_QUESTIONS_7,
  ...OTHER_EXTRA_QUESTIONS_7,
  ...HM_2012_SET1_QUESTIONS,
  ...HM_2012_SET2_QUESTIONS,
  ...HM_2012_SET3_QUESTIONS,
  ...HM_2009_SET1_QUESTIONS,
  ...HM_2009_SET2_QUESTIONS,
  ...HM_2009_SET3_QUESTIONS,
  ...NTRCA_PREV_18TH_QUESTIONS,
  ...NTRCA_PREV_17TH_QUESTIONS,
  ...NTRCA_PREV_16TH_QUESTIONS,
  ...NTRCA_PREV_15TH_QUESTIONS,
  ...NTRCA_PREV_12_TO_14_QUESTIONS,
  ...NTRCA_PREV_9_TO_11_QUESTIONS,
  ...NTRCA_PREV_6_TO_8_QUESTIONS,
];

export const SEED_EXAMS: Exam[] = [
  ...buildSegmentModelTests(SEED_SEGMENTS, SEED_QUESTIONS, 100),
];
