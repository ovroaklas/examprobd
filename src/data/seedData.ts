import type { Exam, Question } from '../types';
import {
  isStandaloneAppRuntime,
  readOfflineBankCache,
  writeOfflineBankCache,
} from '../utils/offlineBankCache';
import { SEED_HOME_SUMMARY } from './seedLite';

export {
  DEFAULT_SITE_SETTINGS,
  SEED_CORE_QUESTIONS,
  SEED_HOME_SUMMARY,
  SEED_SEGMENTS,
} from './seedLite';

let regularPromise: Promise<{ questions: Question[]; exams: Exam[] }> | null = null;
let previousPromise: Promise<Question[]> | null = null;

function getBuildId(): string {
  try {
    return typeof __APP_BUILD_ID__ === 'string' ? __APP_BUILD_ID__ : 'dev';
  } catch {
    return 'dev';
  }
}

function yieldToBrowserFrame(delayMs = 80): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  return new Promise((resolve) => {
    window.setTimeout(() => {
      window.requestAnimationFrame(() => resolve());
    }, delayMs);
  });
}

function waitMs(ms: number): Promise<void> {
  if (ms <= 0 || typeof window === 'undefined') return Promise.resolve();
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export interface ProgressiveSeedCallbacks {
  onRegularPart?: (partial: { questions: Question[]; exams: Exam[] }) => void;
  onPreviousPart?: (partialQuestions: Question[]) => void;
  fastMode?: boolean;
}

export function loadRegularSeedData(
  callbacks?: ProgressiveSeedCallbacks
): Promise<{ questions: Question[]; exams: Exam[] }> {
  if (!regularPromise) {
    regularPromise = (async () => {
      const isApp = isStandaloneAppRuntime();
      if (isApp) {
        const cached = await readOfflineBankCache('regular');
        const currentBuildId = getBuildId();
        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        const cacheMatchesBuild =
          currentBuildId !== 'dev' &&
          cached?.buildId === currentBuildId &&
          (cached?.questions?.length || 0) >= SEED_HOME_SUMMARY.nonPreviousTotal;
        if (cached && cached.exams && (isOffline || cacheMatchesBuild)) {
          return { questions: cached.questions, exams: cached.exams };
        }
      }

      const partAPromise = import('./seedRegularBanksA');
      const partBPromise = callbacks?.fastMode
        ? import('./seedRegularBanksB')
        : waitMs(200).then(() => import('./seedRegularBanksB'));

      const partA = await partAPromise;
      callbacks?.onRegularPart?.({
        questions: partA.REGULAR_BANK_A_QUESTIONS,
        exams: partA.REGULAR_BANK_A_EXAMS,
      });

      if (!callbacks?.fastMode) {
        await yieldToBrowserFrame(40);
      }

      const partB = await partBPromise;
      const combined = {
        questions: [...partA.REGULAR_BANK_A_QUESTIONS, ...partB.REGULAR_BANK_B_QUESTIONS],
        exams: [...partA.REGULAR_BANK_A_EXAMS, ...partB.REGULAR_BANK_B_EXAMS],
      };

      if (isApp) {
        void writeOfflineBankCache('regular', combined.questions, combined.exams);
      }

      return combined;
    })().catch((err) => {
      regularPromise = null;
      throw err;
    });
  }
  return regularPromise;
}

export function loadPreviousSeedData(
  callbacks?: ProgressiveSeedCallbacks
): Promise<Question[]> {
  if (!previousPromise) {
    previousPromise = (async () => {
      const isApp = isStandaloneAppRuntime();
      if (isApp) {
        const cached = await readOfflineBankCache('previous');
        const currentBuildId = getBuildId();
        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        const cacheMatchesBuild =
          currentBuildId !== 'dev' &&
          cached?.buildId === currentBuildId &&
          (cached?.questions?.length || 0) >= SEED_HOME_SUMMARY.previousYearTotal;
        if (cached && (isOffline || cacheMatchesBuild)) {
          return cached.questions;
        }
      }

      const partAPromise = import('./seedPreviousBanksA');
      const partBPromise = import('./seedPreviousBanksB');

      const partA = await partAPromise;
      callbacks?.onPreviousPart?.(partA.PREVIOUS_BANK_A_QUESTIONS);

      if (!callbacks?.fastMode) {
        await yieldToBrowserFrame(40);
      }

      const partB = await partBPromise;
      const combined = [...partA.PREVIOUS_BANK_A_QUESTIONS, ...partB.PREVIOUS_BANK_B_QUESTIONS];

      if (isApp) {
        void writeOfflineBankCache('previous', combined);
      }

      return combined;
    })().catch((err) => {
      previousPromise = null;
      throw err;
    });
  }
  return previousPromise;
}
