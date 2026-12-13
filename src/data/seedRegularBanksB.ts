import type { Exam, Question } from '../types';
import { getCategoryAllocationForPart } from './bcs200';
import { buildCategorySyllabusModelTests } from './bcs200/bcsSyllabusBuilder';
import { buildSegmentModelTests } from './modelTestBuilder';
import { SEED_CORE_QUESTIONS, SEED_SEGMENTS } from './seedLite';
import { GOVT_EXTRA_QUESTIONS } from './banks/govtBank';
import { MINISTRY_EXTRA_QUESTIONS } from './banks/ministryBank';
import { DEFENCE_EXTRA_QUESTIONS } from './banks/defenceBank';
import { PREVIOUS_EXTRA_QUESTIONS } from './banks/previousBank';
import { OTHER_EXTRA_QUESTIONS } from './banks/otherBank';
import { GOVT_EXTRA_QUESTIONS_2 } from './banks/govtBank2';
import { MINISTRY_EXTRA_QUESTIONS_2 } from './banks/ministryBank2';
import { DEFENCE_EXTRA_QUESTIONS_2 } from './banks/defenceBank2';
import { PREVIOUS_EXTRA_QUESTIONS_2 } from './banks/previousBank2';
import { OTHER_EXTRA_QUESTIONS_2 } from './banks/otherBank2';
import { GOVT_EXTRA_QUESTIONS_3 } from './banks/govtBank3';
import { MINISTRY_EXTRA_QUESTIONS_3 } from './banks/ministryBank3';
import { DEFENCE_EXTRA_QUESTIONS_3 } from './banks/defenceBank3';
import { PREVIOUS_EXTRA_QUESTIONS_3 } from './banks/previousBank3';
import { OTHER_EXTRA_QUESTIONS_3 } from './banks/otherBank3';
import { GOVT_EXTRA_QUESTIONS_4 } from './banks/govtBank4';
import { MINISTRY_EXTRA_QUESTIONS_4 } from './banks/ministryBank4';
import { DEFENCE_EXTRA_QUESTIONS_4 } from './banks/defenceBank4';
import { PREVIOUS_EXTRA_QUESTIONS_4 } from './banks/previousBank4';
import { OTHER_EXTRA_QUESTIONS_4 } from './banks/otherBank4';
import { GOVT_EXTRA_QUESTIONS_5 } from './banks/govtBank5';
import { MINISTRY_EXTRA_QUESTIONS_5 } from './banks/ministryBank5';
import { DEFENCE_EXTRA_QUESTIONS_5 } from './banks/defenceBank5';
import { PREVIOUS_EXTRA_QUESTIONS_5 } from './banks/previousBank5';
import { OTHER_EXTRA_QUESTIONS_5 } from './banks/otherBank5';
import { GOVT_EXTRA_QUESTIONS_6 } from './banks/govtBank6';
import { MINISTRY_EXTRA_QUESTIONS_6 } from './banks/ministryBank6';
import { DEFENCE_EXTRA_QUESTIONS_6 } from './banks/defenceBank6';
import { PREVIOUS_EXTRA_QUESTIONS_6 } from './banks/previousBank6';
import { OTHER_EXTRA_QUESTIONS_6 } from './banks/otherBank6';
import { GOVT_EXTRA_QUESTIONS_7 } from './banks/govtBank7';
import { MINISTRY_EXTRA_QUESTIONS_7 } from './banks/ministryBank7';
import { DEFENCE_EXTRA_QUESTIONS_7 } from './banks/defenceBank7';
import { PREVIOUS_EXTRA_QUESTIONS_7 } from './banks/previousBank7';
import { OTHER_EXTRA_QUESTIONS_7 } from './banks/otherBank7';

const PART_B_SEGMENT_IDS = new Set(['seg-govt', 'seg-ministry', 'seg-defence', 'seg-previous', 'seg-other']);
const PART_B_SEGMENTS = SEED_SEGMENTS.filter((s) => PART_B_SEGMENT_IDS.has(s.id));
const PART_B_ACTIVE_SEGMENTS = PART_B_SEGMENTS.filter((s) => s.id !== 'seg-previous');

const BASE_REGULAR_BANK_B_QUESTIONS: Question[] = [
  ...SEED_CORE_QUESTIONS.filter((q) => PART_B_SEGMENT_IDS.has(q.segmentId)),
  ...GOVT_EXTRA_QUESTIONS,
  ...MINISTRY_EXTRA_QUESTIONS,
  ...DEFENCE_EXTRA_QUESTIONS,
  ...PREVIOUS_EXTRA_QUESTIONS,
  ...OTHER_EXTRA_QUESTIONS,
  ...GOVT_EXTRA_QUESTIONS_2,
  ...MINISTRY_EXTRA_QUESTIONS_2,
  ...DEFENCE_EXTRA_QUESTIONS_2,
  ...PREVIOUS_EXTRA_QUESTIONS_2,
  ...OTHER_EXTRA_QUESTIONS_2,
  ...GOVT_EXTRA_QUESTIONS_3,
  ...MINISTRY_EXTRA_QUESTIONS_3,
  ...DEFENCE_EXTRA_QUESTIONS_3,
  ...PREVIOUS_EXTRA_QUESTIONS_3,
  ...OTHER_EXTRA_QUESTIONS_3,
  ...GOVT_EXTRA_QUESTIONS_4,
  ...MINISTRY_EXTRA_QUESTIONS_4,
  ...DEFENCE_EXTRA_QUESTIONS_4,
  ...PREVIOUS_EXTRA_QUESTIONS_4,
  ...OTHER_EXTRA_QUESTIONS_4,
  ...GOVT_EXTRA_QUESTIONS_5,
  ...MINISTRY_EXTRA_QUESTIONS_5,
  ...DEFENCE_EXTRA_QUESTIONS_5,
  ...PREVIOUS_EXTRA_QUESTIONS_5,
  ...OTHER_EXTRA_QUESTIONS_5,
  ...GOVT_EXTRA_QUESTIONS_6,
  ...MINISTRY_EXTRA_QUESTIONS_6,
  ...DEFENCE_EXTRA_QUESTIONS_6,
  ...PREVIOUS_EXTRA_QUESTIONS_6,
  ...OTHER_EXTRA_QUESTIONS_6,
  ...GOVT_EXTRA_QUESTIONS_7,
  ...MINISTRY_EXTRA_QUESTIONS_7,
  ...DEFENCE_EXTRA_QUESTIONS_7,
  ...PREVIOUS_EXTRA_QUESTIONS_7,
  ...OTHER_EXTRA_QUESTIONS_7,
];

const BASE_REGULAR_BANK_B_EXAMS: Exam[] = buildSegmentModelTests(
  PART_B_SEGMENTS,
  BASE_REGULAR_BANK_B_QUESTIONS,
  100
);

const partBAlloc = getCategoryAllocationForPart('B', 10);
const partBCategoryTests = PART_B_ACTIVE_SEGMENTS.map((seg) =>
  buildCategorySyllabusModelTests(seg, partBAlloc, 16, 10)
);

export const REGULAR_BANK_B_QUESTIONS: Question[] = [
  ...BASE_REGULAR_BANK_B_QUESTIONS,
  ...partBCategoryTests.flatMap((bundle) => bundle.questions),
];

export const REGULAR_BANK_B_EXAMS: Exam[] = [
  ...BASE_REGULAR_BANK_B_EXAMS,
  ...partBCategoryTests.flatMap((bundle) => bundle.exams),
];
