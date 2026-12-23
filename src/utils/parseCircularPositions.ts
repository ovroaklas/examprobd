import type { JobCircularPosition } from '../types';

const BN_TO_EN_DIGIT: Record<string, string> = {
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

function bnToEnDigits(raw: string): string {
  return String(raw || '').replace(/[০-৯]/g, (ch) => BN_TO_EN_DIGIT[ch] || ch);
}

export function extractSpecificAgencyHost(urlRaw?: string | null): string {
  if (!urlRaw) return '';
  try {
    const u = new URL(urlRaw.trim());
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (!host) return '';
    // Ignore aggregator portals that host many different organizations
    if (
      host === 'alljobs.teletalk.com.bd' ||
      host === 'teletalk.com.bd' ||
      host === 'bdjobs.com' ||
      host === 'jobs.bdjobs.com' ||
      host === 'hotjobs.bdjobs.com'
    ) {
      return '';
    }
    if (host.endsWith('.teletalk.com.bd') || host.endsWith('.gov.bd')) {
      return host;
    }
  } catch {
    // ignore invalid URL
  }
  return '';
}

export function isUmbrellaCircularTitle(title?: string | null): boolean {
  const t = String(title || '').trim();
  if (!t) return false;
  return /(ক্যাটাগরিতে|নিয়োগ\s*বিজ্ঞপ্তি|নিয়োগ\s*বিজ্ঞপ্তি|circular|recruitment\s*notice|একাধিক\s*পদ)/i.test(
    t
  );
}

function splitRespectingParens(text: string): string[] {
  const out: string[] = [];
  let buf = '';
  let depth = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);

    if (depth === 0 && (ch === ',' || ch === '،' || ch === ';' || ch === '\n')) {
      const piece = buf.trim();
      if (piece) out.push(piece);
      buf = '';
    } else {
      buf += ch;
    }
  }
  const last = buf.trim();
  if (last) out.push(last);
  return out;
}

interface SlFeeRule {
  from: number;
  to: number;
  fee: string;
}

function parseFeeBySerialRules(summary: string): { rules: SlFeeRule[]; singleFee: string } {
  const feeMatch = summary.match(/আবেদন\s*ফি[^।:\n]{0,35}:\s*([^।\n]+)/i);
  if (!feeMatch?.[1]) {
    return { rules: [], singleFee: '' };
  }
  const feeText = feeMatch[1].trim();
  const rules: SlFeeRule[] = [];

  // Patterns like: "১-৬ নং পদের জন্য ১১২ টাকা", "৭ নং পদের জন্য ৫৬ টাকা", "১–৪ নং পদের জন্য ২২৩ টাকা"
  const rangeRegex =
    /([০-৯\d]+)\s*(?:[-–—]|থেকে)\s*([০-৯\d]+)\s*নং(?:\s*পদের\s*জন্য|\s*পদ)?\s*([^,;।]{1,40}?টাকা)/gi;
  for (const m of feeText.matchAll(rangeRegex)) {
    const from = Number(bnToEnDigits(m[1]));
    const to = Number(bnToEnDigits(m[2]));
    const fee = m[3].trim();
    if (Number.isFinite(from) && Number.isFinite(to) && from >= 1 && to >= from && fee) {
      rules.push({ from, to, fee });
    }
  }

  const singleSlRegex =
    /(?:^|[,;\s])([০-৯\d]+)\s*নং\s*পদের\s*জন্য\s*([^,;।]{1,40}?টাকা)/gi;
  for (const m of feeText.matchAll(singleSlRegex)) {
    const idx = Number(bnToEnDigits(m[1]));
    const fee = m[2].trim();
    if (Number.isFinite(idx) && idx >= 1 && fee) {
      const overlapsRange = rules.some((r) => idx >= r.from && idx <= r.to);
      if (!overlapsRange) {
        rules.push({ from: idx, to: idx, fee });
      }
    }
  }

  if (rules.length > 0) {
    return { rules, singleFee: '' };
  }

  // Uniform fee for all posts (e.g. "ব্যাংক চার্জসহ ৫৩০ টাকা", "১০০০ টাকা")
  const flatMatch = feeText.match(/([^,;।]{0,25}?[০-৯\d,]+\s*টাকা)/i);
  if (flatMatch?.[1]) {
    return { rules: [], singleFee: flatMatch[1].trim() };
  }

  return { rules: [], singleFee: '' };
}

function resolveFeeForSerial(
  sl: number,
  parsedFee: { rules: SlFeeRule[]; singleFee: string },
  fallbackFee: string
): string {
  for (const rule of parsedFee.rules) {
    if (sl >= rule.from && sl <= rule.to) {
      return rule.fee;
    }
  }
  if (parsedFee.singleFee) return parsedFee.singleFee;
  return fallbackFee;
}

export function parsePositionsFromSummary(
  summary: string | undefined,
  opts?: {
    fallbackFee?: string;
    fallbackQualification?: string;
    fallbackSalary?: string;
    applyUrl?: string;
  }
): JobCircularPosition[] {
  const raw = String(summary || '').trim();
  if (!raw) return [];

  const fallbackFee = String(opts?.fallbackFee || '').trim();
  const fallbackQualification = String(opts?.fallbackQualification || '').trim();
  const fallbackSalary = String(opts?.fallbackSalary || '').trim();
  const applyUrl = String(opts?.applyUrl || '').trim();

  // Extract section right after "পদসমূহ:" / "প্রকল্পের পদসমূহ:" / "পদের নাম:" / "পদ:"
  const sectionMatch = raw.match(
    /(?:প্রকল্পের\s*)?(?:পদসমূহ|পদের\s*তালিকা|পদের\s*নাম|পদ)\s*:\s*([\s\S]+?)(?=\s*[—–-]{1,2}\s*মোট|\s*মোট\s*[০-৯\d]+\s*(?:টি|ক্যাটাগরি)|।|$)/i
  );
  if (!sectionMatch?.[1]) return [];

  const rawList = sectionMatch[1]
    .replace(/^\s*(?:[-•*]|[০-৯\d]+[.)])\s*/, '')
    .trim();
  if (!rawList) return [];

  const segments = splitRespectingParens(rawList);
  const parsedFee = parseFeeBySerialRules(raw);
  const out: JobCircularPosition[] = [];
  const seen = new Set<string>();

  for (const seg of segments) {
    if (out.length >= 60) break;
    const cleaned = seg
      .replace(/^\s*(?:[-•*]|[০-৯\d]+[.)])\s*/, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned || cleaned.length < 2) continue;

    // Stop if a stray trailing sentence fragment crept in
    if (/^(?:মোট|আবেদন|বয়স|বয়স|স্মারক|বিজ্ঞপ্তি|লিখিত|শুধুমাত্র)/i.test(cleaned)) continue;

    // Parse "পদের নাম ১২টি" / "পদের নাম (১২টি)" / "পদের নাম - ১২ টি"
    let postName = cleaned;
    let vacancies = '';

    const tailVacMatch = cleaned.match(
      /^(.+?)\s*(?:[-–—:]\s*|\(\s*|\s+)([০-৯\d,]+\s*(?:টি|জন))(?:\s*\))?\s*$/
    );
    if (tailVacMatch) {
      postName = tailVacMatch[1].replace(/[-–—:,]+$/, '').trim();
      vacancies = tailVacMatch[2].replace(/\s+/g, ' ').trim();
    }

    if (!postName || postName.length < 2 || postName.length > 200) continue;
    const dedupeKey = postName.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const sl = out.length + 1;
    const rowFee = resolveFeeForSerial(sl, parsedFee, fallbackFee);

    const item: JobCircularPosition = {
      postName,
      vacancies,
      qualification: fallbackQualification,
      applicationFee: rowFee,
    };
    if (fallbackSalary) item.salaryGrade = fallbackSalary;
    if (applyUrl && /^https?:\/\/.+/i.test(applyUrl)) item.applyUrl = applyUrl;
    out.push(item);
  }

  return out;
}
