import { buildBanglaPool } from './banglaBank';
import { buildBangladeshPool } from './bangladeshBank';
import {
  CATEGORY_MODEL_BLUEPRINTS,
  createCategoryAllocationState,
  deterministicSeedHash,
  diversifyPoolOrder,
  type BcsSectionKey,
  type BcsSectionPoolMap,
  type CategoryAllocationState,
  type CompactMcq,
} from './bcsSyllabusBuilder';
import { buildCategorySpecificItems, type CategoryTaggedItem } from './categorySpecificBank';
import { buildEnglishPool } from './englishBank';
import { buildIctPool, buildSciencePool } from './ictScienceBank';
import { buildEthicsPool, buildGeoPool, buildIntlPool } from './intlGeoEthicsBank';
import { buildMathPool, buildMentalPool } from './mathMentalGenerator';

// Precomputed FNV-1a 32-bit hashes of stems already present in regular/previous seed banks
// so none of the new questions duplicate any existing question in the app.
const EXCLUDED_EXISTING_STEM_HASHES = new Set<number>([
  2783034049, 183198499, 3898458495, 1349923640, 3398012521, 553230941, 70302509, 2497498391,
  154885636, 2156967331, 22161933, 1720899664, 3975544930, 719149415, 1329884276, 3592842240,
  197255789, 4014031958, 1005450670, 2510727152, 1246731966, 1397934861, 3848121055, 829830810,
  4180008911, 2468556830, 1828838995, 4142784674, 1798874531, 1773316052, 872608762, 3584609307,
  2705537807, 813544212, 2283134503, 1841281012, 703637412, 108897590, 923043773, 3593244151,
  104809093, 1340286001, 3752379497, 2875602139, 1743766868, 1572845386, 3660731294, 51980366,
  599700399, 1156510506, 8955105, 2519240307, 2166930953, 106453390, 2739974659, 1517029977,
  3487574790, 1808010674, 704326151, 2272225945, 1192546407, 2565787471, 956714731, 3310943234,
  3865037060,
]);

let cachedBase: { pools: BcsSectionPoolMap; catSpecific: CategoryTaggedItem[] } | null = null;

function sanitizeAndDiversifyPool(
  raw: CompactMcq[],
  poolKey: BcsSectionKey,
  globalSeen: Set<string>
): CompactMcq[] {
  const deduped: CompactMcq[] = [];
  for (const item of raw) {
    const norm = item[0].trim().toLowerCase();
    if (!norm) continue;
    if (EXCLUDED_EXISTING_STEM_HASHES.has(deterministicSeedHash(norm))) continue;
    if (globalSeen.has(norm)) continue;
    globalSeen.add(norm);
    deduped.push(item);
  }
  return diversifyPoolOrder(deduped, poolKey);
}

function getBasePoolsAndTags(): { pools: BcsSectionPoolMap; catSpecific: CategoryTaggedItem[] } {
  if (cachedBase) return cachedBase;

  const globalSeen = new Set<string>();
  const rawCatSpecific = buildCategorySpecificItems();
  const catSpecific: CategoryTaggedItem[] = [];
  for (const entry of rawCatSpecific) {
    const norm = entry.mcq[0].trim().toLowerCase();
    if (!norm) continue;
    if (EXCLUDED_EXISTING_STEM_HASHES.has(deterministicSeedHash(norm))) continue;
    if (globalSeen.has(norm)) continue;
    globalSeen.add(norm);
    catSpecific.push(entry);
  }

  const pools: BcsSectionPoolMap = {
    bangla: sanitizeAndDiversifyPool(buildBanglaPool(3500), 'bangla', globalSeen),
    english: sanitizeAndDiversifyPool(buildEnglishPool(3400), 'english', globalSeen),
    bd: sanitizeAndDiversifyPool(buildBangladeshPool(3000), 'bd', globalSeen),
    intl: sanitizeAndDiversifyPool(buildIntlPool(2000), 'intl', globalSeen),
    geo: sanitizeAndDiversifyPool(buildGeoPool(1000), 'geo', globalSeen),
    science: sanitizeAndDiversifyPool(buildSciencePool(850), 'science', globalSeen),
    ict: sanitizeAndDiversifyPool(buildIctPool(780), 'ict', globalSeen),
    math: sanitizeAndDiversifyPool(buildMathPool(2400), 'math', globalSeen),
    mental: sanitizeAndDiversifyPool(buildMentalPool(950), 'mental', globalSeen),
    ethics: sanitizeAndDiversifyPool(buildEthicsPool(1000), 'ethics', globalSeen),
  };

  cachedBase = { pools, catSpecific };
  return cachedBase;
}

export const BCS_INITIAL_15_TOPUP_COUNTS: Record<BcsSectionKey, number> = {
  bangla: 208,
  english: 199,
  bd: 198,
  intl: 122,
  geo: 83,
  science: 129,
  ict: 136,
  math: 139,
  mental: 176,
  ethics: 105,
};

const PART_A_SEG_ORDER = ['seg-bcs', 'seg-primary', 'seg-ntrca', 'seg-bank', 'seg-railway'] as const;

export function getCategoryAllocationForPart(part: 'A' | 'B', testCount = 10): CategoryAllocationState {
  const { pools, catSpecific } = getBasePoolsAndTags();
  const state = createCategoryAllocationState(pools, catSpecific);

  if (part === 'B') {
    for (const key of Object.keys(BCS_INITIAL_15_TOPUP_COUNTS) as BcsSectionKey[]) {
      state.cursors[key] += BCS_INITIAL_15_TOPUP_COUNTS[key];
    }

    for (const segId of PART_A_SEG_ORDER) {
      const bp = CATEGORY_MODEL_BLUEPRINTS[segId];
      if (!bp) continue;
      for (const sec of bp.sections) {
        const tagged = state.tagMap?.get(`${segId}:${sec.key}`) || [];
        let consumedFromPool = 0;
        for (let t = 0; t < testCount; t++) {
          let taggedForTest = 0;
          for (let i = 0; i < tagged.length; i++) {
            if (taggedForTest >= sec.count) break;
            if (i % testCount === t) taggedForTest++;
          }
          consumedFromPool += sec.count - taggedForTest;
        }
        state.cursors[sec.key] += consumedFromPool;
      }
    }
  }

  return state;
}
