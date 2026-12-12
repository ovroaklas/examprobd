import { buildBanglaPool } from './banglaBank';
import { buildBangladeshPool } from './bangladeshBank';
import {
  deterministicSeedHash,
  type BcsSectionKey,
  type BcsSectionPoolMap,
  type CompactMcq,
} from './bcsSyllabusBuilder';
import { buildEnglishPool } from './englishBank';
import { buildIctPool, buildSciencePool } from './ictScienceBank';
import { buildEthicsPool, buildGeoPool, buildIntlPool } from './intlGeoEthicsBank';
import { buildMathPool, buildMentalPool } from './mathMentalGenerator';

// Precomputed FNV-1a 32-bit hashes of stems already present in regular/previous seed banks
// so none of the 18,000 BCS-200 questions duplicate any existing question in the app.
const EXCLUDED_EXISTING_STEM_HASHES = new Set<number>([
  2783034049, 183198499, 3898458495, 1349923640, 3398012521, 553230941, 70302509, 2497498391,
  154885636, 2156967331, 22161933, 1720899664, 3975544930, 719149415, 1329884276, 3592842240,
  197255789, 4014031958, 1005450670, 2510727152, 1246731966, 1397934861, 3848121055, 829830810,
  4180008911, 2468556830, 1828838995, 4142784674, 1798874531, 1773316052, 872608762, 3584609307,
  2705537807, 813544212, 2283134503, 1841281012, 703637412, 108897590, 923043773, 3593244151,
  104809093, 1340286001, 3752379497, 2875602139, 1743766868, 1572845386, 3660731294, 51980366,
  599700399, 1156510506, 8955105, 2519240307, 2166930953, 106453390, 2739974659, 1517029977,
  3487574790, 1808010674, 704326151, 2272225945, 1192546407, 2565787471, 956714731, 3310943234,
]);

const REQUIRED_COUNTS: Record<BcsSectionKey, number> = {
  bangla: 3150,
  english: 3150,
  bd: 2700,
  intl: 1800,
  geo: 900,
  science: 1350,
  ict: 1350,
  math: 1350,
  mental: 1350,
  ethics: 900,
};

let cachedPools: BcsSectionPoolMap | null = null;

function sanitizePool(
  raw: CompactMcq[],
  needed: number,
  globalSeen: Set<string>
): CompactMcq[] {
  const out: CompactMcq[] = [];
  for (const item of raw) {
    const norm = item[0].trim().toLowerCase();
    if (!norm) continue;
    if (EXCLUDED_EXISTING_STEM_HASHES.has(deterministicSeedHash(norm))) continue;
    if (globalSeen.has(norm)) continue;
    globalSeen.add(norm);
    out.push(item);
    if (out.length >= needed) break;
  }
  return out;
}

export function getBcs200Pools(): BcsSectionPoolMap {
  if (cachedPools) return cachedPools;

  const globalSeen = new Set<string>();
  cachedPools = {
    bangla: sanitizePool(buildBanglaPool(3400), REQUIRED_COUNTS.bangla, globalSeen),
    english: sanitizePool(buildEnglishPool(3400), REQUIRED_COUNTS.english, globalSeen),
    bd: sanitizePool(buildBangladeshPool(3000), REQUIRED_COUNTS.bd, globalSeen),
    intl: sanitizePool(buildIntlPool(2000), REQUIRED_COUNTS.intl, globalSeen),
    geo: sanitizePool(buildGeoPool(1000), REQUIRED_COUNTS.geo, globalSeen),
    science: sanitizePool(buildSciencePool(1500), REQUIRED_COUNTS.science, globalSeen),
    ict: sanitizePool(buildIctPool(1500), REQUIRED_COUNTS.ict, globalSeen),
    math: sanitizePool(buildMathPool(1500), REQUIRED_COUNTS.math, globalSeen),
    mental: sanitizePool(buildMentalPool(1500), REQUIRED_COUNTS.mental, globalSeen),
    ethics: sanitizePool(buildEthicsPool(1000), REQUIRED_COUNTS.ethics, globalSeen),
  };

  return cachedPools;
}
