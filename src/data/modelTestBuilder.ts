import type { Exam, ExamSegment, Question } from '../types';

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const BN_TO_EN_MAP: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

export function toBnDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function toEnDigits(value: string | number): string {
  return String(value).replace(/[০-৯]/g, (d) => BN_TO_EN_MAP[d] ?? d);
}

export function extractModelTestSerial(exam: Pick<Exam, 'id' | 'titleBn' | 'titleEn'>): number {
  const mtMatch = exam.id.match(/-mt-(\d+)/i);
  if (mtMatch) {
    const n = Number(mtMatch[1]);
    if (Number.isFinite(n) && n > 0) return n;
  }

  for (const rawTitle of [exam.titleBn, exam.titleEn]) {
    if (!rawTitle) continue;
    const norm = toEnDigits(rawTitle);
    const labeledMatch = norm.match(/(?:মডেল\s*টেস্ট|model\s*test|test|সেট|set|পর্ব|part)\s*[-–—:#]*\s*(\d+)/i);
    if (labeledMatch) {
      const n = Number(labeledMatch[1]);
      if (Number.isFinite(n) && n > 0 && n <= 500) return n;
    }
  }

  for (const rawTitle of [exam.titleEn, exam.titleBn]) {
    if (!rawTitle) continue;
    const norm = toEnDigits(rawTitle).trim();
    const trailingMatch = norm.match(/(\d+)\s*$/);
    if (trailingMatch) {
      const n = Number(trailingMatch[1]);
      if (Number.isFinite(n) && n > 0 && n <= 500) return n;
    }
  }

  // Avoid matching random timestamp/salt suffixes like exam-1732859123456-482
  if (!/-\d{10,}-\d+$/.test(exam.id)) {
    const idMatch = exam.id.match(/-(\d+)$/);
    if (idMatch) {
      const n = Number(idMatch[1]);
      if (Number.isFinite(n) && n > 0 && n <= 500) return n;
    }
  }

  return 999999;
}

export function sortExamsBySerial(exams: Exam[], segments: ExamSegment[]): Exam[] {
  const segOrderMap = new Map(segments.map((s, idx) => [s.id, Number(s.order) || idx + 1]));
  return exams.slice().sort((a, b) => {
    const segDiff = (segOrderMap.get(a.segmentId) ?? 999) - (segOrderMap.get(b.segmentId) ?? 999);
    if (segDiff !== 0) return segDiff;
    const serialDiff = extractModelTestSerial(a) - extractModelTestSerial(b);
    if (serialDiff !== 0) return serialDiff;
    return a.id.localeCompare(b.id, undefined, { numeric: true });
  });
}

export function isPreviousYearQuestion(
  q: Pick<Question, 'id' | 'previousArchiveOnly'>
): boolean {
  return (
    Boolean(q.previousArchiveOnly) ||
    q.id.startsWith('bcs50-q-') ||
    q.id.startsWith('hm-') ||
    q.id.startsWith('ntrca-prev-')
  );
}

export function isPreviousYearExam(e: Pick<Exam, 'id'>): boolean {
  return e.id.startsWith('exam-previous-');
}

export function getBcsSubjectOrderIndex(subjectRaw?: string): number {
  const s = (subjectRaw || '').trim().toLowerCase();
  if (!s) return 99;
  if (s.includes('বাংলাদেশ')) return 2;
  if (s.includes('বাংলা')) return 0;
  if (s.includes('english') || s.includes('ইংরেজি')) return 1;
  if (s.includes('আন্তর্জাতিক')) return 3;
  if (s.includes('ভূগোল') || s.includes('পরিবেশ') || s.includes('দুর্যোগ')) return 4;
  if (s.includes('বিজ্ঞান')) return 5;
  if (s.includes('কম্পিউটার') || s.includes('তথ্যপ্রযুক্তি') || s.includes('তথ্য ও যোগাযোগ')) return 6;
  if (s.includes('গণিত') || s.includes('গাণিতিক')) return 7;
  if (s.includes('মানসিক')) return 8;
  if (s.includes('নৈতিকতা') || s.includes('সুশাসন') || s.includes('মূল্যবোধ')) return 9;
  return 99;
}

export function buildSegmentModelTests(
  segments: ExamSegment[],
  questions: Question[],
  minQuestionsPerTest = 100
): Exam[] {
  const published = questions.filter((q) => q.publicationStatus !== 'draft' && !isPreviousYearQuestion(q));
  const exams: Exam[] = [];

  for (const seg of segments) {
    const segQs = published.filter((q) => q.segmentId === seg.id);
    if (segQs.length === 0) continue;

    const testCount = Math.max(1, Math.floor(segQs.length / minQuestionsPerTest));
    const shortSlug = seg.id.replace(/^seg-/, '');

    for (let i = 0; i < testCount; i++) {
      const start = i * minQuestionsPerTest;
      const end = i === testCount - 1 ? segQs.length : (i + 1) * minQuestionsPerTest;
      const rawChunk = segQs.slice(start, end);
      const chunk =
        seg.id === 'seg-bcs'
          ? rawChunk
              .map((q, idx) => ({ q, idx, rank: getBcsSubjectOrderIndex(q.subject) }))
              .sort((a, b) => a.rank - b.rank || a.idx - b.idx)
              .map((item) => item.q)
          : rawChunk;
      const numStr = String(i + 1).padStart(2, '0');
      const numBn = toBnDigits(numStr);

      const totalQuestions = chunk.length;
      const totalMarks = chunk.length;
      const durationMinutes = Math.max(seg.defaultDurationMinutes || 60, Math.ceil(totalQuestions * 0.6));
      const negativeMarkPerWrong = seg.defaultNegativeMark;
      const passingMarks = Math.max(1, Math.round(((seg.defaultPassMarks || 40) / 100) * totalMarks));
      const isFirst = i === 0;

      exams.push({
        id: `exam-${shortSlug}-mt-${numStr}`,
        titleBn: `${seg.nameBn} — মডেল টেস্ট ${numBn}`,
        titleEn: `${seg.nameEn} — Model Test ${numStr}`,
        segmentId: seg.id,
        questionIds: chunk.map((q) => q.id),
        totalQuestions,
        totalMarks,
        marksDistribution: String(totalMarks),
        durationMinutes,
        negativeMarkPerWrong,
        passingMarks,
        randomQuestionOrder: false,
        randomOptionOrder: false,
        maxAttempts: 20,
        startDate: isFirst ? '2026-11-18T00:00' : undefined,
        endDate: isFirst ? '2026-12-31T23:59' : undefined,
        resultPublishedDate: isFirst ? '2026-11-20T00:00' : undefined,
        instructionsBn: `এই মডেল টেস্টে মোট ${toBnDigits(totalQuestions)}টি প্রশ্ন রয়েছে। প্রতিটি সঠিক উত্তরের জন্য ১ নম্বর এবং প্রতিটি ভুল উত্তরের জন্য ${toBnDigits(negativeMarkPerWrong)} নম্বর কাটা যাবে। নির্ধারিত ${toBnDigits(durationMinutes)} মিনিটের মধ্যে পরীক্ষা শেষ করুন।`,
        instructionsEn: `This model test contains ${totalQuestions} questions. Each correct answer carries 1 mark and ${negativeMarkPerWrong} marks will be deducted for each wrong answer. Complete the test within ${durationMinutes} minutes.`,
        status: isFirst ? 'live' : 'practice',
        featured: isFirst && ['seg-bcs', 'seg-primary', 'seg-bank'].includes(seg.id),
      });
    }
  }

  return exams;
}
