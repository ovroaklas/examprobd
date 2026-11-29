import type { Exam, ExamSegment, Question } from '../types';

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBnDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function extractModelTestSerial(exam: Pick<Exam, 'id' | 'titleBn' | 'titleEn'>): number {
  const idMatch = exam.id.match(/-mt-(\d+)$/i) || exam.id.match(/-(\d+)$/);
  if (idMatch) {
    const n = Number(idMatch[1]);
    if (Number.isFinite(n) && n > 0) return n;
  }
  const enMatch = (exam.titleEn || '').match(/(\d+)\s*$/);
  if (enMatch) {
    const n = Number(enMatch[1]);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 999;
}

export function buildSegmentModelTests(
  segments: ExamSegment[],
  questions: Question[],
  minQuestionsPerTest = 100
): Exam[] {
  const published = questions.filter((q) => q.publicationStatus !== 'draft');
  const exams: Exam[] = [];

  for (const seg of segments) {
    const segQs = published.filter((q) => q.segmentId === seg.id);
    if (segQs.length === 0) continue;

    const testCount = Math.max(1, Math.floor(segQs.length / minQuestionsPerTest));
    const shortSlug = seg.id.replace(/^seg-/, '');

    for (let i = 0; i < testCount; i++) {
      const start = i * minQuestionsPerTest;
      const end = i === testCount - 1 ? segQs.length : (i + 1) * minQuestionsPerTest;
      const chunk = segQs.slice(start, end);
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
