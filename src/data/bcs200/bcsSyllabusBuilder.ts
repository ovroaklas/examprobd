import type { Exam, ExamSegment, OptionKey, Question } from '../../types';
import { toBnDigits } from '../modelTestBuilder';

export type BcsSectionKey =
  | 'bangla'
  | 'english'
  | 'bd'
  | 'intl'
  | 'geo'
  | 'science'
  | 'ict'
  | 'math'
  | 'mental'
  | 'ethics';

export interface BcsSectionConfig {
  key: BcsSectionKey;
  subjectBn: string;
  subjectEn: string;
  count: number;
}

export const BCS_SYLLABUS_SECTIONS: readonly BcsSectionConfig[] = [
  { key: 'bangla', subjectBn: 'বাংলা ভাষা ও সাহিত্য', subjectEn: 'Bangla Language & Literature', count: 35 },
  { key: 'english', subjectBn: 'ইংরেজি ভাষা ও সাহিত্য', subjectEn: 'English Language & Literature', count: 35 },
  { key: 'bd', subjectBn: 'বাংলাদেশ বিষয়াবলি', subjectEn: 'Bangladesh Affairs', count: 30 },
  { key: 'intl', subjectBn: 'আন্তর্জাতিক বিষয়াবলি', subjectEn: 'International Affairs', count: 20 },
  {
    key: 'geo',
    subjectBn: 'ভূগোল, পরিবেশ ও দুর্যোগ ব্যবস্থাপনা',
    subjectEn: 'Geography, Environment & Disaster Management',
    count: 10,
  },
  { key: 'science', subjectBn: 'সাধারণ বিজ্ঞান', subjectEn: 'General Science', count: 15 },
  { key: 'ict', subjectBn: 'কম্পিউটার ও তথ্যপ্রযুক্তি', subjectEn: 'Computer & Information Technology', count: 15 },
  { key: 'math', subjectBn: 'গাণিতিক যুক্তি', subjectEn: 'Mathematical Reasoning', count: 15 },
  { key: 'mental', subjectBn: 'মানসিক দক্ষতা', subjectEn: 'Mental Ability', count: 15 },
  {
    key: 'ethics',
    subjectBn: 'নৈতিকতা, মূল্যবোধ ও সুশাসন',
    subjectEn: 'Ethics, Values & Good Governance',
    count: 10,
  },
] as const;

export const BCS_200_MARKS_DISTRIBUTION_BN =
  'বাংলা ৩৫ + ইংরেজি ৩৫ + বাংলাদেশ ৩০ + আন্তর্জাতিক ২০ + ভূগোল ১০ + বিজ্ঞান ১৫ + কম্পিউটার ১৫ + গণিত ১৫ + মানসিক দক্ষতা ১৫ + নৈতিকতা ১০ = ২০০';

export type CompactMcq = [
  question: string,
  optA: string,
  optB: string,
  optC: string,
  optD: string,
  correctAnswer: OptionKey,
  topic?: string,
];

export type BcsSectionPoolMap = Record<BcsSectionKey, CompactMcq[]>;

export function deterministicSeedHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function buildShuffledMcq(
  question: string,
  correctText: string,
  distractors: string[],
  seedKey: string,
  topic?: string
): CompactMcq {
  const uniqueDistractors: string[] = [];
  const normCorrect = correctText.trim().toLowerCase();
  for (const d of distractors) {
    const clean = String(d || '').trim();
    if (!clean) continue;
    if (clean.toLowerCase() === normCorrect) continue;
    if (uniqueDistractors.some((u) => u.toLowerCase() === clean.toLowerCase())) continue;
    uniqueDistractors.push(clean);
    if (uniqueDistractors.length === 3) break;
  }
  while (uniqueDistractors.length < 3) {
    uniqueDistractors.push(`বিকল্প ${uniqueDistractors.length + 1}`);
  }

  const h = deterministicSeedHash(seedKey);
  const ansIndex = h % 4;
  const order = [0, 1, 2];
  if ((h >> 3) % 2 === 1) order.reverse();
  if ((h >> 5) % 3 === 1) {
    const first = order.shift()!;
    order.push(first);
  }

  const options = ['', '', '', ''];
  options[ansIndex] = correctText.trim();
  let di = 0;
  for (let i = 0; i < 4; i++) {
    if (i !== ansIndex) {
      options[i] = uniqueDistractors[order[di++]];
    }
  }
  const letters: OptionKey[] = ['A', 'B', 'C', 'D'];
  return [question, options[0], options[1], options[2], options[3], letters[ansIndex], topic];
}

export const SEGMENT_OFFSET_INDEX: Record<string, number> = {
  'seg-bcs': 0,
  'seg-primary': 1,
  'seg-ntrca': 2,
  'seg-bank': 3,
  'seg-railway': 4,
  'seg-govt': 5,
  'seg-ministry': 6,
  'seg-defence': 7,
  'seg-other': 8,
};

export function buildBcs200ModelTestsForSegment(
  seg: ExamSegment,
  pools: BcsSectionPoolMap,
  startSerial = 16,
  testCount = 10
): { questions: Question[]; exams: Exam[] } {
  const segSlot = SEGMENT_OFFSET_INDEX[seg.id] ?? 0;
  const shortSlug = seg.id.replace(/^seg-/, '');
  const questions: Question[] = [];
  const exams: Exam[] = [];

  for (let t = 0; t < testCount; t++) {
    const globalTestIndex = segSlot * testCount + t; // 0..89 across 9 segments
    const serial = startSerial + t;
    const numStr = String(serial).padStart(2, '0');
    const numBn = toBnDigits(numStr);
    const sourceName = `${seg.nameBn} — মডেল টেস্ট ${numBn}`;
    const qIds: string[] = [];
    let qCounter = 0;

    for (const sec of BCS_SYLLABUS_SECTIONS) {
      const pool = pools[sec.key];
      const startIdx = globalTestIndex * sec.count;
      for (let i = 0; i < sec.count; i++) {
        qCounter++;
        const item = pool[startIdx + i];
        if (!item) {
          throw new Error(
            `Insufficient pool items for ${sec.key}: needed index ${startIdx + i}, pool length ${pool.length}`
          );
        }
        const qId = `q-${shortSlug}-bcs200-mt${numStr}-${String(qCounter).padStart(3, '0')}`;
        qIds.push(qId);
        const day = String(((qCounter + t) % 25) + 1).padStart(2, '0');
        questions.push({
          id: qId,
          segmentId: seg.id,
          question: item[0],
          options: {
            A: item[1],
            B: item[2],
            C: item[3],
            D: item[4],
          },
          correctAnswer: item[5],
          explanation: '',
          subject: sec.subjectBn,
          topic: item[6] || sec.subjectBn,
          difficulty: qCounter % 3 === 0 ? 'hard' : qCounter % 2 === 0 ? 'medium' : 'easy',
          sourceName,
          createdAt: `2026-12-${day}T09:00:00Z`,
          publishedAt: `2026-12-${day}T09:30:00Z`,
          verificationStatus: 'approved',
          publicationStatus: 'published',
          isPreviousYear: false,
        });
      }
    }

    exams.push({
      id: `exam-${shortSlug}-mt-${numStr}`,
      titleBn: `${seg.nameBn} — মডেল টেস্ট ${numBn}`,
      titleEn: `${seg.nameEn} — Model Test ${numStr}`,
      segmentId: seg.id,
      questionIds: qIds,
      totalQuestions: 200,
      totalMarks: 200,
      marksDistribution: BCS_200_MARKS_DISTRIBUTION_BN,
      durationMinutes: 120,
      negativeMarkPerWrong: 0.5,
      passingMarks: 100,
      randomQuestionOrder: false,
      randomOptionOrder: false,
      maxAttempts: 20,
      instructionsBn:
        'বর্তমান বিসিএস প্রিলিমিনারি সিলেবাস ও মানবণ্টন অনুযায়ী ২০০ নম্বরের পূর্ণাঙ্গ মডেল টেস্ট (বাংলা ৩৫, ইংরেজি ৩৫, বাংলাদেশ ৩০, আন্তর্জাতিক ২০, ভূগোল ১০, বিজ্ঞান ১৫, কম্পিউটার ১৫, গণিত ১৫, মানসিক দক্ষতা ১৫, নৈতিকতা ১০)। প্রতিটি ভুল উত্তরের জন্য ০.৫০ নম্বর কাটা যাবে। সময় ১২০ মিনিট।',
      instructionsEn:
        'Full 200-mark model test aligned with the current BCS Preliminary syllabus (Bangla 35, English 35, Bangladesh 30, International 20, Geography 10, Science 15, ICT 15, Math 15, Mental Ability 15, Ethics 10). 0.50 marks deducted per wrong answer. Duration: 120 minutes.',
      status: 'practice',
      featured: false,
    });
  }

  return { questions, exams };
}
