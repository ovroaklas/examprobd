import type { OptionKey, Question } from '../../types';

export type RawMcqTuple = [
  question: string,
  optA: string,
  optB: string,
  optC: string,
  optD: string,
  correctAnswer: OptionKey,
  explanation: string,
  subject: string,
  topic: string,
  difficulty?: 'easy' | 'medium' | 'hard',
  examYear?: string,
  noSingleAnswer?: boolean
];

export function buildBankQuestions(
  segmentId: string,
  idPrefix: string,
  sourceName: string,
  rows: RawMcqTuple[],
  isPreviousYear = false,
  previousArchiveOnly = false
): Question[] {
  return rows.map((r, idx) => {
    const n = idx + 1;
    const day = String((idx % 25) + 1).padStart(2, '0');
    return {
      id: `${idPrefix}-${n}`,
      segmentId,
      question: r[0],
      options: { A: r[1], B: r[2], C: r[3], D: r[4] },
      correctAnswer: r[5],
      explanation: r[6],
      subject: r[7],
      topic: r[8],
      difficulty: r[9] || (idx % 3 === 0 ? 'easy' : idx % 3 === 1 ? 'medium' : 'hard'),
      sourceName,
      createdAt: `2026-11-${day}T09:00:00Z`,
      publishedAt: `2026-11-${day}T09:30:00Z`,
      verificationStatus: 'approved',
      publicationStatus: 'published',
      isPreviousYear,
      ...(previousArchiveOnly ? { previousArchiveOnly: true } : {}),
      ...(r[10] ? { examYear: r[10] } : {}),
      ...(r[11] ? { noSingleAnswer: true } : {}),
    };
  });
}
