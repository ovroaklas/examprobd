import type { Question } from '../types';
import { BCS_50TH_QUESTIONS } from './banks/bcs50thBank';
import { BCS_PREV_40_49_QUESTIONS } from './banks/bcsPrev40to49Bank';
import { BCS_PREV_30_39_QUESTIONS } from './banks/bcsPrev30to39Bank';

export const PREVIOUS_BANK_A_QUESTIONS: Question[] = [
  ...BCS_50TH_QUESTIONS,
  ...BCS_PREV_40_49_QUESTIONS,
  ...BCS_PREV_30_39_QUESTIONS,
];
