import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { createWorker, recognize } from 'tesseract.js';
import type {
  BulkPaper,
  DraftQuestion,
  ExamSegment,
  OptionKey,
  PaperMeta,
  PdfColMode,
  PdfEngineMode,
  PdfOcrLang,
} from '../types';

if (pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

export function toEnglishDigits(str: string): string {
  const bnDigits = '০১২৩৪৫৬৭৮৯';
  return String(str || '').replace(/[০-৯]/g, (ch) => String(bnDigits.indexOf(ch)));
}

export function mapOptionLetter(ch: string): OptionKey | '' {
  const c = String(ch || '').trim();
  if (c === 'ক' || c.toUpperCase() === 'A') return 'A';
  if (c === 'খ' || c.toUpperCase() === 'B') return 'B';
  if (c === 'গ' || c.toUpperCase() === 'C') return 'C';
  if (c === 'ঘ' || c.toUpperCase() === 'D') return 'D';
  return '';
}

export function makeGoogleVerifyUrl(question: string, options?: { A?: string; B?: string } | null): string {
  const optHint = options ? `${options.A || ''} ${options.B || ''}` : '';
  return `https://www.google.com/search?q=${encodeURIComponent(`${String(question || '').trim()} ${optHint.trim()}`.trim())}`;
}

export function buildAutoExplanation(
  qObj: { question: string; options?: { A?: string; B?: string; C?: string; D?: string }; correctAnswer: OptionKey },
  examName?: string
): string {
  const letter = qObj.correctAnswer || 'A';
  const optText = qObj.options?.[letter] || '';
  const qText = String(qObj.question || '');
  const hasBn = /[\u0980-\u09FF]/.test(qText);
  const isMath = /\d|[০-৯]|অনুপাত|শতকরা|সুদ|গড়|সংখ্যা|লাভ|ক্ষতি|বয়স|কোণ|ক্ষেত্রফল|সমাধান|percentage|interest|ratio/i.test(qText);
  const src = examName ? ` (${examName})` : '';
  if (!optText) {
    return `সঠিক উত্তর: ${letter}।${src ? ` সূত্র:${src}` : ''}`;
  }
  if (!hasBn) {
    return `সঠিক উত্তর: ${letter}) ${optText}। প্রদত্ত প্রশ্ন${src} অনুসারে সঠিক বিকল্পটি হলো "${optText}"।`;
  }
  if (isMath) {
    return `সঠিক উত্তর: ${letter}) ${optText}। প্রদত্ত গাণিতিক শর্তানুসারে হিসাব ও মান যাচাই করলে নির্ণেয় ফলাফল "${optText}" পাওয়া যায়।`;
  }
  return `সঠিক উত্তর: ${letter}) ${optText}। প্রদত্ত তথ্য${src} অনুযায়ী সঠিক উত্তরটি হলো "${optText}"।`;
}

export function isPlaceholderExplanation(exp?: string, autoExp?: string): boolean {
  const t = String(exp || '').trim();
  if (!t) return true;
  if (autoExp && t === String(autoExp).trim()) return true;
  return t.startsWith('সঠিক উত্তর:') || t.includes('যুক্ত করা হবে');
}

export function parseNumericValue(str: string): number {
  const clean = toEnglishDigits(String(str || '')).replace(/\u0964/g, '.');
  const m = clean.match(/(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : NaN;
}

export function parseTotalMarks(marksStr: string, fallbackCount: number): number {
  const v = parseNumericValue(marksStr);
  if (!isNaN(v) && v > 0) return v;
  return Math.max(1, fallbackCount || 1);
}

export function detectSegmentFromText(text: string): string {
  const t = String(text || '');
  if (/বিসিএস|\bbcs\b|প্রিলিমিনারি\s*টেস্ট/i.test(t)) return 'seg-bcs';
  if (/প্রাথমিক\s*শিক্ষক|প্রাইমারি|primary\s*(teacher|assistant)|\bdpe\b/i.test(t)) return 'seg-primary';
  if (/এনটিআরসিএ|\bntrca\b|শিক্ষক\s*নিবন্ধন|নিবন্ধন/i.test(t)) return 'seg-ntrca';
  if (/ব্যাংক|\bbank\b|সোনালী|জনতা|অগ্রণী|রূপালী|বাংলাদেশ\s*ব্যাংক|senior\s*officer/i.test(t)) return 'seg-bank';
  if (/রেলওয়ে|railway|স্টেশন\s*মাস্টার|পয়েন্টসম্যান/i.test(t)) return 'seg-railway';
  if (/পুলিশ|সাব[- ]?ইন্সপেক্টর|সার্জেন্ট|ডিফেন্স|সেনাবাহিনী|নৌবাহিনী|বিমান\s*বাহিনী|আনসার|বিজিবি|police|defence|army|navy/i.test(t))
    return 'seg-defence';
  if (/মন্ত্রণালয়|অধিদপ্তর|ministry|directorate|অফিস\s*সহা|প্রশাসনিক\s*কর্মকর্তা/i.test(t)) return 'seg-ministry';
  if (/সরকারি\s*চাকরি|অডিটর|খাদ্য|সমাজসেবা|গ্রেড|\bnsi\b|দুদক|নির্বাচন\s*কমিশন|পরিবার\s*পরিকল্পনা|নিয়োগ\s*পরীক্ষা/i.test(t))
    return 'seg-govt';
  if (/বিগত|previous\s*year|সালের\s*প্রশ্ন/i.test(t)) return 'seg-previous';
  return 'seg-other';
}

function detectExamTitleFromText(rawText: string, fallbackName: string): string {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  for (let i = 0; i < Math.min(8, lines.length); i++) {
    const line = lines[i];
    if (
      line.length >= 5 &&
      line.length <= 100 &&
      !/^(?:প্রশ্ন\s*)?[(\[]?[0-9০-৯]+[.)\]:\-]/.test(line) &&
      !/^[(\[]?[কখগঘA-Da-d][.)\]]/.test(line) &&
      !/^(?:সময়|সময়|পূর্ণমান|মানব[ন্টণ্ট]ন|নেগেটিভ|তারিখ|Time|Duration|Total\s*Marks|Negative)\s*[:ঃ\-]/i.test(line)
    ) {
      return line;
    }
  }
  if (fallbackName && fallbackName.trim()) return fallbackName.trim();
  return 'চাকরি পরীক্ষার প্রশ্নপত্র';
}

export function detectExamMetadata(
  rawText: string,
  fallbackName: string,
  questionCount: number,
  segments: ExamSegment[]
): PaperMeta {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const headerBlock = lines.slice(0, 18).join('\n');
  const examName = detectExamTitleFromText(rawText, fallbackName);
  const segmentId = detectSegmentFromText(`${examName}\n${headerBlock}`);
  const segObj = segments.find((s) => s.id === segmentId) || segments[0];

  let durationMinutes = NaN;
  const timeM = headerBlock.match(
    /(?:সময়|সময়|Duration|Time)\s*[:ঃ\-=]?\s*([0-9০-৯]+(?:[.\u0964][0-9০-৯]+)?)\s*(ঘণ্টা|ঘন্টা|hrs?|hours?|মিনিট|মি\.|mins?|minutes?)?/i
  );
  if (timeM) {
    const val = parseNumericValue(timeM[1]);
    const unit = (timeM[2] || '').toLowerCase();
    if (!isNaN(val) && val > 0) {
      durationMinutes = /ঘণ্টা|ঘন্টা|hr|hour/.test(unit) ? Math.round(val * 60) : Math.round(val);
    }
  }
  if (isNaN(durationMinutes)) {
    const altTime = headerBlock.match(/([0-9০-৯]+)\s*(?:মিনিট|minutes?|mins?)/i);
    if (altTime) durationMinutes = Math.round(parseNumericValue(altTime[1]));
  }
  if (isNaN(durationMinutes) || durationMinutes <= 0) {
    durationMinutes = questionCount > 0 ? Math.max(5, questionCount) : segObj ? segObj.defaultDurationMinutes : 60;
  }

  let marksDistribution = '';
  let totalMarks = NaN;
  const distLineM = headerBlock.match(/(?:মানব[ন্টণ্ট]ন|Marks\s*Distribution)\s*[:ঃ\-=]\s*([^\n|]+)/i);
  if (distLineM) marksDistribution = distLineM[1].trim();
  const marksM = headerBlock.match(
    /(?:পূর্ণমান|পূর্ণ\s*মান|মোট\s*নম্বর|সর্বমোট\s*নম্বর|Total\s*Marks?|Full\s*Marks?|Marks?)\s*[:ঃ\-=]?\s*([0-9০-৯]+(?:[.\u0964][0-9০-৯]+)?)/i
  );
  if (marksM) {
    totalMarks = parseNumericValue(marksM[1]);
    if (!marksDistribution) marksDistribution = `পূর্ণমান: ${totalMarks}`;
  }
  if (!marksDistribution) {
    const fallbackTotal = !isNaN(totalMarks) ? totalMarks : questionCount > 0 ? questionCount : 100;
    totalMarks = fallbackTotal;
    marksDistribution = `মোট নম্বর: ${fallbackTotal}`;
  } else if (isNaN(totalMarks)) {
    totalMarks = parseTotalMarks(marksDistribution, questionCount);
  }

  let negativeMark = NaN;
  if (/(?:নেগেটিভ\s*মার্ক\s*(?:নেই|নাই)|no\s*negative\s*mark)/i.test(headerBlock)) {
    negativeMark = 0;
  } else {
    const negM = headerBlock.match(
      /(?:নেগেটিভ\s*মার্ক(?:িং)?|ভুল\s*উত্তরের?\s*জন্য(?:\s*কাটা(?:\s*যাবে|\s*হবে)?)?|কাটা\s*(?:যাবে|হবে)|Negative\s*Mark(?:ing)?)[^0-9০-৯\n]{0,25}([0-9০-৯]+(?:[.\u0964][0-9০-৯]+)?)/i
    );
    if (negM) negativeMark = parseNumericValue(negM[1]);
  }
  if (isNaN(negativeMark)) {
    negativeMark = segObj ? segObj.defaultNegativeMark : 0.25;
  }

  return {
    segmentId,
    examName,
    durationMinutes,
    marksDistribution,
    totalMarks,
    negativeMark,
  };
}

// --- Bengali Font & Bijoy-to-Unicode Normalization ---
const LEGACY_BENGALI_FONT_RE =
  /sutonny|bijoy|adorsho|tonny|bangsee|boishakhi|kongsho|chitra|mohua|falguni|proshika|borno|sulekha|nikosh.*ansi|kalpurush.*ansi|ansi/i;

const WIN1252_C1_MAP: Record<number, string> = {
  0x80: '\u20AC', 0x82: '\u201A', 0x83: '\u0192', 0x84: '\u201E', 0x85: '\u2026',
  0x86: '\u2020', 0x87: '\u2021', 0x88: '\u02C6', 0x89: '\u2030', 0x8a: '\u0160',
  0x8b: '\u2039', 0x8c: '\u0152', 0x8e: '\u017D', 0x91: '\u2018', 0x92: '\u2019',
  0x93: '\u201C', 0x94: '\u201D', 0x95: '\u2022', 0x96: '\u2013', 0x97: '\u2014',
  0x98: '\u02DC', 0x99: '\u2122', 0x9a: '\u0161', 0x9b: '\u203A', 0x9c: '\u0153',
  0x9e: '\u017E', 0x9f: '\u0178',
};

const WIN1252_REVERSE_BYTE: Record<number, number> = {};
Object.keys(WIN1252_C1_MAP).forEach((k) => {
  WIN1252_REVERSE_BYTE[WIN1252_C1_MAP[Number(k)].charCodeAt(0)] = Number(k);
});

function normalizeWin1252ControlBytes(str: string): string {
  const s = String(str || '');
  if (!/[\u0080-\u009F]/.test(s)) return s;
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code >= 0x80 && code <= 0x9f && WIN1252_C1_MAP[code]) {
      out += WIN1252_C1_MAP[code];
    } else {
      out += s[i];
    }
  }
  return out;
}

function fixUtf8Mojibake(str: string): string {
  const s = String(str || '');
  if (!/(?:à¦|à§|Ã[\x80-\xBF])/.test(s)) return s;
  try {
    const bytes = new Uint8Array(s.length);
    let ok = true;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (c <= 255) {
        bytes[i] = c;
      } else if (WIN1252_REVERSE_BYTE[c] !== undefined) {
        bytes[i] = WIN1252_REVERSE_BYTE[c];
      } else {
        ok = false;
        break;
      }
    }
    if (ok && typeof TextDecoder !== 'undefined') {
      const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      if (/[\u0980-\u09FF]/.test(decoded)) return decoded;
    }
  } catch {
    // ignore
  }
  return s;
}

const BIJOY_PRE_MAP: [string, string][] = [
  ['||', '॥'],
  ['Av', 'আ'], ['A', 'অ'], ['B', 'ই'], ['C', 'ঈ'], ['D', 'উ'], ['E', 'ঊ'],
  ['F', 'ঋ'], ['G', 'এ'], ['H', 'ঐ'], ['I', 'ও'], ['J', 'ঔ'],
  ['K¡', 'ক্ব'], ['K¬', 'ক্ল'], ['Kª', 'ক্র'], ['K', 'ক'], ['L', 'খ'],
  ['MÖ', 'গ্র'], ['Mø', 'গ্ল'], ['Mœ', 'গ্ন'], ['M', 'গ'], ['Nœ', 'ঘ্ন'], ['N', 'ঘ'], ['O', 'ঙ'],
  ['P', 'চ'], ['Q', 'ছ'], ['R', 'জ'], ['S', 'ঝ'], ['T', 'ঞ'],
  ['U', 'ট'], ['V', 'ঠ'], ['W', 'ড'], ['X', 'ঢ'], ['Y', 'ণ'],
  ['Z¡', 'ত্ব'], ['Z¥', 'ত্ম'], ['Z§', 'ত্ম'], ['Zœ', 'ত্ন'], ['Z', 'ত'], ['_', 'থ'], ['`', 'দ'], ['a', 'ধ'],
  ['b§', 'ন্ম'], ['b¥', 'ন্ম'], ['b¡', 'ন্ব'], ['bœ', 'ন্ন'], ['b', 'ন'],
  ['cÖ', 'প্র'], ['c§', 'প্ম'], ['cœ', 'প্ন'], ['c', 'প'],
  ['d¬', 'ফ্ল'], ['dª', 'ফ্র'], ['d', 'ফ'],
  ['eª', 'ব্র'], ['e¬', 'ব্ল'], ['e', 'ব'],
  ['fÖ', 'ভ্র'], ['f¬', 'ভ্ল'], ['f', 'ভ'],
  ['gÖ', 'ম্র'], ['gø', 'ম্ল'], ['g¥', 'ম্ম'], ['g§', 'ম্ম'], ['gœ', 'ম্ন'], ['g', 'ম'],
  ['h', 'য'], ['iæ', 'রু'], ['iy', 'রু'], ['i‚', 'রু'], ['iƒ', 'রূ'], ['i~', 'রূ'], ['i', 'র'], ['j', 'ল'],
  ['kÖ', 'শ্র'], ['k¦', 'শ্ব'], ['k§', 'শ্ম'], ['kœ', 'শ্ন'], ['k', 'শ'],
  ['lÖ', 'ষ্র'], ['l§', 'ষ্ম'], ['l–', 'ষ্ট'], ['l', 'ষ'],
  ['mÖ', 'স্র'], ['m', 'স'], ['nœ', 'হ্ন'], ['nª', 'হ্র'], ['n§', 'হ্ম'], ['n', 'হ'],
  ['o', 'ড়'], ['p', 'ঢ়'], ['q', 'য়'], ['r', 'ৎ'],
  ['s', 'ং'], ['t', 'ঃ'], ['u', 'ঁ'],
  ['¯’', 'স্থ'], ['¯‘', 'স্থ'], ['¯^', 'স্ব'], ['¯ú', 'স্প'], ['¯‹', 'স্ক'], ['¯Í', 'স্ত'], ['¯—', 'স্ত'],
  ['¯–', 'স্ট'], ['¯“', 'স্ফ'], ['¯§', 'স্ম'], ['¯œ', 'স্ন'], ['¯ø', 'স্ল'], ['¯¿', 'স্র'],
  ['¤§', 'ম্ম'], ['¤ú', 'ম্প'], ['¤¢', 'ম্ভ'], ['¤^', 'ম্ব'], ['¤œ', 'ম্ন'], ['¤ø', 'ম্ল'], ['¤', 'ম্'],
  ['šÍ', 'ন্ত'], ['š’', 'ন্থ'], ['š‘', 'ন্থ'], ['š¿', 'ন্ত্র'], ['š^', 'ন্ব'], ['šœ', 'ন্ন'], ['š§', 'ন্ম'], ['š', 'ন্'],
  ['¶', 'ক্ষ'], ['ÿ', 'ক্ষ'], ['Á', 'জ্ঞ'], ['Â', 'ঞ্চ'], ['Ã', 'ঞ্ছ'], ['Ä', 'ঞ্জ'], ['Å', 'ঞ্ঝ'],
  ['Æ', 'ট্ট'], ['Ç', 'ড্ড'], ['È', 'ণ্ড'], ['É', 'ণ্ঠ'], ['Ê', 'দ্দ'], ['Ë', 'ত্ত'],
  ['Ì', 'ত্থ'], ['Í', 'ন্দ'], ['Î', 'ত্র'], ['Ï', 'দ্দ'], ['Ð', 'দ্ধ'], ['Ñ', 'দ্ভ'],
  ['Ò', 'ধ্ব'], ['Ó', 'ম্ভ'], ['Ô', 'ষ্ক'], ['Õ', 'ষ্ট'], ['Ö', '্র'], ['×', 'স্ত'],
  ['Ø', 'দ্ব'], ['Ù', 'স্ব'], ['Ú', 'স্ক'], ['Û', 'স্প'], ['Ü', 'ন্ধ'], ['Ý', 'ক্স'],
  ['Þ', 'জ্ঞ'], ['ß', 'প্ত'], ['æ', 'ু'],
  ['°', 'ঙ্গ'], ['±', 'ঙ্গ'], ['²', 'ঙ্ক্ষ'], ['³', 'ক্ত'], ['´', 'ক্ত'], ['µ', 'ক্র'],
  ['·', 'ক্স'], ['¸', 'গ্ন'], ['¹', 'গ্ধ'], ['º', 'গ্র'], ['»', 'গ্ল'], ['¼', 'ঙ্ক'],
  ['½', 'ঙ্গ'], ['¾', 'জ্জ'], ['¿', 'ত্র'],
  ['ð', 'ষ্ণ'], ['ñ', 'স্ন'], ['ò', 'হু'], ['ó', 'হ্ল'], ['ô', 'হ্ব'],
  ['ö', '্র'], ['÷', '্র'], ['ø', '্ল'], ['ù', 'ু'], ['ú', 'প'], ['û', 'ূ'], ['ü', 'ৃ'], ['þ', '্র'],
  ['ï', 'শু'], ['¡', '্ব'], ['¦', '্ব'], ['^', '্ব'], ['¬', '্ল'], ['§', '্ম'], ['’', '্থ'], ['”', '্ধ'], ['“', '্ভ'],
  ['‹', '্ক'], ['›', 'ন্ত'], ['œ', '্ন'], ['–', '্ট'], ['—', '্ত'],
  ['v', 'া'], ['w', 'ি'], ['x', 'ী'], ['y', 'ু'], ['z', 'ু'], ['~', 'ূ'], ['‚', 'ু'], ['ƒ', 'ূ'],
  ['„', 'ৃ'], ['…', 'ৃ'], ['‡', 'ে'], ['†', 'ে'], ['ˆ', 'ৈ'], ['‰', 'ৈ'], ['Š', '\u09D7'], ['•', '\u09D7'],
  ['¨', '্য'], ['©', 'র্'], ['ª', '্র'], ['«', '্র'], ['&', '্'],
  ['|', '।'], ['0', '০'], ['1', '১'], ['2', '২'], ['3', '৩'], ['4', '৪'],
  ['5', '৫'], ['6', '৬'], ['7', '৭'], ['8', '৮'], ['9', '৯'],
].sort((a, b) => b[0].length - a[0].length) as [string, string][];

const BN_C_CLUSTER_SRC =
  '[\\u0995-\\u09B9\\u09DC-\\u09DF]\\u09BC?(?:\\u09CD[\\u0995-\\u09B9\\u09DC-\\u09DF\\u09AF\\u09B0\\u09AC]\\u09BC?){0,3}';
const RE_BIJOY_KAR = new RegExp(`([\\u09BF\\u09C7\\u09C8])(${BN_C_CLUSTER_SRC})([\\u09BE\\u09D7]?)`, 'g');
const RE_VISUAL_KAR = new RegExp(
  `(^|[^\\u0995-\\u09B9\\u09DC-\\u09DF\\u09BC\\u09CD])([\\u09BF\\u09C7\\u09C8])(${BN_C_CLUSTER_SRC})([\\u09BE\\u09D7]?)`,
  'g'
);
const RE_BIJOY_REPH = new RegExp(`(${BN_C_CLUSTER_SRC}[\\u09BC\\u09BE-\\u09CC\\u09D7]*)\\u09B0\\u09CD`, 'g');

function convertBijoyLineToUnicode(line: string): string {
  let s = normalizeWin1252ControlBytes(String(line || ''));
  if (!s) return '';
  const tokens: string[] = [];
  function stash(m: string) {
    const idx = tokens.length;
    tokens.push(m);
    return `\uFFF0${idx}\uFFF1`;
  }
  s = s.replace(/[\u0980-\u09FF\u200D]+/g, stash);
  s = s.replace(
    /(?:^|\s)(?:Ans|Answer|Correct|Explanation|Note|Time|Duration|Total\s*Marks|Negative\s*Mark)\s*[:\-=](?:\s*[A-Da-d](?=\s|$|[.,;]))?/gi,
    stash
  );
  s = s.replace(/(?:^|\s)([A-Da-d])\s*[).](?=\s)/g, (full) => stash(full));
  s = s.replace(/(?:^|\s)•(?=\s|$)/g, stash);
  s = s.replace(/https?:\/\/\S+/gi, stash);

  let out = '';
  let i = 0;
  while (i < s.length) {
    if (s[i] === '\uFFF0') {
      const endPos = s.indexOf('\uFFF1', i);
      if (endPos !== -1) {
        out += s.slice(i, endPos + 1);
        i = endPos + 1;
        continue;
      }
    }
    let matched = false;
    for (let j = 0; j < BIJOY_PRE_MAP.length; j++) {
      const key = BIJOY_PRE_MAP[j][0];
      if (s.startsWith(key, i)) {
        out += BIJOY_PRE_MAP[j][1];
        i += key.length;
        matched = true;
        break;
      }
    }
    if (!matched) {
      out += s[i];
      i++;
    }
  }

  out = out.replace(/\uFFF0(\d+)\uFFF1/g, (_, idxStr) => tokens[Number(idxStr)] || '');
  out = out
    .replace(RE_BIJOY_KAR, (_, kar, cons, post) => {
      let vowel = kar + (post || '');
      if (kar === '\u09C7' && post === '\u09BE') vowel = '\u09CB';
      else if (kar === '\u09C7' && post === '\u09D7') vowel = '\u09CC';
      return cons + vowel;
    })
    .replace(/\u09C7\u09BE/g, '\u09CB')
    .replace(/\u09C7\u09D7/g, '\u09CC')
    .replace(/\u09D7/g, '\u09CC')
    .replace(RE_BIJOY_REPH, '\u09B0\u09CD$1');
  return out;
}

export function normalizeUnicodeBengali(txt: string): string {
  let s = normalizeWin1252ControlBytes(fixUtf8Mojibake(String(txt || '')));
  if (!s) return '';

  s = s
    .replace(/\u09B0\u200D\u09CD\u09AF/g, '\uFFF2')
    .replace(/[\u200B\u200C\u200D\u200E\u200F\uFEFF\u00AD]/g, '')
    .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
    .replace(/\uFFF2/g, '\u09B0\u200D\u09CD\u09AF');

  if (typeof s.normalize === 'function') s = s.normalize('NFC');

  s = s
    .replace(/\u09AC\u09BC/g, '\u09B0')
    .replace(/\u09AF\u09BC/g, '\u09DF')
    .replace(/\u09A1\u09BC/g, '\u09DC')
    .replace(/\u09A2\u09BC/g, '\u09DD')
    .replace(/\u0985\u09BE/g, '\u0986')
    .replace(/\u09CD{2,}/g, '\u09CD')
    .replace(/([\u09BE-\u09CC])\1+/g, '$1')
    .replace(/([\u0981-\u0983])\1+/g, '$1');

  s = s
    .replace(/([\u0985-\u09B9\u09DC-\u09DF\u09BE-\u09CC\u09D7])\s+([\u0981-\u0983])/g, '$1$2')
    .replace(/([\u0995-\u09B9\u09DC-\u09DF])\s+([\u09BC\u09BE-\u09CD\u09D7])/g, '$1$2')
    .replace(/(\u09CD)\s+([\u0995-\u09B9\u09DC-\u09DF])/g, '$1$2');

  for (let pass = 0; pass < 2; pass++) {
    s = s.replace(RE_VISUAL_KAR, (_, pfx, kar, cons, post) => {
      let vowel = kar + (post || '');
      if (kar === '\u09C7' && post === '\u09BE') vowel = '\u09CB';
      else if (kar === '\u09C7' && post === '\u09D7') vowel = '\u09CC';
      return pfx + cons + vowel;
    });
  }

  return s
    .replace(/\u09C7\u09BE/g, '\u09CB')
    .replace(/\u09C7\u09D7/g, '\u09CC')
    .replace(/\u09BE\u09C7/g, '\u09CB')
    .replace(/\(\s*([কখগঘA-Da-d])\s*\)/g, '($1)')
    .replace(/([কখগঘ])\s+([).।\u0964:])/g, '$1$2');
}

function countBijoySignals(str: string): number {
  const s = normalizeWin1252ControlBytes(String(str || ''));
  return (
    s.match(
      /[‡†¨¶¡¢¤¥§ª¬¯°±²³´µ·¸¹º»¼½¾¿ÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖ×ØÙÚÛÜÝÞßðñòóôö÷øùúûüþÿïæƒ„…‰Š‹›œžŸ]|[A-Za-z~vwxyz]©|evsjv|cÖkœ|AvBb|KvR|msweavb|†Kvb|mvaviY|weÁvb|ZvwiL|XvKv|PÆMÖvg/g
    ) || []
  ).length;
}

export function normalizeBengaliPdfText(txt: string, opts?: { fontFamily?: string; forceBijoy?: boolean }): string {
  const raw = normalizeWin1252ControlBytes(fixUtf8Mojibake(String(txt || '')));
  if (!raw) return '';
  const forceByFont = Boolean(opts?.fontFamily && LEGACY_BENGALI_FONT_RE.test(opts.fontFamily)) || Boolean(opts?.forceBijoy);
  const totalBnLetters = (raw.match(/[\u0985-\u09B9\u09DC-\u09DF]/g) || []).length;
  const pageSignals = countBijoySignals(raw);
  const pageIsBijoy = forceByFont || (pageSignals >= 3 && totalBnLetters < raw.length * 0.35);

  const lines = raw.split(/\r?\n/).map((line) => {
    const bnLetters = (line.match(/[\u0985-\u09B9\u09DC-\u09DF]/g) || []).length;
    const sigs = countBijoySignals(line);
    const hasBijoyChars = /[vwxyz~©¨‡†¶ÿ]/.test(line) && /[A-Z]/.test(line);
    if (
      (sigs >= 1 && bnLetters < line.length * 0.65) ||
      (pageIsBijoy && hasBijoyChars && bnLetters < line.length * 0.45) ||
      (forceByFont && bnLetters === 0)
    ) {
      return convertBijoyLineToUnicode(line);
    }
    return line;
  });
  return normalizeUnicodeBengali(lines.join('\n'));
}

function isPageTextUnreadable(pageText: string, stylesObj?: Record<string, { fontFamily?: string }>): boolean {
  const raw = String(pageText || '');
  const cleaned = raw.replace(/\s+/g, '');
  if (cleaned.length < 20) return true;
  const brokenCount = (cleaned.match(/[\uFFFD\uE000-\uF8FF□■▯▪]/g) || []).length;
  if (brokenCount >= 2 || brokenCount > cleaned.length * 0.05) return true;
  const orphanMarks = (raw.match(/(?:^|[\s(\["'.,।?!])([\u09BE-\u09CD\u09D7])/g) || []).length;
  if (orphanMarks >= 4) return true;
  const fragmentedRuns = (raw.match(/(?:^|\s)[\u0985-\u09B9](?:\s+[\u0985-\u09B9\u09BE-\u09CD]){4,}/g) || []).length;
  if (fragmentedRuns >= 2) return true;
  const innerGarbage = (
    raw.match(/[\u0980-\u09FF]\?+[\u0980-\u09FF]|\?{2,}|[\u0980-\u09FF][^\s\u0980-\u09FF.,?!:;()\[\]\-"'।0-9A-Za-z]{1,}[\u0980-\u09FF]/g) || []
  ).length;
  if (innerGarbage >= 3) return true;

  const fontNames = stylesObj
    ? Object.values(stylesObj)
        .map((st) => st?.fontFamily || '')
        .join(' ')
    : '';
  const declaresBengaliFont = /sutonny|bijoy|nikosh|kalpurush|solaiman|siyam|vrinda|bengali|bangla|lohit|mukti|adorsho|boishakhi|tonny|kongsho|chitra|mohua/i.test(
    fontNames
  );
  const hasUnicodeBangla = /[\u0980-\u09FF]{3,}/.test(cleaned);
  if (declaresBengaliFont && !hasUnicodeBangla && cleaned.length > 30) {
    const validAsciiWords = (raw.match(/\b[A-Za-z]{4,}\b/g) || []).length;
    if (validAsciiWords < 5) return true;
  }
  const readableChars = (cleaned.match(/[A-Za-z0-9\u0980-\u09FF\u0600-\u06FF\u0900-\u097F.,?!:;()\[\]\-"'।]/g) || []).length;
  return readableChars < cleaned.length * 0.72;
}

interface TextPoint {
  str: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

function reconstructPageLines(
  items: Array<{ str?: string; transform?: number[]; width?: number; height?: number; fontName?: string }>,
  pageWidth: number,
  stylesObj: Record<string, { fontFamily?: string }>,
  pdfColMode: PdfColMode
): string {
  if (!items || !items.length) return '';
  const pts: TextPoint[] = items
    .map((it) => {
      let s = normalizeWin1252ControlBytes(it.str || '');
      const fontFam = (it.fontName && stylesObj[it.fontName]?.fontFamily) || '';
      const hasNoUnicodeBn = !/[\u0980-\u09FF]/.test(s);
      if (hasNoUnicodeBn && (LEGACY_BENGALI_FONT_RE.test(fontFam) || countBijoySignals(s) >= 1)) {
        s = convertBijoyLineToUnicode(s);
      } else {
        s = fixUtf8Mojibake(s);
      }
      const h = it.height || (it.transform ? Math.abs(it.transform[3] || it.transform[0]) : 11) || 11;
      return {
        str: s,
        x: it.transform ? it.transform[4] : 0,
        y: it.transform ? it.transform[5] : 0,
        w: it.width || 0,
        h,
      };
    })
    .filter((it) => it.str.trim().length > 0);
  if (!pts.length) return '';

  const midX = (pageWidth || 600) * 0.5;
  let leftCnt = 0,
    rightCnt = 0,
    crossCnt = 0,
    rightQStarts = 0;
  const qStartItemRe = /^[(\[]?[0-9০-৯]{1,4}[.)\]:\-\u0964]/;
  pts.forEach((p) => {
    const xEnd = p.x + p.w;
    if (xEnd < midX - 8) leftCnt++;
    else if (p.x > midX + 8) {
      rightCnt++;
      if (qStartItemRe.test(p.str.trim())) rightQStarts++;
    } else if (p.x < midX - 25 && xEnd > midX + 25) crossCnt++;
  });
  const isTwoCol =
    pdfColMode === '2col' || (pdfColMode === 'auto' && leftCnt >= 8 && rightCnt >= 8 && rightQStarts >= 2 && crossCnt <= 3);

  function sortBucketToLines(bucket: TextPoint[]): string {
    if (!bucket.length) return '';
    const avgH = bucket.reduce((a, b) => a + (b.h || 11), 0) / bucket.length;
    const yTol = Math.max(4, Math.min(8, avgH * 0.45));
    const spaceGap = Math.max(3.2, avgH * 0.24);
    bucket.sort((a, b) => (Math.abs(b.y - a.y) > yTol ? b.y - a.y : a.x - b.x));
    const rows: { y: number; items: TextPoint[] }[] = [];
    bucket.forEach((it) => {
      const lastRow = rows[rows.length - 1];
      if (lastRow && Math.abs(lastRow.y - it.y) <= yTol) lastRow.items.push(it);
      else rows.push({ y: it.y, items: [it] });
    });
    return rows
      .map((r) => {
        r.items.sort((a, b) => a.x - b.x);
        let out = '';
        let prevEnd: number | null = null;
        let prevStr = '';
        r.items.forEach((it) => {
          const curStr = it.str;
          if (prevEnd !== null) {
            const gap = it.x - prevEnd;
            const startsCombining = /^[\u0981-\u0983\u09BC\u09BE-\u09CD\u09D7.,;?!\)\]\u0964]/.test(curStr);
            const endsJoiner = /[\u09CD\(\[]$/.test(prevStr);
            if (!startsCombining && !endsJoiner) {
              out += gap > avgH * 1.4 ? '   ' : gap > spaceGap ? ' ' : '';
            }
          }
          out += curStr;
          prevEnd = it.x + it.w;
          prevStr = curStr;
        });
        return out.trim();
      })
      .filter(Boolean)
      .join('\n');
  }

  if (isTwoCol) {
    const topSpan = pts.filter((p) => p.x < midX - 25 && p.x + p.w > midX + 25);
    const leftCol = pts.filter((p) => p.x + p.w <= midX + 8 && !topSpan.includes(p));
    const rightCol = pts.filter((p) => p.x > midX - 8 && !topSpan.includes(p));
    return [sortBucketToLines(topSpan), sortBucketToLines(leftCol), sortBucketToLines(rightCol)].filter(Boolean).join('\n');
  }
  return sortBucketToLines(pts);
}

function preprocessCanvasForOcr(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    let v = (lum - 135) * 1.32 + 135;
    if (v < 0) v = 0;
    else if (v > 255) v = 255;
    if (v > 232) v = 255;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
}

function detectCanvasSplitX(canvas: HTMLCanvasElement, pdfColMode: PdfColMode): number {
  if (pdfColMode === '1col') return 0;
  const w = canvas.width;
  const h = canvas.height;
  if (w < 600 || h < 400) return 0;
  if (pdfColMode === '2col') return Math.round(w * 0.5);
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) return 0;
    const xStart = Math.round(w * 0.4);
    const xEnd = Math.round(w * 0.6);
    const yStart = Math.round(h * 0.12);
    const yEnd = Math.round(h * 0.9);
    const strip = ctx.getImageData(xStart, yStart, xEnd - xStart, yEnd - yStart).data;
    const sw = xEnd - xStart;
    const sh = yEnd - yStart;
    const colInk = new Float32Array(sw);
    for (let x = 0; x < sw; x++) {
      let dark = 0;
      for (let y = 0; y < sh; y += 2) {
        const idx = (y * sw + x) * 4;
        if (strip[idx] < 200) dark++;
      }
      colInk[x] = dark / (sh / 2);
    }
    let bestRunStart = -1,
      bestRunLen = 0,
      curStart = -1,
      curLen = 0;
    for (let x = 0; x < sw; x++) {
      if (colInk[x] < 0.015) {
        if (curStart === -1) {
          curStart = x;
          curLen = 1;
        } else curLen++;
        if (curLen > bestRunLen) {
          bestRunLen = curLen;
          bestRunStart = curStart;
        }
      } else {
        curStart = -1;
        curLen = 0;
      }
    }
    const minGutter = Math.max(12, Math.round(w * 0.012));
    if (bestRunLen >= minGutter && bestRunStart >= 0) {
      return xStart + bestRunStart + Math.round(bestRunLen / 2);
    }
  } catch {
    // ignore
  }
  return 0;
}

function cropCanvasRegion(srcCanvas: HTMLCanvasElement, x: number, y: number, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(srcCanvas, x, y, w, h, 0, 0, w, h);
  }
  return c;
}

export async function extractTextFromUploadedFile(
  file: File,
  opts: {
    pdfEngineMode: PdfEngineMode;
    pdfOcrLang: PdfOcrLang;
    pdfColMode: PdfColMode;
    onProgress?: (msg: string) => void;
  }
): Promise<string> {
  const { pdfEngineMode, pdfOcrLang, pdfColMode, onProgress } = opts;
  let ocrWorker: Awaited<ReturnType<typeof createWorker>> | null = null;

  try {
    if (/\.txt$/i.test(file.name) || file.type === 'text/plain') {
      return normalizeBengaliPdfText(await file.text());
    }

    if (/\.(png|jpe?g|webp|bmp)$/i.test(file.name) || file.type?.startsWith('image/')) {
      onProgress?.('ইমেজ থেকে বাংলা OCR হচ্ছে...');
      ocrWorker = await createWorker(pdfOcrLang);
      const imgUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = imgUrl;
      });
      const scale = Math.min(2.5, Math.max(1, 2000 / Math.max(400, img.naturalWidth || 800)));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round((img.naturalWidth || 800) * scale);
      canvas.height = Math.round((img.naturalHeight || 1000) * scale);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      }
      URL.revokeObjectURL(imgUrl);
      preprocessCanvasForOcr(canvas);
      const splitX = detectCanvasSplitX(canvas, pdfColMode);
      let txt = '';
      if (splitX > 0) {
        const lt = (await ocrWorker.recognize(cropCanvasRegion(canvas, 0, 0, splitX, canvas.height))).data.text || '';
        const rt =
          (await ocrWorker.recognize(cropCanvasRegion(canvas, splitX, 0, canvas.width - splitX, canvas.height))).data.text || '';
        txt = [lt, rt].filter(Boolean).join('\n');
      } else {
        txt = (await ocrWorker.recognize(canvas)).data.text || '';
      }
      await ocrWorker.terminate();
      return normalizeUnicodeBengali(txt);
    }

    const buf = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({
      data: new Uint8Array(buf),
    }).promise;

    const forceOcr = pdfEngineMode === 'ocr';
    const textOnly = pdfEngineMode === 'text';
    const finalPages: string[] = [];

    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      let pageText = '';
      let needOcr = forceOcr;

      if (!forceOcr) {
        const vp = page.getViewport({ scale: 1.0 });
        const content = await page.getTextContent();
        const styles = (content.styles || {}) as Record<string, { fontFamily?: string }>;
        const pageFontList = Object.values(styles)
          .map((st) => st?.fontFamily || '')
          .join(' ');
        const rawPageText = reconstructPageLines(
          content.items as Array<{ str?: string; transform?: number[]; width?: number; height?: number; fontName?: string }>,
          vp.width,
          styles,
          pdfColMode
        );
        pageText = normalizeBengaliPdfText(rawPageText, { fontFamily: pageFontList });
        if (!textOnly && isPageTextUnreadable(pageText, styles)) {
          needOcr = true;
        }
      }

      if (needOcr && p <= 35) {
        if (!ocrWorker) {
          onProgress?.('বাংলা High-Accuracy OCR ইঞ্জিন লোড হচ্ছে...');
          try {
            ocrWorker = await createWorker(pdfOcrLang);
          } catch {
            ocrWorker = null;
          }
        }
        onProgress?.(`Deep OCR (${pdfOcrLang}): পৃষ্ঠা ${p}/${pdf.numPages}`);
        const vp1 = page.getViewport({ scale: 1.0 });
        const targetScale = Math.min(3.0, Math.max(2.4, 2100 / Math.max(400, vp1.width)));
        const viewport = page.getViewport({ scale: targetScale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport, canvas } as never).promise;
        }
        preprocessCanvasForOcr(canvas);
        const splitX = detectCanvasSplitX(canvas, pdfColMode);
        let ocrText = '';
        if (splitX > 0) {
          const leftC = cropCanvasRegion(canvas, 0, 0, splitX, canvas.height);
          const rightC = cropCanvasRegion(canvas, splitX, 0, canvas.width - splitX, canvas.height);
          const lt = ocrWorker ? (await ocrWorker.recognize(leftC)).data.text : (await recognize(leftC, pdfOcrLang)).data.text;
          const rt = ocrWorker ? (await ocrWorker.recognize(rightC)).data.text : (await recognize(rightC, pdfOcrLang)).data.text;
          ocrText = [lt, rt].filter(Boolean).join('\n');
        } else {
          ocrText = ocrWorker ? (await ocrWorker.recognize(canvas)).data.text : (await recognize(canvas, pdfOcrLang)).data.text;
        }
        const cleanedOcr = normalizeUnicodeBengali(ocrText);
        if (cleanedOcr.replace(/\s+/g, '').length >= 10) {
          pageText = normalizeBengaliPdfText(cleanedOcr);
        }
      }

      if (pageText) finalPages.push(pageText);
    }

    if (ocrWorker) await ocrWorker.terminate();
    return normalizeBengaliPdfText(finalPages.join('\n'));
  } catch (err) {
    if (ocrWorker) {
      try {
        await ocrWorker.terminate();
      } catch {
        // ignore
      }
    }
    throw err;
  }
}

export function parseMcqsLocally(rawText: string, examName: string): DraftQuestion[] {
  const cleanRaw = normalizeBengaliPdfText(String(rawText || ''));
  const cleanExamTitle = normalizeBengaliPdfText(String(examName || ''));
  const normalizedLines = cleanRaw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const answerKeyMap: Record<string, OptionKey> = {};
  let inAnswerKeySection = false;
  const bodyLines: string[] = [];

  normalizedLines.forEach((line) => {
    const headerM = line.match(/^(?:উত্তরমালা|সঠিক\s*উত্তরমালা|Answer\s*Key|Answers?)\s*[:ঃ\-]?\s*(.*)$/i);
    if (headerM) {
      inAnswerKeySection = true;
      const tail = (headerM[1] || '').trim();
      if (tail) {
        const tailMatches = Array.from(
          tail.matchAll(/([0-9০-৯]{1,4})\s*[.):\-\u0964=]+\s*[([]?([কখগঘA-Da-d])[)\]]?(?=\s|$|,|;)/g)
        );
        tailMatches.forEach((m) => {
          const num = toEnglishDigits(m[1]);
          const ans = mapOptionLetter(m[2]);
          if (num && ans) answerKeyMap[num] = ans;
        });
      }
      return;
    }
    const startsWithOption = /^[(\[]?(?:[কখগঘ][)\]\u0964.:ঃ\-]\s*|[A-Da-d][)\]]\s*|[A-Da-d][.:\-]\s+)/.test(line);
    const keyMatches = startsWithOption
      ? []
      : Array.from(line.matchAll(/(?:^|\s)([0-9০-৯]{1,4})\s*[.):\-\u0964=]+\s*[([]?([কখগঘA-Da-d])[)\]]?(?=\s|$|,|;)/g));
    if (inAnswerKeySection || (keyMatches.length >= 3 && line.length < 180)) {
      keyMatches.forEach((m) => {
        const num = toEnglishDigits(m[1]);
        const ans = mapOptionLetter(m[2]);
        if (num && ans) answerKeyMap[num] = ans;
      });
      if (inAnswerKeySection || keyMatches.length >= 3) return;
    }
    bodyLines.push(line);
  });

  const blocks: { num: string; hasNumber: boolean; lines: string[] }[] = [];
  let current: { num: string; hasNumber: boolean; lines: string[] } | null = null;
  const qStartRe = /^(?:প্রশ্ন\s*[-:#]?\s*|Q\.?\s*)?[(\[]?([0-9০-৯]{1,4})[.)\]:\-\u0964]+(?:\s+(.+)|\s*([^\d০-৯\s)].*)|\s*)$/i;
  const optLineOnlyRe = /^[(\[]?(?:[কখগঘ]\s*(?:[)\]]\s*|[.\u0964:ঃ\-]\s*)|[A-Da-d]\s*[)\]]\s*|[A-Da-d][.:\-]\s+)/;
  const optDetectRe = /(?:^|\s)[(\[]?(?:[কখগঘ]\s*[)\]]|[A-Da-d]\s*[)\]])\s*|(?:^|\s)[(\[]?(?:[কখগঘ][.\u0964:ঃ\-]\s*|[A-Da-d][.:\-]\s+)/g;

  bodyLines.forEach((line) => {
    if (/^(?:সময়|সময়|পূর্ণমান|মানব[ন্টণ্ট]ন|নেগেটিভ\s*মার্ক|Time|Duration|Total\s*Marks|Negative\s*Mark)\s*[:ঃ\-=]/i.test(line)) {
      return;
    }
    const qm = line.match(qStartRe);
    const looksLikeOptionOnly = optLineOnlyRe.test(line);
    const currentJoined = current ? current.lines.join(' ') : '';
    const currentOptCount = current ? Array.from(currentJoined.matchAll(optDetectRe)).length : 0;
    const isMetaAnswerOrExp = /^(?:উত্তর|সঠিক\s*উত্তর|উঃ|Ans|Answer|Correct|ব্যাখ্যা|সমাধান|Explanation|Note)\s*[:ঃ\-]/i.test(line);

    if (qm && !looksLikeOptionOnly) {
      if (current) blocks.push(current);
      const firstLine = (qm[2] || qm[3] || '').trim();
      current = { num: toEnglishDigits(qm[1]), hasNumber: true, lines: firstLine ? [firstLine] : [] };
    } else if (current && currentOptCount >= 3 && !looksLikeOptionOnly && !isMetaAnswerOrExp && (/[?।]$/.test(line) || currentOptCount >= 4)) {
      blocks.push(current);
      current = { num: String(blocks.length + 1), hasNumber: false, lines: [line] };
    } else if (current) {
      current.lines.push(line);
    } else {
      current = { num: String(blocks.length + 1), hasNumber: false, lines: [line] };
    }
  });
  if (current) blocks.push(current);

  const parsed: DraftQuestion[] = [];
  const optSplitRe = /(?:^|\s)[(\[]?(?:([কখগঘ])\s*[)\]]\s*|([A-Da-d])\s*[)\]]\s*|([কখগঘ])[.\u0964:ঃ\-]\s*|([A-Da-d])[.:\-]\s+)/g;

  blocks.forEach((blk, idx) => {
    let explanationFromPdf = '';
    let explicitAns = '';
    const cleanLines: string[] = [];

    blk.lines.forEach((l) => {
      const expM = l.match(/^(?:ব্যাখ্যা|সমাধান|Explanation|Note)\s*[:ঃ\-]\s*(.+)$/i);
      if (expM) {
        explanationFromPdf = (explanationFromPdf ? `${explanationFromPdf} ` : '') + expM[1].trim();
        return;
      }
      const ansM = l.match(/^(?:উত্তর|সঠিক\s*উত্তর|উঃ|Ans|Answer|Correct)\s*[:ঃ\-]\s*[(\[]?([কখগঘA-Da-d])[.)\]]?(?:\s+(.+))?$/i);
      if (ansM) {
        explicitAns = mapOptionLetter(ansM[1]) || explicitAns;
        return;
      }
      const ansFreeM = l.match(/^(?:উত্তর|সঠিক\s*উত্তর|উঃ|Ans|Answer)\s*[:ঃ\-]\s*(.+)$/i);
      if (ansFreeM && !explicitAns) {
        explicitAns = ansFreeM[1].trim();
        return;
      }
      cleanLines.push(l);
    });

    const blockText = cleanLines.join(' ').replace(/\s+/g, ' ').trim();
    const matches = Array.from(blockText.matchAll(optSplitRe));
    if (matches.length >= 2) {
      const qQuestion = blockText.slice(0, matches[0].index).trim();
      if (!qQuestion || qQuestion.length < 3) return;

      const options = { A: '', B: '', C: '', D: '' };
      for (let i = 0; i < matches.length; i++) {
        const rawLetter = matches[i][1] || matches[i][2] || matches[i][3] || matches[i][4];
        const letter = mapOptionLetter(rawLetter);
        const startIdx = (matches[i].index || 0) + matches[i][0].length;
        const endIdx = i + 1 < matches.length ? matches[i + 1].index || blockText.length : blockText.length;
        let optVal = blockText.slice(startIdx, endIdx).trim();

        const inlineAnsTail = optVal.match(/\s+(?:উত্তর|সঠিক\s*উত্তর|উঃ|Ans|Answer)\s*[:ঃ\-]\s*[(\[]?([কখগঘA-Da-d])[.)\]]?.*$/i);
        if (inlineAnsTail) {
          explicitAns = mapOptionLetter(inlineAnsTail[1]) || explicitAns;
          optVal = optVal.slice(0, inlineAnsTail.index).trim();
        }
        if (/[✓✔*]|\(সঠিক\)|\[correct\]/i.test(optVal)) {
          explicitAns = letter || explicitAns;
          optVal = optVal.replace(/[✓✔*]|\(সঠিক\)|\[correct\]/gi, '').trim();
        }
        if (letter && !options[letter]) options[letter] = optVal;
      }

      if (!options.A && !options.B) return;
      (['A', 'B', 'C', 'D'] as OptionKey[]).forEach((k) => {
        if (!options[k]) options[k] = '-';
      });
      options.D = options.D.replace(/\s*(?:পৃষ্ঠা|Page)\s*[-:#]?\s*[0-9০-৯]+.*$/i, '').trim() || '-';

      let resolvedTextAns: OptionKey | '' = '';
      if (explicitAns && !['A', 'B', 'C', 'D'].includes(explicitAns)) {
        const normAns = explicitAns.toLowerCase().replace(/\s+/g, ' ').trim();
        (['A', 'B', 'C', 'D'] as OptionKey[]).forEach((k) => {
          const ov = options[k].toLowerCase().replace(/\s+/g, ' ').trim();
          if (!resolvedTextAns && ov && (ov === normAns || (normAns.length >= 3 && (ov.includes(normAns) || normAns.includes(ov))))) {
            resolvedTextAns = k;
          }
        });
      }

      const fromTable = answerKeyMap[blk.num] || '';
      const finalAns: OptionKey =
        (['A', 'B', 'C', 'D'].includes(explicitAns) ? (explicitAns as OptionKey) : resolvedTextAns) || fromTable || 'A';
      const needsVerify = !(['A', 'B', 'C', 'D'].includes(explicitAns) || resolvedTextAns || fromTable);
      const qClean = normalizeBengaliPdfText(qQuestion).trim();
      const optsClean = {
        A: normalizeBengaliPdfText(options.A).trim() || '-',
        B: normalizeBengaliPdfText(options.B).trim() || '-',
        C: normalizeBengaliPdfText(options.C).trim() || '-',
        D: normalizeBengaliPdfText(options.D).trim() || '-',
      };
      const expClean = normalizeBengaliPdfText(explanationFromPdf).trim();
      const autoExp = normalizeBengaliPdfText(expClean || buildAutoExplanation({ question: qClean, options: optsClean, correctAnswer: finalAns }, cleanExamTitle));

      parsed.push({
        id: `q-pdf-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
        segmentId: '',
        question: qClean,
        options: optsClean,
        correctAnswer: finalAns,
        explanation: expClean,
        autoExplanation: autoExp,
        showExp: Boolean(expClean),
        sourceName: cleanExamTitle,
        googleSearchUrl: makeGoogleVerifyUrl(qClean, optsClean),
        sourceUrl: makeGoogleVerifyUrl(qClean, optsClean),
        needsVerify,
        publicationStatus: 'published',
      });
      return;
    }

    const spacedOpts = cleanLines.length === 2 ? cleanLines[1].split(/\s{3,}/).map((s) => s.trim()).filter(Boolean) : [];
    if (
      (cleanLines.length >= 5 && (blk.hasNumber || /[?।:]$/.test(cleanLines[0]))) ||
      (spacedOpts.length >= 3 && spacedOpts.length <= 4 && cleanLines[0].length >= 5)
    ) {
      const qClean = normalizeBengaliPdfText(cleanLines[0]).trim();
      const optArr = cleanLines.length >= 5 ? cleanLines.slice(1, 5) : spacedOpts;
      const optsClean = {
        A: normalizeBengaliPdfText(optArr[0] || '-').trim() || '-',
        B: normalizeBengaliPdfText(optArr[1] || '-').trim() || '-',
        C: normalizeBengaliPdfText(optArr[2] || '-').trim() || '-',
        D: normalizeBengaliPdfText(optArr[3] || '-').trim() || '-',
      };
      const finalAns: OptionKey =
        (['A', 'B', 'C', 'D'].includes(explicitAns) ? (explicitAns as OptionKey) : '') || answerKeyMap[blk.num] || 'A';
      const expClean = normalizeBengaliPdfText(explanationFromPdf).trim();
      const autoExp = normalizeBengaliPdfText(expClean || buildAutoExplanation({ question: qClean, options: optsClean, correctAnswer: finalAns }, cleanExamTitle));

      parsed.push({
        id: `q-pdf-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
        segmentId: '',
        question: qClean,
        options: optsClean,
        correctAnswer: finalAns,
        explanation: expClean,
        autoExplanation: autoExp,
        showExp: Boolean(expClean),
        sourceName: cleanExamTitle,
        googleSearchUrl: makeGoogleVerifyUrl(qClean, optsClean),
        sourceUrl: makeGoogleVerifyUrl(qClean, optsClean),
        needsVerify: !(['A', 'B', 'C', 'D'].includes(explicitAns) || answerKeyMap[blk.num]),
        publicationStatus: 'published',
      });
    }
  });

  return parsed;
}

export function splitBulkPapers(rawText: string, fallbackName: string, segments: ExamSegment[]): BulkPaper[] {
  const cleanBulk = normalizeBengaliPdfText(String(rawText || ''));
  const lines = cleanBulk
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return [];

  const chunks: string[][] = [];
  let currentLines: string[] = [];
  let lastQNum = 0;
  let sawAnswerKey = false;

  const qNumRe = /^(?:প্রশ্ন\s*[-:#]?\s*|Q\.?\s*)?[(\[]?([0-9০-৯]{1,4})[.)\]:\-\u0964]+(?:\s+.+|\s*[^\d০-৯\s)].*|\s*)$/i;
  const optLineRe = /^[(\[]?(?:[কখগঘ]\s*(?:[)\]]\s*|[.\u0964:ঃ\-]\s*)|[A-Da-d]\s*[)\]]\s*|[A-Da-d][.:\-]\s+)/;
  const ansOrExpRe = /^(?:উত্তর|সঠিক\s*উত্তর|উঃ|Ans|Answer|Correct|ব্যাখ্যা|সমাধান|Explanation|Note)\s*[:ঃ\-]/i;
  const ansTableHeaderRe = /^(?:উত্তরমালা|সঠিক\s*উত্তরমালা|Answer\s*Key|Answers?)\s*[:ঃ\-]?/i;
  const dividerRe = /^[-=_*]{4,}$|^(?:প্রশ্নপত্র|মডেল\s*টেস্ট|Question\s*Paper|Model\s*Test|Paper|Set)\s*[-:#–]?\s*[0-9০-৯A-Za-z]+/i;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (ansTableHeaderRe.test(line)) {
      sawAnswerKey = true;
      currentLines.push(line);
      continue;
    }
    const isOpt = optLineRe.test(line);
    const qm = !isOpt ? line.match(qNumRe) : null;

    if (dividerRe.test(line) && lastQNum >= 2 && currentLines.length >= 4) {
      chunks.push(currentLines);
      currentLines = /^[-=_*]{4,}$/.test(line) ? [] : [line];
      lastQNum = 0;
      sawAnswerKey = false;
      continue;
    }

    if (qm) {
      const qNum = parseInt(toEnglishDigits(qm[1]), 10);
      if (qNum === 1 && (lastQNum >= 2 || sawAnswerKey) && currentLines.length >= 3) {
        const headerCarry: string[] = [];
        while (currentLines.length > 0 && headerCarry.length < 6) {
          const tail = currentLines[currentLines.length - 1];
          const tailIsKeyRow = /^[(\[]?[0-9০-৯]{1,4}\s*[.):\-\u0964]+\s*[(\[]?[কখগঘA-Da-d][)\]]?/.test(tail);
          if (optLineRe.test(tail) || qNumRe.test(tail) || ansOrExpRe.test(tail) || ansTableHeaderRe.test(tail) || tailIsKeyRow) {
            break;
          }
          const popped = currentLines.pop();
          if (popped) headerCarry.unshift(popped);
        }
        if (currentLines.length > 0) chunks.push(currentLines);
        currentLines = headerCarry.concat([line]);
        lastQNum = 1;
        sawAnswerKey = false;
        continue;
      }
      lastQNum = qNum;
    }

    currentLines.push(line);
  }
  if (currentLines.length > 0) chunks.push(currentLines);

  const papers: BulkPaper[] = [];
  chunks.forEach((chunkLines, idx) => {
    const chunkText = chunkLines.join('\n');
    const suffix = chunks.length > 1 ? ` - ${idx + 1}` : '';
    const metaPre = detectExamMetadata(chunkText, `${fallbackName || 'প্রশ্নপত্র'}${suffix}`, 0, segments);
    const qs = parseMcqsLocally(chunkText, metaPre.examName);
    if (qs.length > 0) {
      const meta = detectExamMetadata(chunkText, metaPre.examName, qs.length, segments);
      papers.push({
        id: `bp-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
        ...meta,
        questions: qs,
        includeExp: false,
        published: false,
        expanded: false,
      });
    }
  });
  return papers;
}

export async function requestAiExplanationsBatch(
  items: Array<{ id: string; question: string; options: { A: string; B: string; C: string; D: string }; correctAnswer: string; examName?: string }>,
  onProgress?: (done: number, total: number) => void
): Promise<Array<{ id: string; explanation: string }>> {
  if (!items.length) return [];
  const chunkSize = 12;
  const collected: Array<{ id: string; explanation: string }> = [];
  for (let start = 0; start < items.length; start += chunkSize) {
    const slice = items.slice(start, start + chunkSize);
    const resp = await fetch('/api/ai/explain-batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questions: slice }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data.error || `AI Server Error HTTP ${resp.status}`);
    }
    if (Array.isArray(data.explanations)) {
      data.explanations.forEach((entry: { id?: string; explanation?: string }) => {
        if (entry?.id && entry?.explanation) {
          collected.push({
            id: String(entry.id),
            explanation: normalizeBengaliPdfText(String(entry.explanation)).trim(),
          });
        }
      });
    }
    onProgress?.(Math.min(start + slice.length, items.length), items.length);
  }
  return collected;
}
