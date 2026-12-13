import type { Exam, Question } from '../types';
import { getCategoryAllocationForPart } from './bcs200';
import { buildBcsInitial15ModelTests, buildCategorySyllabusModelTests } from './bcs200/bcsSyllabusBuilder';
import { buildSegmentModelTests } from './modelTestBuilder';
import { SEED_CORE_QUESTIONS, SEED_SEGMENTS } from './seedLite';
import { BCS_EXTRA_QUESTIONS } from './banks/bcsBank';
import { PRIMARY_EXTRA_QUESTIONS } from './banks/primaryBank';
import { NTRCA_EXTRA_QUESTIONS } from './banks/ntrcaBank';
import { BANK_EXTRA_QUESTIONS } from './banks/bankJobBank';
import { RAILWAY_EXTRA_QUESTIONS } from './banks/railwayBank';
import { BCS_EXTRA_QUESTIONS_2 } from './banks/bcsBank2';
import { PRIMARY_EXTRA_QUESTIONS_2 } from './banks/primaryBank2';
import { NTRCA_EXTRA_QUESTIONS_2 } from './banks/ntrcaBank2';
import { BANK_EXTRA_QUESTIONS_2 } from './banks/bankJobBank2';
import { RAILWAY_EXTRA_QUESTIONS_2 } from './banks/railwayBank2';
import { BCS_EXTRA_QUESTIONS_3 } from './banks/bcsBank3';
import { PRIMARY_EXTRA_QUESTIONS_3 } from './banks/primaryBank3';
import { NTRCA_EXTRA_QUESTIONS_3 } from './banks/ntrcaBank3';
import { BANK_EXTRA_QUESTIONS_3 } from './banks/bankJobBank3';
import { RAILWAY_EXTRA_QUESTIONS_3 } from './banks/railwayBank3';
import { BCS_EXTRA_QUESTIONS_4 } from './banks/bcsBank4';
import { PRIMARY_EXTRA_QUESTIONS_4 } from './banks/primaryBank4';
import { NTRCA_EXTRA_QUESTIONS_4 } from './banks/ntrcaBank4';
import { BANK_EXTRA_QUESTIONS_4 } from './banks/bankJobBank4';
import { RAILWAY_EXTRA_QUESTIONS_4 } from './banks/railwayBank4';
import { BCS_EXTRA_QUESTIONS_5 } from './banks/bcsBank5';
import { PRIMARY_EXTRA_QUESTIONS_5 } from './banks/primaryBank5';
import { NTRCA_EXTRA_QUESTIONS_5 } from './banks/ntrcaBank5';
import { BANK_EXTRA_QUESTIONS_5 } from './banks/bankJobBank5';
import { RAILWAY_EXTRA_QUESTIONS_5 } from './banks/railwayBank5';
import { BCS_EXTRA_QUESTIONS_6 } from './banks/bcsBank6';
import { PRIMARY_EXTRA_QUESTIONS_6 } from './banks/primaryBank6';
import { NTRCA_EXTRA_QUESTIONS_6 } from './banks/ntrcaBank6';
import { BANK_EXTRA_QUESTIONS_6 } from './banks/bankJobBank6';
import { RAILWAY_EXTRA_QUESTIONS_6 } from './banks/railwayBank6';
import { BCS_EXTRA_QUESTIONS_7 } from './banks/bcsBank7';
import { PRIMARY_EXTRA_QUESTIONS_7 } from './banks/primaryBank7';
import { NTRCA_EXTRA_QUESTIONS_7 } from './banks/ntrcaBank7';
import { BANK_EXTRA_QUESTIONS_7 } from './banks/bankJobBank7';
import { RAILWAY_EXTRA_QUESTIONS_7 } from './banks/railwayBank7';

const PART_A_SEGMENT_IDS = new Set(['seg-bcs', 'seg-primary', 'seg-ntrca', 'seg-bank', 'seg-railway']);
const PART_A_SEGMENTS = SEED_SEGMENTS.filter((s) => PART_A_SEGMENT_IDS.has(s.id));
const BCS_SEGMENT = PART_A_SEGMENTS.find((s) => s.id === 'seg-bcs');
const PART_A_NON_BCS_SEGMENTS = PART_A_SEGMENTS.filter((s) => s.id !== 'seg-bcs');

const BASE_REGULAR_BANK_A_QUESTIONS: Question[] = [
  ...SEED_CORE_QUESTIONS.filter((q) => PART_A_SEGMENT_IDS.has(q.segmentId)),
  ...BCS_EXTRA_QUESTIONS,
  ...PRIMARY_EXTRA_QUESTIONS,
  ...NTRCA_EXTRA_QUESTIONS,
  ...BANK_EXTRA_QUESTIONS,
  ...RAILWAY_EXTRA_QUESTIONS,
  ...BCS_EXTRA_QUESTIONS_2,
  ...PRIMARY_EXTRA_QUESTIONS_2,
  ...NTRCA_EXTRA_QUESTIONS_2,
  ...BANK_EXTRA_QUESTIONS_2,
  ...RAILWAY_EXTRA_QUESTIONS_2,
  ...BCS_EXTRA_QUESTIONS_3,
  ...PRIMARY_EXTRA_QUESTIONS_3,
  ...NTRCA_EXTRA_QUESTIONS_3,
  ...BANK_EXTRA_QUESTIONS_3,
  ...RAILWAY_EXTRA_QUESTIONS_3,
  ...BCS_EXTRA_QUESTIONS_4,
  ...PRIMARY_EXTRA_QUESTIONS_4,
  ...NTRCA_EXTRA_QUESTIONS_4,
  ...BANK_EXTRA_QUESTIONS_4,
  ...RAILWAY_EXTRA_QUESTIONS_4,
  ...BCS_EXTRA_QUESTIONS_5,
  ...PRIMARY_EXTRA_QUESTIONS_5,
  ...NTRCA_EXTRA_QUESTIONS_5,
  ...BANK_EXTRA_QUESTIONS_5,
  ...RAILWAY_EXTRA_QUESTIONS_5,
  ...BCS_EXTRA_QUESTIONS_6,
  ...PRIMARY_EXTRA_QUESTIONS_6,
  ...NTRCA_EXTRA_QUESTIONS_6,
  ...BANK_EXTRA_QUESTIONS_6,
  ...RAILWAY_EXTRA_QUESTIONS_6,
  ...BCS_EXTRA_QUESTIONS_7,
  ...PRIMARY_EXTRA_QUESTIONS_7,
  ...NTRCA_EXTRA_QUESTIONS_7,
  ...BANK_EXTRA_QUESTIONS_7,
  ...RAILWAY_EXTRA_QUESTIONS_7,
];

const BASE_NON_BCS_EXAMS: Exam[] = buildSegmentModelTests(
  PART_A_NON_BCS_SEGMENTS,
  BASE_REGULAR_BANK_A_QUESTIONS,
  100
);

const partAAlloc = getCategoryAllocationForPart('A', 10);
const bcsInitial15 = BCS_SEGMENT
  ? buildBcsInitial15ModelTests(
      BCS_SEGMENT,
      BASE_REGULAR_BANK_A_QUESTIONS.filter((q) => q.segmentId === 'seg-bcs'),
      partAAlloc
    )
  : { questions: [], exams: [] };

const partACategoryTests = PART_A_SEGMENTS.map((seg) =>
  buildCategorySyllabusModelTests(seg, partAAlloc, 16, 10)
);

export const REGULAR_BANK_A_QUESTIONS: Question[] = [
  ...BASE_REGULAR_BANK_A_QUESTIONS,
  ...bcsInitial15.questions,
  ...partACategoryTests.flatMap((bundle) => bundle.questions),
];

export const REGULAR_BANK_A_EXAMS: Exam[] = [
  ...bcsInitial15.exams,
  ...BASE_NON_BCS_EXAMS,
  ...partACategoryTests.flatMap((bundle) => bundle.exams),
];
