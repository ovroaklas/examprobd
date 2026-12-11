import type { Question } from '../types';
import { BCS_PREV_20_29_QUESTIONS } from './banks/bcsPrev20to29Bank';
import { BCS_PREV_10_19_QUESTIONS } from './banks/bcsPrev10to19Bank';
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
import { BANK_SENIOR_OFFICER_2024_QUESTIONS } from './banks/bankSeniorOfficer2024Bank';
import { BANK_SENIOR_OFFICER_2025_QUESTIONS } from './banks/bankSeniorOfficer2025Bank';
import { BANK_OFFICER_2026_QUESTIONS } from './banks/bankOfficer2026Bank';

export const PREVIOUS_BANK_B_QUESTIONS: Question[] = [
  ...BCS_PREV_20_29_QUESTIONS,
  ...BCS_PREV_10_19_QUESTIONS,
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
  ...BANK_SENIOR_OFFICER_2024_QUESTIONS,
  ...BANK_SENIOR_OFFICER_2025_QUESTIONS,
  ...BANK_OFFICER_2026_QUESTIONS,
];
