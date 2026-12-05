import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { createWorker } from 'tesseract.js';
import type {
  AiBatchDiagnostic,
  BulkPaper,
  DraftQuestion,
  ExamSegment,
  OptionKey,
  PaperMeta,
  PdfColMode,
  PdfEngineMode,
  PdfOcrLang,
  PdfPageDiagnostic,
  ProcessedChunkDiagnostic,
  TextPreprocessingStats,
} from '../types';
import { preprocessPdfTextForAi, stripLeadingQuestionNumber } from './textPreprocessor';
import { sanitizeTitleOrSource, stripExternalPlatformText } from './platformSanitizer';

export { preprocessPdfTextForAi, stripLeadingQuestionNumber };

if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions && typeof pdfWorkerUrl === 'string') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

async function openPdfDocument(buf: ArrayBuffer) {
  const baseCfg = {
    data: new Uint8Array(buf.slice(0)),
    cMapUrl: '/pdfjs/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: '/pdfjs/standard_fonts/',
    wasmUrl: '/pdfjs/wasm/',
    useSystemFonts: true,
  };
  try {
    return await pdfjsLib.getDocument(baseCfg).promise;
  } catch (err) {
    // Fallback: load worker handler into globalThis.pdfjsWorker so PDF.js uses main-thread LoopbackPort
    try {
      const workerMod = await import('pdfjs-dist/build/pdf.worker.min.mjs');
      (globalThis as Record<string, unknown>).pdfjsWorker = workerMod;
      return await pdfjsLib.getDocument({
        ...baseCfg,
        data: new Uint8Array(buf.slice(0)),
      }).promise;
    } catch {
      throw err;
    }
  }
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
  if (/প্রাথমিক(?:\s*সহকারী)?\s*শিক্ষক|প্রাইমারি|primary\s*(?:assistant\s*)?teacher|\bdpe\b/i.test(t)) return 'seg-primary';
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
    .map((l) => stripExternalPlatformText(l.trim()))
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
  const cleanFallback = sanitizeTitleOrSource(fallbackName, '');
  if (cleanFallback) return cleanFallback;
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
    .replace(/[\u200B\u200E\u200F\uFEFF\u00AD]/g, '')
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
    .replace(/(\u09CD)\s+([\u0995-\u09B9\u09DC-\u09DF])/g, '$1$2')
    .replace(/(^|[\s(\["'])([\u09BF\u09C7\u09C8])\s+([\u0995-\u09B9\u09DC-\u09DF])/g, '$1$2$3');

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

const ENGLISH_STOPWORD_RE =
  /\b(?:the|is|are|was|were|be|been|being|have|has|had|do|does|did|will|would|shall|should|can|could|may|might|must|which|what|who|whom|whose|when|where|why|how|that|this|these|those|from|with|into|for|and|but|or|not|of|in|on|at|to|by|an|as|if|then|else|find|value|solve|choose|correct|following|sentence|meaning|synonym|antonym|idiom|phrase|preposition|verb|noun|adjective|adverb|plural|singular|opposite|true|false|none|both|all|equal|area|angle|speed|train|time|work|number|ratio|percent|percentage|interest|profit|loss|ans|answer|explanation|solution|sol|details|hint|note|question|means|because|therefore|hence|since|thus)\b/i;

const MATH_UNICODE_RE =
  /[√∑∏∫∂∇≈≠≤≥≡∝∞∠△⊥∥∈∉∪∩⊂⊃⊆⊇⊄∀∃∄∅∧∨¬⊕⊗⋅∗∘→←↑↓↔↦⇒⇔πθφαβγδΔεζηικλμνξρστψωΓΘΛΞΠΣΦΨΩ°±×÷²³¹⁰⁴⁵⁶⁷⁸⁹⁺⁻⁼₀₁₂₃₄₅₆₇₈₉₊₋₌¼½¾⅓⅔⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞‰′″℃℉Åℓℕℤℚℝℂ₹৳€£¥¢]/;

const STRONG_BIJOY_MARKERS_RE =
  /[‡†¶¯]|evsjv|cÖkœ|AvBb|msweavb|†Kvb|‡Kvb|mvaviY|weÁvb|ZvwiL|XvKv|PÆMÖvg|[A-Za-z~vwxyz]©/;

function isPlainEnglishOrMathLine(line: string, pageIsBijoy = false): boolean {
  const s = String(line || '').trim();
  if (!s) return false;
  if (STRONG_BIJOY_MARKERS_RE.test(s)) return false;
  const engMatches = s.match(new RegExp(ENGLISH_STOPWORD_RE.source, 'gi')) || [];
  if (pageIsBijoy && engMatches.length === 0 && (/(?:^|\s)[KLMN]\)/.test(s) || /[a-z][A-Z]/.test(s))) {
    return false;
  }
  if (MATH_UNICODE_RE.test(s)) return true;
  if (/[=<>^]/.test(s) && /\d/.test(s)) return true;
  if (engMatches.length >= 1) return true;
  const asciiWords = s.match(/\b[A-Za-z]{3,}\b/g) || [];
  if (asciiWords.length >= 2) return true;
  return false;
}

function countBijoySignals(str: string): number {
  const s = normalizeWin1252ControlBytes(String(str || ''));
  return (
    s.match(
      /[‡†¶¡¢¤¥ª¬¯ÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞßðñòóôöøùúûüþÿïæƒ„‰Š‹›œžŸ]|[A-Za-z~vwxyz]©|evsjv|cÖkœ|AvBb|KvR|msweavb|†Kvb|mvaviY|weÁvb|ZvwiL|XvKv|PÆMÖvg/g
    ) || []
  ).length;
}

export function normalizeBengaliPdfText(
  txt: string,
  opts?: { fontFamily?: string; forceBijoy?: boolean; isPasted?: boolean }
): string {
  const raw = normalizeWin1252ControlBytes(fixUtf8Mojibake(String(txt || '')));
  if (!raw) return '';
  const forceByFont = Boolean(opts?.fontFamily && LEGACY_BENGALI_FONT_RE.test(opts.fontFamily)) || Boolean(opts?.forceBijoy);
  const totalBnLetters = (raw.match(/[\u0985-\u09B9\u09DC-\u09DF]/g) || []).length;
  const strongSignals = (raw.match(new RegExp(STRONG_BIJOY_MARKERS_RE.source, 'g')) || []).length;
  const pageSignals = countBijoySignals(raw);
  const pageIsBijoy =
    forceByFont ||
    (opts?.isPasted
      ? totalBnLetters === 0 && strongSignals >= 3
      : pageSignals >= 3 && totalBnLetters < raw.length * 0.35);

  const lines = raw.split(/\r?\n/).map((line) => {
    if (!forceByFont && isPlainEnglishOrMathLine(line, pageIsBijoy)) {
      return line;
    }
    const bnLetters = (line.match(/[\u0985-\u09B9\u09DC-\u09DF]/g) || []).length;
    const lineStrongSignals = (line.match(new RegExp(STRONG_BIJOY_MARKERS_RE.source, 'g')) || []).length;
    if (opts?.isPasted && !forceByFont) {
      if (bnLetters > 0) return line;
      const looksLikeBijoyContinuation =
        pageIsBijoy &&
        !ENGLISH_STOPWORD_RE.test(line) &&
        (/(?:^|\s)[KLMN]\)/.test(line) || /[a-z][A-Z]/.test(line) || countBijoySignals(line) >= 1);
      if (lineStrongSignals === 0 && !looksLikeBijoyContinuation) return line;
      return convertBijoyLineToUnicode(line);
    }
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
  // Scanned PDF pages often contain only a short watermark/header/page-number text layer
  const hasMcqCue = /[(\[]?(?:[কখগঘA-Da-d])[.)\]]|[0-9০-৯]{1,3}[.)\u0964]/.test(raw);
  if (cleaned.length < 70 && !hasMcqCue) return true;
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

function detectPdfTextGutterX(pts: TextPoint[], pageWidth: number, medianH: number): number {
  const minBound = pageWidth * 0.36;
  const maxBound = pageWidth * 0.64;
  let bestX = pageWidth * 0.5;
  let bestScore = Infinity;

  for (let gx = minBound; gx <= maxBound; gx += 4) {
    let crossShort = 0;
    let leftCnt = 0;
    let rightCnt = 0;
    pts.forEach((p) => {
      const xEnd = p.x + Math.max(0, p.w);
      if (p.w > pageWidth * 0.48) return; // ignore full-width titles/headers when finding column gutter
      if (xEnd <= gx + 2) leftCnt++;
      else if (p.x >= gx - 2) rightCnt++;
      else crossShort++;
    });
    if (leftCnt < 5 || rightCnt < 5) continue;
    const balancePenalty = Math.abs(leftCnt - rightCnt) * 0.15 + Math.abs(gx - pageWidth * 0.5) * 0.05;
    const score = crossShort * 12 + balancePenalty;
    if (score < bestScore) {
      bestScore = score;
      bestX = gx;
    }
  }
  return Math.abs(bestX - pageWidth * 0.5) < medianH * 0.5 ? pageWidth * 0.5 : bestX;
}

export function reconstructPageLines(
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
      s = s
        .replace(/[\u200B\u200E\u200F\uFEFF\u00AD]/g, '')
        .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000\t]+/g, ' ');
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

  const heights = pts.map((p) => p.h || 11).sort((a, b) => a - b);
  const medianH = heights[Math.floor(heights.length / 2)] || 11;
  const effWidth = pageWidth || Math.max(...pts.map((p) => p.x + Math.max(0, p.w)), 600);
  const midX = detectPdfTextGutterX(pts, effWidth, medianH);

  let leftCnt = 0,
    rightCnt = 0,
    crossShortCnt = 0,
    rightQStarts = 0,
    rightOptBOrD = 0,
    leftOptAOrC = 0;
  const qStartItemRe = /^(?:প্রশ্ন\s*)?[(\[]?[0-9০-৯]{1,4}[.)\]:\-\u0964]/;
  const optStartLeftRe = /^[(\[]?(?:ক|গ|A|C|a|c)[.)\]]/;
  const optStartRightRe = /^[(\[]?(?:খ|ঘ|B|D|b|d)[.)\]]/;

  pts.forEach((p) => {
    const trimmed = p.str.trim();
    const xEnd = p.x + Math.max(0, p.w);
    const center = p.x + Math.max(0, p.w) * 0.5;
    if (p.w > effWidth * 0.45 && p.x < midX - 20 && xEnd > midX + 20) {
      return; // spanning header/stem
    }
    if (xEnd <= midX + 4 || center < midX - 6) {
      leftCnt++;
      if (optStartLeftRe.test(trimmed)) leftOptAOrC++;
    } else if (p.x >= midX - 4 || center >= midX + 6) {
      rightCnt++;
      if (qStartItemRe.test(trimmed)) rightQStarts++;
      if (optStartRightRe.test(trimmed)) rightOptBOrD++;
    } else {
      crossShortCnt++;
    }
  });

  // Distinguish a true 2-column document from a 1-column page containing side-by-side option rows (ক/খ on row 1, গ/ঘ on row 2)
  const looksLikeSingleColOptionGrid = rightQStarts === 0 && leftOptAOrC >= 2 && rightOptBOrD >= 2;
  const bodyTotal = Math.max(1, leftCnt + rightCnt + crossShortCnt);
  const isTwoCol =
    pdfColMode === '2col' ||
    (pdfColMode === 'auto' &&
      !looksLikeSingleColOptionGrid &&
      leftCnt >= 6 &&
      rightCnt >= 6 &&
      crossShortCnt / bodyTotal <= 0.16 &&
      (rightQStarts >= 1 || (leftCnt >= 10 && rightCnt >= 10)));

  function sortBucketToLines(bucket: TextPoint[]): string {
    if (!bucket.length) return '';
    const yTol = Math.max(3.5, Math.min(8.5, medianH * 0.48));
    const spaceGap = Math.max(1.8, medianH * 0.16);
    const wideColGap = Math.max(10, medianH * 1.25);
    const sorted = [...bucket].sort((a, b) => (Math.abs(b.y - a.y) > yTol ? b.y - a.y : a.x - b.x));
    const rows: { y: number; items: TextPoint[] }[] = [];
    sorted.forEach((it) => {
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
          const curTrimStart = curStr.replace(/^ +/, '');
          const curHadLeadSpace = curTrimStart.length < curStr.length;
          if (prevEnd !== null) {
            const gap = it.x - prevEnd;
            const prevEndsSpace = / $/.test(prevStr);
            const startsCombining = /^[\u0981-\u0983\u09BC\u09BE-\u09CD\u09D7.,;?!\)\]\u0964]/.test(curTrimStart);
            const endsJoiner = /[\u09CD\(\[]$/.test(prevStr.trimEnd());
            if (gap > wideColGap) {
              out = out.replace(/ +$/, '') + '   ' + curTrimStart;
            } else if (!startsCombining && !endsJoiner) {
              const needSpace = prevEndsSpace || curHadLeadSpace || gap > spaceGap;
              if (needSpace && !out.endsWith(' ')) out += ' ';
              out += curTrimStart;
            } else {
              out += curTrimStart;
            }
          } else {
            out += curTrimStart;
          }
          prevEnd = it.x + Math.max(0, it.w);
          prevStr = curStr;
        });
        return out.replace(/ {4,}/g, '   ').trim();
      })
      .filter(Boolean)
      .join('\n');
  }

  if (isTwoCol) {
    // Group spanning header/divider rows by vertical bands so top headers, mid-page banners, left col, right col, and footers stay in reading order
    const yTolBand = Math.max(4, Math.min(9, medianH * 0.55));
    const spanPts: TextPoint[] = [];
    const leftPts: TextPoint[] = [];
    const rightPts: TextPoint[] = [];

    pts.forEach((p) => {
      const xEnd = p.x + Math.max(0, p.w);
      const center = p.x + Math.max(0, p.w) * 0.5;
      const crossesWide = p.x < midX - 18 && xEnd > midX + 18 && p.w > effWidth * 0.34;
      if (crossesWide) {
        spanPts.push(p);
      } else if (center < midX) {
        leftPts.push(p);
      } else {
        rightPts.push(p);
      }
    });

    if (spanPts.length === 0) {
      return [sortBucketToLines(leftPts), sortBucketToLines(rightPts)].filter(Boolean).join('\n');
    }

    // Cluster spanPts into horizontal divider Y bands (ignore spans that overlap same row as column items)
    spanPts.sort((a, b) => b.y - a.y);
    const spanRowYs: number[] = [];
    spanPts.forEach((sp) => {
      const hasColOverlap =
        leftPts.some((lp) => Math.abs(lp.y - sp.y) <= yTolBand) ||
        rightPts.some((rp) => Math.abs(rp.y - sp.y) <= yTolBand);
      if (hasColOverlap) {
        // Assign overlapping item to left or right based on start x instead of breaking columns
        if (sp.x < midX) leftPts.push(sp);
        else rightPts.push(sp);
        return;
      }
      if (!spanRowYs.some((ry) => Math.abs(ry - sp.y) <= yTolBand)) {
        spanRowYs.push(sp.y);
      }
    });

    if (spanRowYs.length === 0) {
      return [sortBucketToLines(leftPts), sortBucketToLines(rightPts)].filter(Boolean).join('\n');
    }

    spanRowYs.sort((a, b) => b - a);
    const sections: string[] = [];
    let upperBound = Infinity;

    spanRowYs.forEach((ry) => {
      const bandLeft = leftPts.filter((p) => p.y <= upperBound && p.y > ry + yTolBand);
      const bandRight = rightPts.filter((p) => p.y <= upperBound && p.y > ry + yTolBand);
      const bandSpan = spanPts.filter(
        (p) => Math.abs(p.y - ry) <= yTolBand && !leftPts.includes(p) && !rightPts.includes(p)
      );
      if (bandLeft.length) sections.push(sortBucketToLines(bandLeft));
      if (bandRight.length) sections.push(sortBucketToLines(bandRight));
      if (bandSpan.length) sections.push(sortBucketToLines(bandSpan));
      upperBound = ry - yTolBand;
    });

    const tailLeft = leftPts.filter((p) => p.y <= upperBound);
    const tailRight = rightPts.filter((p) => p.y <= upperBound);
    if (tailLeft.length) sections.push(sortBucketToLines(tailLeft));
    if (tailRight.length) sections.push(sortBucketToLines(tailRight));

    return sections.filter(Boolean).join('\n');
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
    const xStart = Math.round(w * 0.36);
    const xEnd = Math.round(w * 0.64);
    const yStart = Math.round(h * 0.1);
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
      if (colInk[x] < 0.02) {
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
    const minGutter = Math.max(10, Math.round(w * 0.01));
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

function stripRepeatedPageArtifacts(pages: string[]): string[] {
  if (!pages.length) return [];
  const pageMarkerRe = /^(?:(?:Page|পৃষ্ঠা)\s*[-:#.]?\s*[0-9০-৯]+(?:\s*(?:of|\/|এর)\s*[0-9০-৯]+)?|[-–—\[\(]?\s*[0-9০-৯]{1,3}\s*[-–—\]\)]?)$/i;
  const protectedMcqRe =
    /^(?:[0-9০-৯]{1,4}[.)\]\u0964]\s+\S|[(\[]?[কখগঘA-Da-d][.)\]]\s*|উত্তর|সঠিক|উঃ|Ans|Answer|ব্যাখ্যা|সমাধান|Explanation|Solution)/i;
  const edgeFreq = new Map<string, number>();

  const pageLinesArr = pages.map((pg) => pg.split(/\r?\n/).map((l) => l.trim()).filter(Boolean));
  if (pageLinesArr.length >= 2) {
    pageLinesArr.forEach((lines) => {
      const seenOnPage = new Set<string>();
      const edges = lines.slice(0, 2).concat(lines.slice(-2));
      edges.forEach((line) => {
        if (protectedMcqRe.test(line)) return;
        const sig = toEnglishDigits(line).replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();
        if (sig.length >= 3 && sig.length <= 120 && !seenOnPage.has(sig)) {
          seenOnPage.add(sig);
          edgeFreq.set(sig, (edgeFreq.get(sig) || 0) + 1);
        }
      });
    });
  }

  const minRepeat = pages.length >= 3 ? Math.max(2, Math.floor(pages.length * 0.4)) : 2;
  return pageLinesArr
    .map((lines) =>
      lines
        .filter((line, idx) => {
          const isEdge = idx < 2 || idx >= lines.length - 2;
          if (!isEdge) return true;
          if (protectedMcqRe.test(line)) return true;
          if (pageMarkerRe.test(line)) return false;
          const sig = toEnglishDigits(line).replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();
          return (edgeFreq.get(sig) || 0) < minRepeat;
        })
        .join('\n')
    )
    .filter(Boolean);
}

export function evaluateExtractionQuality(
  drafts: DraftQuestion[],
  rawText: string,
  pageCount = 1,
  unreadablePages = 0
): { isLowQuality: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!drafts.length) {
    reasons.push('লোকাল পার্সার কোনো MCQ প্রশ্ন শনাক্ত করতে পারেনি (০টি প্রশ্ন)।');
  }
  if (unreadablePages > 0 && unreadablePages >= Math.ceil(Math.max(1, pageCount) * 0.4)) {
    reasons.push(
      `মোট ${pageCount} পৃষ্ঠার মধ্যে ${unreadablePages}টি পৃষ্ঠা অপাঠ্য বা স্ক্যানড/ভাঙা ফন্ট হিসেবে চিহ্নিত হয়েছে।`
    );
  }
  if (pageCount >= 3 && drafts.length < 2) {
    reasons.push(`${pageCount} পৃষ্ঠার ডকুমেন্ট থেকে মাত্র ${drafts.length}টি প্রশ্ন পাওয়া গেছে।`);
  }
  const compactLen = String(rawText || '').replace(/\s+/g, '').length;
  if (compactLen >= 1200 && drafts.length <= 1) {
    reasons.push(
      `টেক্সট যথেষ্ট বড় (${compactLen} অক্ষর) হলেও মাত্র ${drafts.length}টি প্রশ্ন শনাক্ত হয়েছে — ফরম্যাট বা কলাম লেআউট ভেঙে থাকতে পারে।`
    );
  }
  if (drafts.length > 0) {
    const incompleteOpts = drafts.filter((d) => d.options.C === '-' && d.options.D === '-').length;
    if (incompleteOpts > drafts.length * 0.5) {
      reasons.push(`${incompleteOpts}/${drafts.length}টি প্রশ্নে অপশন গ/ঘ (C/D) মিসিং রয়েছে।`);
    }
  }
  return {
    isLowQuality: reasons.length > 0,
    reasons,
  };
}

export function isLowQualityMcqExtraction(
  drafts: DraftQuestion[],
  rawText: string,
  pageCount = 1,
  unreadablePages = 0
): boolean {
  return evaluateExtractionQuality(drafts, rawText, pageCount, unreadablePages).isLowQuality;
}

export async function extractTextFromUploadedFile(
  file: File,
  opts: {
    pdfEngineMode: PdfEngineMode;
    pdfOcrLang: PdfOcrLang;
    pdfColMode: PdfColMode;
    onProgress?: (msg: string) => void;
    onMeta?: (info: { pageCount: number; unreadablePages: number }) => void;
    onPageDiagnostics?: (pages: PdfPageDiagnostic[], rawConcatText: string) => void;
  }
): Promise<string> {
  const { pdfEngineMode, pdfOcrLang, pdfColMode, onProgress, onMeta, onPageDiagnostics } = opts;
  let ocrWorker: Awaited<ReturnType<typeof createWorker>> | null = null;
  let ocrWorkerFailed = false;

  try {
    if (/\.txt$/i.test(file.name) || file.type === 'text/plain') {
      const rawFileText = await file.text();
      const bnNormalized = normalizeBengaliPdfText(rawFileText, { isPasted: true });
      const txt = preprocessPdfTextForAi(bnNormalized).normalizedText;
      onMeta?.({ pageCount: 1, unreadablePages: 0 });
      onPageDiagnostics?.(
        [
          {
            pageNumber: 1,
            rawCharCount: rawFileText.length,
            normalizedCharCount: txt.length,
            unreadable: txt.trim().length < 10,
            reason: txt.trim().length < 10 ? 'খালি বা অপাঠ্য টেক্সট ফাইল' : 'প্লেইন টেক্সট ফাইল',
            fonts: [],
            rawSample: rawFileText.slice(0, 1200),
            normalizedSample: txt.slice(0, 1200),
          },
        ],
        rawFileText
      );
      return txt;
    }

    if (/\.(png|jpe?g|webp|bmp)$/i.test(file.name) || file.type?.startsWith('image/')) {
      if (pdfEngineMode !== 'ocr') {
        onMeta?.({ pageCount: 1, unreadablePages: 1 });
        onPageDiagnostics?.(
          [
            {
              pageNumber: 1,
              rawCharCount: 0,
              normalizedCharCount: 0,
              unreadable: true,
              reason: 'ইমেজ ফাইল — অটো মোডে সরাসরি AI ভিশন ব্যবহার হবে',
              fonts: [],
              rawSample: '',
              normalizedSample: '',
            },
          ],
          ''
        );
        return '';
      }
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
      const normImgTxt = preprocessPdfTextForAi(normalizeUnicodeBengali(txt)).normalizedText;
      onMeta?.({ pageCount: 1, unreadablePages: 0 });
      onPageDiagnostics?.(
        [
          {
            pageNumber: 1,
            rawCharCount: txt.length,
            normalizedCharCount: normImgTxt.length,
            unreadable: normImgTxt.trim().length < 15,
            reason: normImgTxt.trim().length < 15 ? 'OCR থেকে পর্যাপ্ত লেখা পাওয়া যায়নি' : 'ইমেজ OCR সফল',
            fonts: [],
            rawSample: txt.slice(0, 1200),
            normalizedSample: normImgTxt.slice(0, 1200),
          },
        ],
        txt
      );
      return normImgTxt;
    }

    const buf = await file.arrayBuffer();
    const pdf = await openPdfDocument(buf);

    const forceOcr = pdfEngineMode === 'ocr';
    const textOnly = pdfEngineMode === 'text';
    const finalPages: string[] = [];
    const rawPageTexts: string[] = [];
    const pageDiagnostics: PdfPageDiagnostic[] = [];
    let unreadablePages = 0;

    for (let p = 1; p <= pdf.numPages; p++) {
      onProgress?.(`পৃষ্ঠা ${p}/${pdf.numPages} বিশ্লেষণ হচ্ছে...`);
      const page = await pdf.getPage(p);
      let rawPageText = '';
      let pageText = '';
      let needOcr = forceOcr;
      let pageFonts: string[] = [];
      let pageReason = 'পঠনযোগ্য ইউনিকোড টেক্সট';

      if (!forceOcr) {
        try {
          const vp = page.getViewport({ scale: 1.0 });
          const content = await page.getTextContent();
          const styles = (content.styles || {}) as Record<string, { fontFamily?: string }>;
          pageFonts = Array.from(
            new Set(
              Object.values(styles)
                .map((st) => (st?.fontFamily || '').trim())
                .filter(Boolean)
            )
          ).slice(0, 8);
          const pageFontList = pageFonts.join(' ');
          rawPageText = reconstructPageLines(
            content.items as Array<{ str?: string; transform?: number[]; width?: number; height?: number; fontName?: string }>,
            vp.width,
            styles,
            pdfColMode
          );
          pageText = normalizeBengaliPdfText(rawPageText, { fontFamily: pageFontList });
          if (rawPageText) rawPageTexts.push(`--- Page ${p} ---\n${rawPageText}`);
          if (!textOnly && isPageTextUnreadable(pageText, styles)) {
            needOcr = true;
            unreadablePages++;
            const compactLen = pageText.replace(/\s+/g, '').length;
            if (compactLen < 10) {
              pageReason = 'পৃষ্ঠায় কোনো টেক্সট লেয়ার নেই (সম্ভবত স্ক্যানড ছবি PDF)';
            } else if (compactLen < 70) {
              pageReason = `মাত্র ${compactLen} অক্ষর পাওয়া গেছে (হেডার/ওয়াটারমার্ক হতে পারে, MCQ চিহ্ন নেই)`;
            } else {
              pageReason = 'ভাঙা গ্লিফ বা বিজয়/নন-ইউনিকোড ফন্ট শনাক্ত হয়েছে';
            }
          }
        } catch (pageErr) {
          if (!textOnly) {
            needOcr = true;
            unreadablePages++;
            pageReason = `পৃষ্ঠা পড়তে ত্রুটি: ${pageErr instanceof Error ? pageErr.message : 'Unknown'}`;
          }
        }
      } else {
        pageReason = 'ফোর্স OCR মোড চালু';
      }

      // In 'auto' mode, skip heavy/CDN-dependent browser Tesseract OCR so scanned or legacy-font PDFs hand off immediately to Gemini AI.
      if (needOcr && forceOcr && !ocrWorkerFailed) {
        try {
          if (!ocrWorker) {
            onProgress?.('বাংলা High-Accuracy OCR ইঞ্জিন লোড হচ্ছে...');
            ocrWorker = await createWorker(pdfOcrLang);
          }
          if (ocrWorker) {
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
              const lt = (await ocrWorker.recognize(leftC)).data.text || '';
              const rt = (await ocrWorker.recognize(rightC)).data.text || '';
              ocrText = [lt, rt].filter(Boolean).join('\n');
            } else {
              ocrText = (await ocrWorker.recognize(canvas)).data.text || '';
            }
            rawPageText = ocrText;
            if (ocrText) rawPageTexts.push(`--- Page ${p} (OCR) ---\n${ocrText}`);
            const cleanedOcr = normalizeUnicodeBengali(ocrText);
            if (cleanedOcr.replace(/\s+/g, '').length >= 10) {
              pageText = normalizeBengaliPdfText(cleanedOcr);
              unreadablePages = Math.max(0, unreadablePages - 1);
              pageReason = 'Deep OCR থেকে টেক্সট উদ্ধার হয়েছে';
            } else {
              pageReason = 'Deep OCR-এও পর্যাপ্ত লেখা পাওয়া যায়নি';
            }
          }
        } catch (ocrErr) {
          console.warn(`OCR warning on page ${p}:`, ocrErr);
          if (!ocrWorker) ocrWorkerFailed = true;
          pageReason = `OCR ব্যর্থ হয়েছে: ${ocrErr instanceof Error ? ocrErr.message : 'Worker error'}`;
        }
      }

      pageDiagnostics.push({
        pageNumber: p,
        rawCharCount: rawPageText.length,
        normalizedCharCount: pageText.length,
        unreadable: needOcr && (!forceOcr || pageText.replace(/\s+/g, '').length < 10),
        reason: pageReason,
        fonts: pageFonts,
        rawSample: rawPageText.slice(0, 1200),
        normalizedSample: pageText.slice(0, 1200),
      });

      if (pageText && (!needOcr || forceOcr)) {
        finalPages.push(pageText);
      }
    }

    if (ocrWorker) await ocrWorker.terminate();
    onMeta?.({ pageCount: pdf.numPages, unreadablePages });
    onPageDiagnostics?.(pageDiagnostics, rawPageTexts.join('\n\n'));
    const cleanPages = stripRepeatedPageArtifacts(finalPages);
    const bnCombined = normalizeBengaliPdfText(cleanPages.join('\n'));
    return preprocessPdfTextForAi(bnCombined).normalizedText;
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

const EXP_KEYWORDS_SRC =
  '(?:সংক্ষিপ্ত\\s*ব্যাখ্যা|সঠিক\\s*ব্যাখ্যা|উত্তর\\s*ব্যাখ্যা|প্রশ্নের\\s*ব্যাখ্যা|বিস্তারিত\\s*তথ্য|বিস্তারিত\\s*ব্যাখ্যা|সহজ\\s*সমাধান|উত্তর\\s*বিশ্লেষণ|ব্যাখ্যা|ব্যাক্ষা|ব্যখ্যা|ব্যাখা|ব্যাখ্য|সমাধান|বিস্তারিত|তথ্যসূত্র|রেফারেন্স|অতিরিক্ত\\s*তথ্য|সহায়ক\\s*তথ্য|মূল\\s*তথ্য|মনে\\s*রাখুন|শর্টকাট|টেকনিক|নোট|যুক্তি|কারণ|বিশ্লেষণ|সূত্র|বিঃদ্রঃ|বি\\.দ্র\\.|Explanations?|Explain|Expl?|Exp|Solutions?|Soln?|Details?|Hints?|Notes?|Refs?|References?|Formula|Reasons?|Reasoning|Concept|Key\\s*Points?|Key\\s*Notes?|Clarification|Analysis|Descriptions?|Elaboration|Proof|Rationale|Summary|Trick|Technique|Shortcut)';
const EXP_LINE_START_RE = new RegExp(
  `^(?:${EXP_KEYWORDS_SRC}(?:\\s*\\([^)]{1,30}\\))?\\s*(?:[:ঃ\\-–—=.]|=>|->)\\s*(.*)|(?:বিঃদ্রঃ|বি\\.দ্র\\.)\\s+(.*)|(?:সংক্ষিপ্ত\\s*ব্যাখ্যা|সঠিক\\s*ব্যাখ্যা|উত্তর\\s*ব্যাখ্যা|বিস্তারিত\\s*ব্যাখ্যা|ব্যাখ্যা|ব্যাক্ষা|ব্যখ্যা|ব্যাখা|সমাধান|বিস্তারিত|বিশ্লেষণ|Explanations?|Solutions?|Soln?|Details?)\\s*)$`,
  'i'
);
const EXP_INLINE_RE = new RegExp(
  `(?:[।.|•,;(\\[\\-–—]|\\s)+${EXP_KEYWORDS_SRC}\\s*(?:[:ঃ\\-–—=]|=>|->)\\s*(.+)$`,
  'i'
);
const EXP_INLINE_OPT_RE =
  /(?:[।.|•,;(\[\-–—]|\s)+(?:সংক্ষিপ্ত\s*ব্যাখ্যা|সঠিক\s*ব্যাখ্যা|উত্তর\s*ব্যাখ্যা|বিস্তারিত\s*তথ্য|বিস্তারিত\s*ব্যাখ্যা|ব্যাখ্যা|ব্যাক্ষা|ব্যখ্যা|ব্যাখা|সমাধান|বিস্তারিত|Explanations?|Solutions?)\s*(?:[:ঃ\-–—=]|=>|->)\s*(.+)$/i;
const ANS_AND_EXP_START_RE =
  /^(?:সঠিক\s*)?(?:উত্তর|উঃ|Ans(?:wer)?\.?)\s*(?:ও|এবং|সহ|&|and|with)\s*(?:ব্যাখ্যা|ব্যাক্ষা|ব্যখ্যা|ব্যাখা|সমাধান|Exp(?:lanation)?s?|Sol(?:ution)?s?)\s*[:ঃ\-–—=.]?\s*(.*)$/i;
const ANS_LINE_START_RE =
  /^(?:সঠিক\s*উত্তর|উত্তর|উঃ|Right\s*Answer|Correct\s*(?:Ans(?:wer)?|Option)|Ans(?:wer)?|Key)(?:\s*[:ঃ\-–—=]+\s*|\.\s+|\s+(?=(?:Option\s*)?[([]?[কখগঘA-Da-d](?:[.)\]]|\s|$)))(.*)$/i;

function trimInlineWrapperSuffix(rawMatchStr: string, extractedText: string): string {
  const lead = rawMatchStr.trimStart();
  let t = extractedText.trim();
  if (lead.startsWith('(') && t.endsWith(')')) {
    let depth = 0;
    for (let i = 0; i < t.length; i++) {
      if (t[i] === '(') depth++;
      else if (t[i] === ')') depth--;
    }
    if (depth < 0) t = t.slice(0, -1).trim();
  } else if (lead.startsWith('[') && t.endsWith(']')) {
    t = t.slice(0, -1).trim();
  }
  return t;
}

function cleanPasteLine(rawLine: string): string {
  let s = String(rawLine || '')
    .replace(/\t+/g, '   ')
    .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
    .trim();
  if (!s) return '';
  // Remove decorative bullets/emojis/blockquotes only at line start (never touch math symbols like △ or ©/®/™)
  s = s
    .replace(
      /^(?:(?:[\p{Emoji_Presentation}\u2600-\u27BF]\uFE0F?|[📌📝💡✅✔✔️❌⭕🔹🔸👉➤➜★☆✦✧•▪▫▸►▶▷■□◆◇○●◉◈❖➢➣➔➞➡⇨☞☐☑🔘✍️ℹ️])\s*)+/u,
      ''
    )
    .trim();
  // Strip markdown blockquote `>` or list bullet `- ` / `* ` before MCQ labels
  s = s.replace(
    /^(?:>+\s*|[-*]\s+(?=(?:\*{1,2}|_{1,2})?(?:প্রশ্ন|Questions?|Q\.?|[0-9০-৯]{1,4}[.)\]:\u0964]|[([]?[কখগঘA-Da-d][.)\]]|উত্তর|সঠিক|উঃ|Right|Ans|Answer|Correct|Key|ব্যাখ্যা|ব্যাক্ষা|ব্যখ্যা|ব্যাখা|সংক্ষিপ্ত|সঠিক\s*ব্যাখ্যা|উত্তর\s*ব্যাখ্যা|সমাধান|বিস্তারিত|নোট|শর্টকাট|Explanation|Explain|Solution|Sol|Details|Hint|Note)))/i,
    ''
  );
  // Unwrap outer markdown bold/italic on full label lines without touching math `*`
  s = s.replace(/^\*{1,2}([^*]+)\*{1,2}$/, '$1').trim();
  s = s.replace(/^_{1,2}([^_]+)_{1,2}$/, '$1').trim();
  // Strip inline markdown bold directly wrapping option prefixes like `**ক)**` or `**A)**` or `**(B)**`
  s = s.replace(/\*{1,2}([([]?[কখগঘA-Da-d][.)\]])\*{1,2}/g, '$1');
  // Strip leading `**` / `__` before question numbers, options, answer or explanation labels
  s = s.replace(
    /^(?:\*{1,2}|_{1,2})(?=(?:প্রশ্ন|Questions?|Q\.?|[0-9০-৯]{1,4}[.)\]:\u0964]|[([]?[কখগঘA-Da-d][.)\]]|উত্তর|সঠিক|উঃ|Right|Ans|Answer|Correct|Key|ব্যাখ্যা|ব্যাক্ষা|ব্যখ্যা|ব্যাখা|সংক্ষিপ্ত|সঠিক\s*ব্যাখ্যা|উত্তর\s*ব্যাখ্যা|সমাধান|বিস্তারিত|নোট|শর্টকাট|Explanation|Explain|Solution|Sol|Details|Hint|Note))/i,
    ''
  );
  // Remove trailing bold markers immediately after label colons or visarga (e.g. `**ব্যাখ্যা:** text`, `**উঃ** খ` -> `উঃ খ`)
  s = s.replace(
    new RegExp(
      `^(${EXP_KEYWORDS_SRC}|সঠিক\\s*উত্তর|উত্তর|উঃ|Right\\s*Answer|Correct\\s*(?:Ans(?:wer)?|Option)|Ans(?:wer)?|Key|প্রশ্ন|Questions?)\\s*(?:\\*{1,2}|_{1,2})([:ঃ\\-–—=.]?)(?:\\*{0,2}|_{0,2})(?=\\s|$|[:ঃ\\-–—=.])`,
      'i'
    ),
    '$1$2'
  );
  s = s.replace(
    new RegExp(
      `^(${EXP_KEYWORDS_SRC}|সঠিক\\s*উত্তর|উত্তর|উঃ|Right\\s*Answer|Correct\\s*(?:Ans(?:wer)?|Option)|Ans(?:wer)?|Key)\\s*([:ঃ\\-–—=.])(?:\\*{1,2}|_{1,2})`,
      'i'
    ),
    '$1$2'
  );
  // Unwrap `[ব্যাখ্যা: ...]` / `(ব্যাখ্যা: ...)` / `[উত্তর: ...]` / `(Ans: ...)` without breaking balanced inner math parentheses
  const labelPrefixSrc = `(?:${EXP_KEYWORDS_SRC}|সঠিক\\s*উত্তর|উত্তর|উঃ|Right\\s*Answer|Correct\\s*(?:Ans(?:wer)?|Option)|Ans(?:wer)?|Key)`;
  const sqWrapM = s.match(new RegExp(`^\\[\\s*(${labelPrefixSrc}\\s*[:ঃ\\-–—=][^\\[\\]]+)\\]$`, 'i'));
  if (sqWrapM) {
    s = sqWrapM[1].trim();
  } else if (s.startsWith('(') && s.endsWith(')') && new RegExp(`^\\(\\s*${labelPrefixSrc}\\s*[:ঃ\\-–—=]`, 'i').test(s)) {
    const inner = s.slice(1, -1);
    let depth = 0;
    let balanced = true;
    for (let k = 0; k < inner.length; k++) {
      if (inner[k] === '(') depth++;
      else if (inner[k] === ')') {
        depth--;
        if (depth < 0) {
          balanced = false;
          break;
        }
      }
    }
    if (balanced && depth === 0) {
      s = inner.trim();
    }
  }
  return s.trim();
}

function hasUpcomingOptionsBeforeBreak(
  lines: string[],
  startIdx: number,
  qStartRe: RegExp,
  optLineOnlyRe: RegExp,
  optDetectRe: RegExp,
  allowOneBlank = false
): boolean {
  let optHits = 0;
  let seenBlank = false;
  for (let i = startIdx; i < Math.min(lines.length, startIdx + 8); i++) {
    const l = lines[i];
    if (!l) {
      if (allowOneBlank && !seenBlank && i === startIdx) {
        seenBlank = true;
        continue;
      }
      break;
    }
    if (qStartRe.test(l) && !optLineOnlyRe.test(l)) break;
    if (optLineOnlyRe.test(l)) {
      optHits++;
      if (optHits >= 2) return true;
    }
    const inlineCount = Array.from(l.matchAll(optDetectRe)).length;
    if (inlineCount >= 2) return true;
    if (inlineCount === 1) optHits++;
    if (optHits >= 2) return true;
  }
  return false;
}

function isImmediateUnnumberedQuestionStart(
  lines: string[],
  lineIdx: number,
  qStartRe: RegExp,
  optLineOnlyRe: RegExp,
  optDetectRe: RegExp,
  sawBlankBefore: boolean
): boolean {
  const line = lines[lineIdx];
  if (!line) return false;
  if (Array.from(line.matchAll(optDetectRe)).length >= 2) return true;
  let nextIdx = lineIdx + 1;
  while (nextIdx < lines.length && !lines[nextIdx]) {
    if (!sawBlankBefore) return false;
    nextIdx++;
    break;
  }
  if (nextIdx >= lines.length || !lines[nextIdx]) return false;
  const nextLine = lines[nextIdx];
  const nextStartsOpt = optLineOnlyRe.test(nextLine) || Array.from(nextLine.matchAll(optDetectRe)).length >= 2;
  if (nextStartsOpt) {
    return hasUpcomingOptionsBeforeBreak(lines, nextIdx, qStartRe, optLineOnlyRe, optDetectRe, false);
  }
  // Allow 2-line question stem only if clearly preceded by a blank line and formatted like a prompt
  if (sawBlankBefore && /[?।:_=…]$|___/.test(line) && !/[?।]$/.test(lines[lineIdx - 1] || '')) {
    const afterNext = lines[nextIdx + 1];
    if (afterNext && (optLineOnlyRe.test(afterNext) || Array.from(afterNext.matchAll(optDetectRe)).length >= 2)) {
      return hasUpcomingOptionsBeforeBreak(lines, nextIdx + 1, qStartRe, optLineOnlyRe, optDetectRe, false);
    }
  }
  return false;
}

function selectOrderedOptionMatches(
  matches: RegExpMatchArray[],
  blockText = ''
): Array<{ match: RegExpMatchArray; letter: OptionKey }> {
  type MappedMatch = {
    match: RegExpMatchArray;
    letter: OptionKey;
    index: number;
    endIndex: number;
    isLineStart: boolean;
    delimGroup: 'bn' | 'paren' | 'dot';
  };

  const mapped: MappedMatch[] = matches
    .map((m) => {
      const rawLetter = m[1] || m[2] || m[3] || m[4] || m[5];
      const letter = mapOptionLetter(rawLetter);
      if (!letter) return null;
      const index = m.index ?? 0;
      const endIndex = index + m[0].length;
      const isLineStart = index === 0 || m[0].includes('\n') || (index > 0 && blockText[index - 1] === '\n');
      const delimGroup: 'bn' | 'paren' | 'dot' = m[1] || m[3] ? 'bn' : m[2] ? 'paren' : 'dot';
      return { match: m, letter, index, endIndex, isLineStart, delimGroup };
    })
    .filter((item): item is MappedMatch => Boolean(item));

  if (mapped.length < 2) return [];

  const order: OptionKey[] = ['A', 'B', 'C', 'D'];
  let bestChain: MappedMatch[] = [];
  let bestScore = -1;

  for (let start = mapped.length - 1; start >= 0; start--) {
    if (mapped[start].letter !== 'A') continue;
    const startItem = mapped[start];
    const chain: MappedMatch[] = [startItem];
    let curCursor = start;
    let nonEmptySlices = 0;
    let sameDelimCount = 1;
    let lineStartCount = startItem.isLineStart ? 1 : 0;

    for (let wantIdx = 1; wantIdx < order.length; wantIdx++) {
      const wantLetter = order[wantIdx];
      const prev = chain[chain.length - 1];
      let bestCand: MappedMatch | null = null;
      let bestCandPos = -1;
      let bestCandScore = -1;

      for (let j = curCursor + 1; j < mapped.length; j++) {
        const cand = mapped[j];
        if (cand.letter !== wantLetter) continue;
        const sliceTxt = blockText ? blockText.slice(prev.endIndex, cand.index).trim() : 'x';
        let cScore = 0;
        if (sliceTxt.length > 0) cScore += 20;
        if (cand.delimGroup === startItem.delimGroup) cScore += 10;
        if (cand.isLineStart) cScore += 6;
        if (cScore > bestCandScore) {
          bestCandScore = cScore;
          bestCand = cand;
          bestCandPos = j;
        }
        // Once we found a non-empty matching-delimiter candidate, don't jump over subsequent options unnecessarily
        if (sliceTxt.length > 0 && cand.delimGroup === startItem.delimGroup) break;
      }

      if (!bestCand) break;
      const between = blockText ? blockText.slice(prev.endIndex, bestCand.index).trim() : 'x';
      if (between.length > 0) nonEmptySlices++;
      if (bestCand.delimGroup === startItem.delimGroup) sameDelimCount++;
      if (bestCand.isLineStart) lineStartCount++;
      chain.push(bestCand);
      curCursor = bestCandPos;
    }

    const totalScore = chain.length * 100 + nonEmptySlices * 25 + sameDelimCount * 10 + lineStartCount * 4;
    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestChain = chain;
    }
  }

  if (bestChain.length >= 2) {
    // Also detect 2x2 column-major option grids: `A) ... C) ...\nB) ... D) ...`
    if (bestChain.length < 4 && mapped.length >= 4) {
      for (let i = 0; i <= mapped.length - 4; i++) {
        const a = mapped[i];
        const c = mapped[i + 1];
        const b = mapped[i + 2];
        const d = mapped[i + 3];
        if (
          a.letter === 'A' &&
          c.letter === 'C' &&
          b.letter === 'B' &&
          d.letter === 'D' &&
          a.delimGroup === c.delimGroup &&
          a.delimGroup === b.delimGroup &&
          a.delimGroup === d.delimGroup &&
          (!blockText ||
            (blockText.slice(a.endIndex, c.index).trim().length > 0 &&
              blockText.slice(c.endIndex, b.index).trim().length > 0 &&
              blockText.slice(b.endIndex, d.index).trim().length > 0))
        ) {
          return [a, c, b, d].map(({ match, letter }) => ({ match, letter }));
        }
      }
    }
    return bestChain.map(({ match, letter }) => ({ match, letter }));
  }

  const seen = new Set<OptionKey>();
  const fallback: Array<{ match: RegExpMatchArray; letter: OptionKey }> = [];
  for (const item of mapped) {
    if (!seen.has(item.letter)) {
      seen.add(item.letter);
      fallback.push({ match: item.match, letter: item.letter });
    }
  }
  return fallback;
}

export function parseMcqsLocally(rawText: string, examName: string): DraftQuestion[] {
  return parseMcqsLocallyWithDiagnostics(rawText, examName).drafts;
}

export function parseMcqsLocallyWithDiagnostics(
  rawText: string,
  examName: string
): {
  drafts: DraftQuestion[];
  normalizedText: string;
  answerKeyMap: Record<string, OptionKey>;
  chunks: ProcessedChunkDiagnostic[];
  preprocessingStats: TextPreprocessingStats;
} {
  const bnNorm = normalizeBengaliPdfText(String(rawText || ''), { isPasted: true });
  const preprocessed = preprocessPdfTextForAi(bnNorm);
  const cleanRaw = preprocessed.normalizedText;
  const cleanExamTitle = normalizeUnicodeBengali(String(examName || '')).trim();
  const rawLines = cleanRaw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => cleanPasteLine(l));

  const answerKeyMap: Record<string, OptionKey> = {};
  const answerKeyExpMap: Record<string, string> = {};
  const chunkDiagnostics: ProcessedChunkDiagnostic[] = [];
  let inAnswerKeySection = false;
  let lastAnswerKeyNum = '';
  const bodyLines: string[] = [];

  const ansKeyPairRe =
    /(?:^|\s)([0-9০-৯]{1,4})\s*(?:[.):\-\u0964=]+\s*|(?=[(\[]))[([]?([কখগঘA-Da-d])[)\]]?(?=\s|$|,|;)/g;
  const ansKeyPairPlainRe =
    /([0-9০-৯]{1,4})\s*(?:[.):\-\u0964=]+\s*|(?=[(\[]))[([]?([কখগঘA-Da-d])[)\]]?(?=\s|$|,|;)/g;

  rawLines.forEach((line) => {
    if (!line) {
      bodyLines.push('');
      return;
    }
    const headerM = line.match(
      /^(?:উত্তরমালা(?:\s*ও\s*(?:ব্যাখ্যা|সমাধান))?|সঠিক\s*উত্তরমালা|উত্তরপত্র|উত্তর\s*(?:ও|এবং)\s*(?:ব্যাখ্যা|সমাধান)|Answer\s*Keys?(?:\s*(?:&|and|with)\s*(?:Explanations?|Solutions?))?|Answers\s*(?:&|and|with)\s*(?:Explanations?|Solutions?)|Answers)\s*[:ঃ\-]?\s*(.*)$/i
    );
    const shortAnsTableM =
      !headerM && line.match(/^(?:সঠিক\s*উত্তর|উত্তর|Ans(?:wer)?)\s*[:ঃ\-]\s*(.+)$/i);
    if (headerM) {
      const tail = (headerM[1] || '').trim();
      const tailMatches = tail ? Array.from(tail.matchAll(ansKeyPairPlainRe)) : [];
      if (!tail || tailMatches.length >= 1) {
        inAnswerKeySection = true;
        lastAnswerKeyNum = '';
        tailMatches.forEach((m) => {
          const num = toEnglishDigits(m[1]);
          const ans = mapOptionLetter(m[2]);
          if (num && ans) answerKeyMap[num] = ans;
        });
        return;
      }
    } else if (shortAnsTableM) {
      const tailMatches = Array.from((shortAnsTableM[1] || '').trim().matchAll(ansKeyPairPlainRe));
      if (tailMatches.length >= 2) {
        inAnswerKeySection = true;
        lastAnswerKeyNum = '';
        tailMatches.forEach((m) => {
          const num = toEnglishDigits(m[1]);
          const ans = mapOptionLetter(m[2]);
          if (num && ans) answerKeyMap[num] = ans;
        });
        return;
      }
    }
    const startsWithOption = /^[(\[]?(?:[কখগঘ]\s*(?:[)\]\u0964.:ঃ]|-\s+)|[A-Da-d]\s*[)\]]|[A-Da-d][.:\-]\s+)/.test(line);
    const singleKeyWithExpM =
      inAnswerKeySection && !startsWithOption
        ? line.match(
            /^([0-9০-৯]{1,4})\s*(?:[.):\-\u0964=]+\s*|(?=[(\[]))[([]?([কখগঘA-Da-d])[)\]]?(?:[\s।.,;:\-–—]+(.+))?$/
          )
        : null;
    const keyMatches = startsWithOption ? [] : Array.from(line.matchAll(ansKeyPairRe));
    if (inAnswerKeySection) {
      if (singleKeyWithExpM && keyMatches.length <= 1) {
        const num = toEnglishDigits(singleKeyWithExpM[1]);
        const ans = mapOptionLetter(singleKeyWithExpM[2]);
        const expText = (singleKeyWithExpM[3] || '').replace(/^(?:ব্যাখ্যা|সমাধান|Explanations?|Solutions?)\s*[:ঃ\-–—=]?\s*/i, '').trim();
        if (num && ans) {
          answerKeyMap[num] = ans;
          lastAnswerKeyNum = num;
          if (expText) {
            answerKeyExpMap[num] = answerKeyExpMap[num] ? `${answerKeyExpMap[num]}\n${expText}` : expText;
          }
          return;
        }
      }
      if (keyMatches.length >= 1) {
        keyMatches.forEach((m) => {
          const num = toEnglishDigits(m[1]);
          const ans = mapOptionLetter(m[2]);
          if (num && ans) answerKeyMap[num] = ans;
        });
        lastAnswerKeyNum = '';
        return;
      }
      if (lastAnswerKeyNum && (EXP_LINE_START_RE.test(line) || !/[?।:_]$/.test(line))) {
        const expM = line.match(EXP_LINE_START_RE);
        const txt = expM ? (expM[1] || expM[2] || '').trim() : line;
        if (txt && !/^[-=_*.\s]{2,}$/.test(txt)) {
          answerKeyExpMap[lastAnswerKeyNum] = answerKeyExpMap[lastAnswerKeyNum]
            ? `${answerKeyExpMap[lastAnswerKeyNum]}\n${txt}`
            : txt;
        }
        return;
      }
      if (/^[-=_*.\s]{2,}$/.test(line)) {
        return;
      }
      inAnswerKeySection = false;
      lastAnswerKeyNum = '';
    } else if (keyMatches.length >= 3 && line.length < 180) {
      keyMatches.forEach((m) => {
        const num = toEnglishDigits(m[1]);
        const ans = mapOptionLetter(m[2]);
        if (num && ans) answerKeyMap[num] = ans;
      });
      return;
    }
    bodyLines.push(line);
  });

  const blocks: { num: string; hasNumber: boolean; lines: string[] }[] = [];
  let current: { num: string; hasNumber: boolean; lines: string[] } | null = null;
  let inExplanationBlock = false;
  let sawBlankAfterComplete = false;

  const qStartRe =
    /^(?:#\s*)?(?:(?:প্রশ্ন|Questions?|Q)(?:\s*(?:No\.?|নং))?\s*[-:#.]?\s*)?[(\[]?([0-9০-৯]{1,4})(?:[.)\]\u0964]+(?:\s*(.*))|(?:\s*[:\-]\s+)(.*))$/i;
  const qUnnumberedLabelRe = /^(?:প্রশ্ন|Questions?|Q)\s*[:ঃ\-–—]\s*(.*)$/i;
  const optLineOnlyRe =
    /^[(\[]?(?:[কখগঘ]\s*(?:[)\]]\s*|[.\u0964:ঃ]\s*|-\s+)|[A-Da-d]\s*[)\]]\s*|[A-D]\.(?![A-Za-z]{1,3}\.)\s*|[a-d][.:]\s+|[A-D][.:]\s+|[A-D]\s*-\s+)/;
  const optDetectRe =
    /(?:^|\s|(?<=[।?!,;)\]])|(?<![A-Za-z])(?<=\.)|(?=[(\[]\s*[কখগঘA-Da-d]\s*[)\]]))(?:[•▪▸◆◇○●]\s*)?(?<![A-Za-z]\.)[(\[]?(?:([কখগঘ])\s*[)\]]\s*|([A-Da-d])\s*[)\]]\s*|([কখগঘ])(?:[.\u0964:ঃ]\s*|-\s+)|([A-Da-d])[.:]\s+|([A-D])\.(?![A-Za-z]{1,3}\.)\s*)/g;

  for (let i = 0; i < bodyLines.length; i++) {
    const line = bodyLines[i];
    if (!line) {
      if (current) {
        const curJoined = current.lines.join(' ');
        const curOpts = Array.from(curJoined.matchAll(optDetectRe)).length;
        if (curOpts >= 2 || inExplanationBlock) {
          sawBlankAfterComplete = true;
        }
      }
      continue;
    }
    if (
      /^(?:সময়|সময়|পূর্ণমান|মানব[ন্টণ্ট]ন|নেগেটিভ\s*মার্ক|Time|Duration|Total\s*Marks|Negative\s*Mark)\s*[:ঃ\-=]/i.test(line) ||
      /^[-=_*•·]{3,}.*[-=_*•·]{3,}$/.test(line) ||
      /^(?:[-=*\s]*)(?:বাংলা|ইংরেজি|গণিত|সাধারণ\s*জ্ঞান|সাধারণ\s*বিজ্ঞান|কম্পিউটার|মানসিক\s*দক্ষতা|আন্তর্জাতিক\s*বিষয়াবলি|বাংলাদেশ\s*বিষয়াবলি|Section|Part)\s*(?:অংশ|বিভাগ|Subject|Module)?(?:\s*\([^)]{1,30}\))?(?:\s*[:\-–—]?\s*[0-9০-৯A-Za-z]{0,5})?[-=*\s]*$/i.test(
        line
      )
    ) {
      if (current && Array.from(current.lines.join(' ').matchAll(optDetectRe)).length >= 2) {
        inExplanationBlock = false;
        sawBlankAfterComplete = true;
      }
      continue;
    }

    const qm = line.match(qStartRe);
    const qBodyCheck = qm ? (qm[2] ?? qm[3] ?? '').trim() : '';
    const hasExplicitQPrefix = /^(?:#\s*)?(?:প্রশ্ন|Questions?|Q)/i.test(line);
    const qNumVal = qm ? parseInt(toEnglishDigits(qm[1]), 10) : 0;
    const isLikelyYearColonOrDash = Boolean(
      qm &&
        !hasExplicitQPrefix &&
        qm[3] !== undefined &&
        qNumVal > 300 &&
        !hasUpcomingOptionsBeforeBreak(bodyLines, i + 1, qStartRe, optLineOnlyRe, optDetectRe, false)
    );
    const isMathDecimalOrExpr = Boolean(
      qm &&
        /^[\d০-৯+\-*/=^%<>]/.test(qBodyCheck) &&
        /^[0-9০-৯]+$/.test(qm[1]) &&
        !/[.)\]\u0964]\s+/.test(line)
    );
    const looksLikeOptionOnly = optLineOnlyRe.test(line);
    const isExpStart = EXP_LINE_START_RE.test(line);
    const isAnsAndExpStart = ANS_AND_EXP_START_RE.test(line);
    const isAnsStart = ANS_LINE_START_RE.test(line);
    const isMetaAnswerOrExp = isExpStart || isAnsAndExpStart || isAnsStart;

    const currentJoined = current ? current.lines.join(' ') : '';
    const currentOptCount = current ? Array.from(currentJoined.matchAll(optDetectRe)).length : 0;

    // Inside an active explanation/solution block, numbered steps like `1. Subtract 4...` or `2. Divide by 2...`
    // must NOT split the block unless MCQ options actually follow that numbered line.
    const isNumberedStepInsideExp = Boolean(
      qm &&
        current &&
        inExplanationBlock &&
        !sawBlankAfterComplete &&
        !hasUpcomingOptionsBeforeBreak(bodyLines, i + 1, qStartRe, optLineOnlyRe, optDetectRe, true)
    );

    // Inside a question stem before options appear (e.g. `15. নিচের কোনটি সঠিক?\n1. ... \n2. ...`),
    // numbered sub-statements must stay part of the stem rather than splitting into discarded empty blocks.
    const bodyHasStemSubItem = Boolean(
      current && current.lines.slice(1).some((prevL) => /^[(\[]?[0-9০-৯]{1,2}[.)\]]/.test(prevL))
    );
    const isNumberedStemSubStatement = Boolean(
      qm &&
        current &&
        current.hasNumber &&
        !inExplanationBlock &&
        !sawBlankAfterComplete &&
        currentOptCount < 2 &&
        current.lines.length < 7 &&
        (!hasUpcomingOptionsBeforeBreak(bodyLines, i + 1, qStartRe, optLineOnlyRe, optDetectRe, false) ||
          (qNumVal === 1 && currentOptCount === 0) ||
          (bodyHasStemSubItem && currentOptCount === 0 && qNumVal <= 8))
    );

    if (
      qm &&
      !isLikelyYearColonOrDash &&
      !isMathDecimalOrExpr &&
      !looksLikeOptionOnly &&
      !isNumberedStepInsideExp &&
      !isNumberedStemSubStatement
    ) {
      if (current) blocks.push(current);
      const firstLine = qBodyCheck;
      current = { num: toEnglishDigits(qm[1]), hasNumber: true, lines: firstLine ? [firstLine] : [] };
      inExplanationBlock = false;
      sawBlankAfterComplete = false;
      continue;
    }

    const qUnnumM = !qm ? line.match(qUnnumberedLabelRe) : null;
    if (qUnnumM) {
      if (current) blocks.push(current);
      const firstLine = (qUnnumM[1] || '').trim();
      current = { num: String(blocks.length + 1), hasNumber: false, lines: firstLine ? [firstLine] : [] };
      inExplanationBlock = false;
      sawBlankAfterComplete = false;
      continue;
    }

    if (
      current &&
      sawBlankAfterComplete &&
      !looksLikeOptionOnly &&
      !isMetaAnswerOrExp &&
      currentOptCount >= 2 &&
      (!inExplanationBlock || isImmediateUnnumberedQuestionStart(bodyLines, i, qStartRe, optLineOnlyRe, optDetectRe, true))
    ) {
      blocks.push(current);
      current = { num: String(blocks.length + 1), hasNumber: false, lines: [line] };
      inExplanationBlock = false;
      sawBlankAfterComplete = false;
      continue;
    }

    if (
      current &&
      currentOptCount >= 2 &&
      !looksLikeOptionOnly &&
      !isMetaAnswerOrExp &&
      (Array.from(line.matchAll(optDetectRe)).length >= 2 ||
        isImmediateUnnumberedQuestionStart(bodyLines, i, qStartRe, optLineOnlyRe, optDetectRe, false))
    ) {
      blocks.push(current);
      current = { num: String(blocks.length + 1), hasNumber: false, lines: [line] };
      inExplanationBlock = false;
      sawBlankAfterComplete = false;
      continue;
    }

    sawBlankAfterComplete = false;
    if (isExpStart || isAnsAndExpStart) {
      inExplanationBlock = true;
    } else if (isAnsStart) {
      if (
        EXP_INLINE_RE.test(line) ||
        (currentOptCount >= 2 && !hasUpcomingOptionsBeforeBreak(bodyLines, i + 1, qStartRe, optLineOnlyRe, optDetectRe))
      ) {
        inExplanationBlock = true;
      }
    }

    if (current) {
      current.lines.push(line);
    } else {
      current = { num: String(blocks.length + 1), hasNumber: false, lines: [line] };
    }
  }
  if (current) blocks.push(current);

  const parsed: DraftQuestion[] = [];
  const optSplitRe =
    /(?:^|\s|(?<=[।?!,;)\]])|(?<![A-Za-z])(?<=\.)|(?=[(\[]\s*[কখগঘA-Da-d]\s*[)\]]))(?:[•▪▸◆◇○●]\s*)?(?<![A-Za-z]\.)[(\[]?(?:([কখগঘ])\s*[)\]]\s*|([A-Da-d])\s*[)\]]\s*|([কখগঘ])(?:[.\u0964:ঃ]\s*|-\s+)|([A-Da-d])[.:]\s+|([A-D])\.(?![A-Za-z]{1,3}\.)\s*)/g;

  blocks.forEach((blk, idx) => {
    const explanationParts: string[] = [];
    let postAnsCandidate = '';
    let collectingExp = false;
    let explicitAns = '';
    const cleanLines: string[] = [];

    blk.lines.forEach((l) => {
      if (collectingExp) {
        // Keep internal notes/formulas (like `সূত্র: ...` or `Note: ...`) intact inside multi-line explanations
        const standaloneExpM = l.match(
          /^(?:সংক্ষিপ্ত\s*ব্যাখ্যা|সঠিক\s*ব্যাখ্যা|উত্তর\s*ব্যাখ্যা|প্রশ্নের\s*ব্যাখ্যা|বিস্তারিত\s*ব্যাখ্যা|ব্যাখ্যা|ব্যাক্ষা|ব্যখ্যা|ব্যাখা|ব্যাখ্য|সমাধান|Explanations?|Solutions?|Soln?)(?:\s*\([^)]{1,30}\))?\s*(?:[:ঃ\-–—=.]|=>|->)?\s*(.*)$/i
        );
        if (standaloneExpM) {
          const inner = (standaloneExpM[1] || '').trim();
          if (inner) explanationParts.push(inner);
        } else if (!/^[-=_*•·]{3,}$/.test(l)) {
          explanationParts.push(l);
        }
        return;
      }

      const expM = l.match(EXP_LINE_START_RE);
      if (expM) {
        collectingExp = true;
        const body = (expM[1] || expM[2] || '').trim();
        if (body) {
          const isMathFormulaStart = /^[(\[]?[কখগঘA-Da-d]\s*[=+\-*/^<>]/.test(body);
          const rawSolMatch =
            /^(?:সমাধান|Solutions?|Sol)\s*[:ঃ\-–—=.]/i.test(l) && !isMathFormulaStart
              ? body.match(
                  /^(?:Option\s*[(\[]?([কখগঘA-Da-d])[)\]]?|[(\[]([কখগঘA-Da-d])[)\]]|([কখগঘA-D])(?:[.)\]।,:]|\s*$)(?!\s*[A-Z]\.)|([a-d])(?:[)\]]|\s*$))(.*)$/
                )
              : null;
          const solAnsLetter = rawSolMatch ? rawSolMatch[1] || rawSolMatch[2] || rawSolMatch[3] || rawSolMatch[4] : '';
          const solAnsTail = rawSolMatch ? rawSolMatch[5] || '' : '';
          if (rawSolMatch && solAnsLetter) {
            explicitAns = mapOptionLetter(solAnsLetter) || explicitAns;
            const afterAns = solAnsTail.replace(/^[।.,;:\-–—\s]+/, '').trim();
            if (afterAns) {
              const nestedExp = afterAns.match(EXP_LINE_START_RE);
              explanationParts.push(nestedExp ? (nestedExp[1] || nestedExp[2] || '').trim() : afterAns);
            }
          } else {
            explanationParts.push(body);
          }
        }
        return;
      }

      const ansAndExpM = l.match(ANS_AND_EXP_START_RE);
      if (ansAndExpM) {
        let rest = (ansAndExpM[1] || '').trim();
        const inlineExp = rest.match(EXP_INLINE_RE);
        if (inlineExp && inlineExp.index !== undefined) {
          const expTail = trimInlineWrapperSuffix(inlineExp[0], inlineExp[1] || '');
          if (expTail) explanationParts.push(expTail);
          collectingExp = true;
          rest = rest.slice(0, inlineExp.index).trim();
        }
        const strippedOpt = rest.replace(/^\*{1,2}(.+?)\*{1,2}$/, '$1').replace(/^(?:Option|Opt\.?)\s+/i, '').trim();
        const letterM = strippedOpt.match(/^[(\[]?([কখগঘA-Da-d])(?:[.)\]]|\s|[।,;:\-–—]|$)(.*)$/);
        if (letterM) {
          explicitAns = mapOptionLetter(letterM[1]) || explicitAns;
          const afterLetter = (letterM[2] || '').replace(/^[।.,;:\-–—\s]+/, '').trim();
          if (afterLetter) {
            explanationParts.push(afterLetter);
            collectingExp = true;
          }
        } else if (rest) {
          explanationParts.push(rest);
          collectingExp = true;
        }
        return;
      }

      const ansLineM = l.match(ANS_LINE_START_RE);
      if (ansLineM) {
        let rest = (ansLineM[1] || '').trim();
        const inlineExp = rest.match(EXP_INLINE_RE);
        if (inlineExp && inlineExp.index !== undefined) {
          const expTail = trimInlineWrapperSuffix(inlineExp[0], inlineExp[1] || '');
          if (expTail) explanationParts.push(expTail);
          collectingExp = true;
          rest = rest.slice(0, inlineExp.index).trim();
        }
        const strippedOpt = rest.replace(/^\*{1,2}(.+?)\*{1,2}$/, '$1').replace(/^(?:Option|Opt\.?)\s+/i, '').trim();
        const letterM = strippedOpt.match(/^[(\[]?([কখগঘA-Da-d])(?:[.)\]]|\s|[।,;:\-–—]|$)(.*)$/);
        if (letterM) {
          explicitAns = mapOptionLetter(letterM[1]) || explicitAns;
          const postAnsText = (letterM[2] || '').replace(/^[।.,;:\-–—\s]+/, '').trim();
          if (postAnsText && postAnsText.length >= 2 && !/^\(?(?:সঠিক|correct|right|ans(?:wer)?)\)?\.?$/i.test(postAnsText)) {
            postAnsCandidate = postAnsText;
          }
        } else if (rest && !explicitAns) {
          explicitAns = rest;
        }
        if (cleanLines.length >= 2 || Array.from(cleanLines.join(' ').matchAll(optDetectRe)).length >= 2) {
          collectingExp = true;
        }
        return;
      }

      cleanLines.push(l);
    });

    let explanationFromPdf = explanationParts.join('\n').trim();
    if (!explanationFromPdf && blk.hasNumber && answerKeyExpMap[blk.num]) {
      explanationFromPdf = answerKeyExpMap[blk.num];
    }

    // Join lines with `\n` so multi-line questions keep their line structure while still matching options cleanly
    const blockText = cleanLines.join('\n').replace(/[ \t]+/g, ' ').trim();
    const rawMatches = Array.from(blockText.matchAll(optSplitRe));
    const orderedMatches = selectOrderedOptionMatches(rawMatches, blockText);
    const chunkRawBlock = blk.lines.join('\n');

    if (orderedMatches.length >= 2) {
      const firstMatchIdx = orderedMatches[0].match.index ?? 0;
      const qQuestion = blockText.slice(0, firstMatchIdx).trim();
      if (!qQuestion || qQuestion.length < 2) {
        chunkDiagnostics.push({
          index: idx + 1,
          num: blk.num,
          hasNumber: blk.hasNumber,
          rawBlock: chunkRawBlock,
          lineCount: blk.lines.length,
          detectedOptionCount: orderedMatches.length,
          hasAnswerKey: Boolean(explicitAns || answerKeyMap[blk.num]),
          hasExplanation: Boolean(explanationFromPdf),
          status: 'skipped',
          reason: 'অপশন পাওয়া গেলেও প্রশ্নের মূল অংশ (stem) খালি ছিল।',
        });
        return;
      }

      const options = { A: '', B: '', C: '', D: '' };
      for (let i = 0; i < orderedMatches.length; i++) {
        const { match: curMatch, letter } = orderedMatches[i];
        const startIdx = (curMatch.index || 0) + curMatch[0].length;
        const endIdx =
          i + 1 < orderedMatches.length ? (orderedMatches[i + 1].match.index ?? blockText.length) : blockText.length;
        let optVal = blockText.slice(startIdx, endIdx).replace(/\s+/g, ' ').replace(/[|•·]+\s*$/, '').trim();

        const inlineAnsTail = optVal.match(
          /\s+(?:সঠিক\s*)?(?:উত্তর|উঃ|Right\s*Answer|Correct\s*(?:Ans(?:wer)?|Option)|Ans(?:wer)?)(?:\s*(?:ও|এবং|সহ|&|and|with)\s*(?:ব্যাখ্যা|ব্যাক্ষা|ব্যখ্যা|ব্যাখা|সমাধান|Exp(?:lanation)?s?|Sol(?:ution)?s?))?(?:\s*[:ঃ\-–—=]+\s*|\.\s+|\s+(?=(?:Option\s*)?[([]?[কখগঘA-Da-d](?:[.)\]]|\s|$)))(.*)$/i
        );
        if (inlineAnsTail && inlineAnsTail.index !== undefined) {
          let tailStr = (inlineAnsTail[1] || '').trim();
          const nestedExp = tailStr.match(EXP_INLINE_RE);
          if (nestedExp && nestedExp.index !== undefined) {
            const expText = trimInlineWrapperSuffix(nestedExp[0], nestedExp[1] || '');
            if (expText) explanationFromPdf = explanationFromPdf ? `${explanationFromPdf}\n${expText}` : expText;
            tailStr = tailStr.slice(0, nestedExp.index).trim();
          }
          const strippedTail = tailStr.replace(/^\*{1,2}(.+?)\*{1,2}$/, '$1').replace(/^(?:Option|Opt\.?)\s+/i, '').trim();
          const ansLetterM = strippedTail.match(/^[(\[]?([কখগঘA-Da-d])(?:[.)\]]|\s|[।,;:\-–—]|$)(.*)$/);
          if (ansLetterM) {
            explicitAns = mapOptionLetter(ansLetterM[1]) || explicitAns;
            const inlinePostAns = (ansLetterM[2] || '').replace(/^[।.,;:\-–—\s]+/, '').trim();
            if (inlinePostAns && inlinePostAns.length >= 2 && !/^\(?(?:সঠিক|correct|right)\)?\.?$/i.test(inlinePostAns)) {
              postAnsCandidate = postAnsCandidate || inlinePostAns;
            }
          } else if (tailStr && !explicitAns) {
            explicitAns = tailStr;
          }
          optVal = optVal.slice(0, inlineAnsTail.index).replace(/[।|•·]+\s*$/, '').trim();
        }

        const inlineExpOnly = optVal.match(EXP_INLINE_OPT_RE);
        if (inlineExpOnly && inlineExpOnly.index !== undefined) {
          const expText = trimInlineWrapperSuffix(inlineExpOnly[0], inlineExpOnly[1] || '');
          if (expText) explanationFromPdf = explanationFromPdf ? `${explanationFromPdf}\n${expText}` : expText;
          optVal = optVal.slice(0, inlineExpOnly.index).replace(/[|•·]+\s*$/, '').trim();
        }

        if (/[✓✔]|\(সঠিক\)|\[correct\]|^\*\s+|(?:\s+|[\u0980-\u09FF])\*$/i.test(optVal)) {
          explicitAns = letter || explicitAns;
          optVal = optVal
            .replace(/[✓✔]|\(সঠিক\)|\[correct\]/gi, '')
            .replace(/^\*\s+/, '')
            .replace(/(?:\s+|([\u0980-\u09FF]))\*$/, '$1')
            .trim();
        }
        if (letter && !options[letter]) options[letter] = optVal;
      }

      if (!options.A && !options.B) {
        chunkDiagnostics.push({
          index: idx + 1,
          num: blk.num,
          hasNumber: blk.hasNumber,
          rawBlock: chunkRawBlock,
          lineCount: blk.lines.length,
          detectedOptionCount: orderedMatches.length,
          hasAnswerKey: Boolean(explicitAns || answerKeyMap[blk.num]),
          hasExplanation: Boolean(explanationFromPdf),
          status: 'skipped',
          reason: 'অপশন A এবং B উভয়ই খালি পাওয়া গেছে।',
        });
        return;
      }
      (['A', 'B', 'C', 'D'] as OptionKey[]).forEach((k) => {
        if (!options[k]) options[k] = '-';
      });
      options.D = options.D.replace(/^(.+?)\s+(?:পৃষ্ঠা|Page)\s*[-:#]?\s*[0-9০-৯]+\s*$/i, '$1').trim() || '-';

      let resolvedTextAns: OptionKey | '' = '';
      if (explicitAns && !['A', 'B', 'C', 'D'].includes(explicitAns)) {
        const normAns = explicitAns.toLowerCase().replace(/\s+/g, ' ').replace(/[।.,;:]+$/, '').trim();
        (['A', 'B', 'C', 'D'] as OptionKey[]).forEach((k) => {
          const ov = options[k].toLowerCase().replace(/\s+/g, ' ').replace(/[।.,;:]+$/, '').trim();
          if (!resolvedTextAns && ov && (ov === normAns || (normAns.length >= 3 && (ov.includes(normAns) || normAns.includes(ov))))) {
            resolvedTextAns = k;
          }
        });
      }

      const fromTable = answerKeyMap[blk.num] || '';
      const finalAns: OptionKey =
        (['A', 'B', 'C', 'D'].includes(explicitAns) ? (explicitAns as OptionKey) : resolvedTextAns) || fromTable || 'A';

      if (postAnsCandidate) {
        const chosenOptLower = (options[finalAns] || '')
          .toLowerCase()
          .replace(/\s+/g, ' ')
          .replace(/^[(\[]?[কখগঘA-Da-d][.)\]]\s*/, '')
          .replace(/[।.,;:]+$/, '')
          .trim();
        let cleanedCand = postAnsCandidate.trim();
        const candLower = cleanedCand.toLowerCase().replace(/\s+/g, ' ').replace(/[।.,;:]+$/, '').trim();
        if (chosenOptLower && candLower === chosenOptLower) {
          cleanedCand = '';
        } else if (chosenOptLower && candLower.startsWith(chosenOptLower)) {
          cleanedCand = cleanedCand.slice(chosenOptLower.length).replace(/^[।.,;:\-–—\s]+/, '').trim();
        }
        if (cleanedCand && cleanedCand.length >= 2) {
          explanationFromPdf = explanationFromPdf ? `${cleanedCand}\n${explanationFromPdf}` : cleanedCand;
        }
      }

      const needsVerify = !(['A', 'B', 'C', 'D'].includes(explicitAns) || resolvedTextAns || fromTable);
      const rawQClean = stripExternalPlatformText(normalizeUnicodeBengali(qQuestion).replace(/[ \t]{2,}/g, ' ').trim());
      const qClean = stripLeadingQuestionNumber(rawQClean) || rawQClean;
      const optsClean = {
        A: stripExternalPlatformText(normalizeUnicodeBengali(options.A).replace(/[ \t]{2,}/g, ' ').trim()) || '-',
        B: stripExternalPlatformText(normalizeUnicodeBengali(options.B).replace(/[ \t]{2,}/g, ' ').trim()) || '-',
        C: stripExternalPlatformText(normalizeUnicodeBengali(options.C).replace(/[ \t]{2,}/g, ' ').trim()) || '-',
        D: stripExternalPlatformText(normalizeUnicodeBengali(options.D).replace(/[ \t]{2,}/g, ' ').trim()) || '-',
      };
      const expClean = stripExternalPlatformText(
        normalizeUnicodeBengali(explanationFromPdf)
          .split('\n')
          .map((el) => el.replace(/[ \t]{2,}/g, ' ').trim())
          .filter(Boolean)
          .join('\n')
          .trim(),
        { stripExternalImgTokens: true }
      );
      const safeExamTitle = sanitizeTitleOrSource(cleanExamTitle, 'চাকরি পরীক্ষার প্রশ্নপত্র') || 'চাকরি পরীক্ষার প্রশ্নপত্র';
      const autoExp = normalizeUnicodeBengali(
        expClean || buildAutoExplanation({ question: qClean, options: optsClean, correctAnswer: finalAns }, safeExamTitle)
      );

      const mappedIdx = parsed.length;
      parsed.push({
        id: `q-pdf-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
        segmentId: '',
        question: qClean,
        options: optsClean,
        correctAnswer: finalAns,
        explanation: expClean,
        autoExplanation: autoExp,
        showExp: Boolean(expClean),
        sourceName: safeExamTitle,
        googleSearchUrl: makeGoogleVerifyUrl(qClean, optsClean),
        sourceUrl: makeGoogleVerifyUrl(qClean, optsClean),
        needsVerify,
        publicationStatus: 'published',
      });
      chunkDiagnostics.push({
        index: idx + 1,
        num: blk.num,
        hasNumber: blk.hasNumber,
        rawBlock: chunkRawBlock,
        lineCount: blk.lines.length,
        detectedOptionCount: orderedMatches.length,
        hasAnswerKey: !needsVerify,
        hasExplanation: Boolean(expClean),
        status: 'mapped',
        reason: needsVerify
          ? `${orderedMatches.length}টি অপশন ম্যাপ হয়েছে (সঠিক উত্তর টেক্সটে পাওয়া যায়নি)`
          : `${orderedMatches.length}টি অপশন ও উত্তর (${finalAns}) সফলভাবে ম্যাপ হয়েছে`,
        mappedQuestionIndex: mappedIdx,
      });
      return;
    }

    const spacedOpts = cleanLines.length === 2 ? cleanLines[1].split(/\s{3,}/).map((s) => s.trim()).filter(Boolean) : [];
    if (
      (cleanLines.length >= 5 && (blk.hasNumber || /[?।:_=…]$|___/.test(cleanLines[0]))) ||
      (spacedOpts.length >= 3 && spacedOpts.length <= 4 && cleanLines[0].length >= 5)
    ) {
      const rawFirstQ = normalizeUnicodeBengali(cleanLines[0]).replace(/[ \t]{2,}/g, ' ').trim();
      const qClean = stripLeadingQuestionNumber(rawFirstQ) || rawFirstQ;
      const rawOptArr = cleanLines.length >= 5 ? cleanLines.slice(cleanLines.length - 4) : spacedOpts;
      const numOptPrefixRe = /^[(\[]?[1-4১-৪][.)\]\u0964]\s*/;
      const allNumberedOpts = rawOptArr.length === 4 && rawOptArr.every((o) => numOptPrefixRe.test(o));
      const stemExtra = cleanLines.length > 5 && !allNumberedOpts ? [] : cleanLines.slice(1, cleanLines.length - 4);
      const fullQClean = stripExternalPlatformText(
        stemExtra.length
          ? `${qClean}\n${normalizeUnicodeBengali(stemExtra.join('\n')).replace(/[ \t]{2,}/g, ' ').trim()}`
          : qClean
      ) || qClean;
      const optArr = (cleanLines.length >= 5 && !allNumberedOpts ? cleanLines.slice(1, 5) : rawOptArr).map((o) =>
        allNumberedOpts ? o.replace(numOptPrefixRe, '').trim() : o
      );
      const optsClean = {
        A: stripExternalPlatformText(normalizeUnicodeBengali(optArr[0] || '-').replace(/[ \t]{2,}/g, ' ').trim()) || '-',
        B: stripExternalPlatformText(normalizeUnicodeBengali(optArr[1] || '-').replace(/[ \t]{2,}/g, ' ').trim()) || '-',
        C: stripExternalPlatformText(normalizeUnicodeBengali(optArr[2] || '-').replace(/[ \t]{2,}/g, ' ').trim()) || '-',
        D: stripExternalPlatformText(normalizeUnicodeBengali(optArr[3] || '-').replace(/[ \t]{2,}/g, ' ').trim()) || '-',
      };
      const numericMap: Record<string, OptionKey> = { '1': 'A', '১': 'A', '2': 'B', '২': 'B', '3': 'C', '৩': 'C', '4': 'D', '৪': 'D' };
      const mappedExplicit =
        (['A', 'B', 'C', 'D'].includes(explicitAns) ? (explicitAns as OptionKey) : '') ||
        (allNumberedOpts && numericMap[explicitAns.trim()] ? numericMap[explicitAns.trim()] : '');
      const finalAns: OptionKey = mappedExplicit || answerKeyMap[blk.num] || 'A';
      const expClean = stripExternalPlatformText(
        normalizeUnicodeBengali(explanationFromPdf)
          .split('\n')
          .map((el) => el.replace(/[ \t]{2,}/g, ' ').trim())
          .filter(Boolean)
          .join('\n')
          .trim(),
        { stripExternalImgTokens: true }
      );
      const safeExamTitle = sanitizeTitleOrSource(cleanExamTitle, 'চাকরি পরীক্ষার প্রশ্নপত্র') || 'চাকরি পরীক্ষার প্রশ্নপত্র';
      const autoExp = normalizeUnicodeBengali(
        expClean || buildAutoExplanation({ question: fullQClean, options: optsClean, correctAnswer: finalAns }, safeExamTitle)
      );

      const mappedIdx = parsed.length;
      const needsVerify = !(mappedExplicit || answerKeyMap[blk.num]);
      parsed.push({
        id: `q-pdf-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
        segmentId: '',
        question: fullQClean,
        options: optsClean,
        correctAnswer: finalAns,
        explanation: expClean,
        autoExplanation: autoExp,
        showExp: Boolean(expClean),
        sourceName: safeExamTitle,
        googleSearchUrl: makeGoogleVerifyUrl(fullQClean, optsClean),
        sourceUrl: makeGoogleVerifyUrl(fullQClean, optsClean),
        needsVerify,
        publicationStatus: 'published',
      });
      chunkDiagnostics.push({
        index: idx + 1,
        num: blk.num,
        hasNumber: blk.hasNumber,
        rawBlock: chunkRawBlock,
        lineCount: blk.lines.length,
        detectedOptionCount: optArr.length,
        hasAnswerKey: !needsVerify,
        hasExplanation: Boolean(expClean),
        status: 'mapped_fallback',
        reason: spacedOpts.length >= 3 ? 'স্পেসড/ট্যাব অপশন লেআউট থেকে ম্যাপ হয়েছে' : '৪-লাইনের অপশন লেআউট থেকে ম্যাপ হয়েছে',
        mappedQuestionIndex: mappedIdx,
      });
    } else {
      chunkDiagnostics.push({
        index: idx + 1,
        num: blk.num,
        hasNumber: blk.hasNumber,
        rawBlock: chunkRawBlock,
        lineCount: blk.lines.length,
        detectedOptionCount: orderedMatches.length,
        hasAnswerKey: Boolean(explicitAns || answerKeyMap[blk.num]),
        hasExplanation: Boolean(explanationFromPdf),
        status: 'skipped',
        reason:
          orderedMatches.length === 0
            ? 'অপশন লেবেল (ক/খ/গ/ঘ বা A/B/C/D) পাওয়া যায়নি (হেডার, নির্দেশনা বা ভাঙা টেক্সট হতে পারে)।'
            : `মাত্র ${orderedMatches.length}টি অপশন শনাক্ত হয়েছে (ম্যাপ করার জন্য কমপক্ষে ২টি অপশন প্রয়োজন)।`,
      });
    }
  });

  return {
    drafts: parsed,
    normalizedText: cleanRaw,
    answerKeyMap,
    chunks: chunkDiagnostics,
    preprocessingStats: preprocessed.stats,
  };
}

export function splitBulkPapers(rawText: string, fallbackName: string, segments: ExamSegment[]): BulkPaper[] {
  const preNorm = preprocessPdfTextForAi(
    normalizeBengaliPdfText(String(rawText || ''), { isPasted: true }),
    { separateQuestions: false }
  ).normalizedText;
  const lines = preNorm
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => cleanPasteLine(l))
    .filter(Boolean);
  if (!lines.length) return [];

  const chunks: string[][] = [];
  let currentLines: string[] = [];
  let lastQNum = 0;
  let sawAnswerKey = false;
  let linesSinceSplit = 0;
  let recentHeaderBeforeQ = false;

  const qNumRe = /^(?:(?:প্রশ্ন|Question|Q)\s*[-:#.]?\s*)?[(\[]?([0-9০-৯]{1,4})[.)\]\u0964]+(?:\s+.+|\s*)$/i;
  const optLineRe =
    /^[(\[]?(?:[কখগঘ]\s*(?:[)\]]\s*|[.\u0964:ঃ]\s*|-\s+)|[A-Da-d]\s*[)\]]\s*|[A-D]\.(?![A-Za-z]{1,3}\.)\s*|[A-Da-d][.:]\s+)/;
  const ansOrExpRe = new RegExp(
    `^(?:উত্তর|সঠিক\\s*উত্তর|উঃ|Ans(?:wer)?|Correct|${EXP_KEYWORDS_SRC})\\s*[:ঃ\\-–—=]`,
    'i'
  );
  const ansTableHeaderRe = /^(?:উত্তরমালা|সঠিক\s*উত্তরমালা|উত্তরপত্র|Answer\s*Keys?|Answers)\s*[:ঃ\-]?(?:\s*$|\s+[0-9০-৯])/i;
  const hardDividerRe = /^[-=_*]{4,}$/;
  const explicitPaperStartRe =
    /^(?:প্রশ্নপত্র|মডেল\s*টেস্ট|Question\s*Paper|Model\s*Test|Paper|Set|সেট)\s*[-:#–]?\s*[0-9০-৯A-Za-zকখগঘ]+/i;
  const subjectSectionOnlyRe =
    /^(?:[-=*\s]*)(?:বাংলা|ইংরেজি|গণিত|সাধারণ\s*জ্ঞান|সাধারণ\s*বিজ্ঞান|কম্পিউটার|মানসিক\s*দক্ষতা|আন্তর্জাতিক\s*বিষয়াবলি|বাংলাদেশ\s*বিষয়াবলি|Section|Part)\s*(?:অংশ|বিভাগ|Subject|Module)?(?:\s*\([^)]{1,30}\))?(?:\s*[:\-–—]?\s*[0-9০-৯A-Za-z]{0,5})?[-=*\s]*$/i;
  const examHeadingRe =
    /(?:বিসিএস|\bbcs\b|প্রাথমিক\s*শিক্ষক|প্রাইমারি|primary\s*(?:teacher|assistant)|নিবন্ধন|\bntrca\b|মডেল\s*টেস্ট|model\s*test|প্রশ্নপত্র|question\s*paper|সেট\s*[-:#–]?\s*[কখগঘA-D0-9০-৯]|ব্যাংক|bank\s*exam|পুলিশ|সাব[- ]?ইন্সপেক্টর|অডিটর|মন্ত্রণালয়|অধিদপ্তর|পিএসসি|\bpsc\b|প্রিলিমিনারি|preliminary|নিয়োগ\s*পরীক্ষা|চাকরি\s*পরীক্ষা)/i;
  const metaHeaderRe =
    /^(?:সময়|সময়|পূর্ণমান|মানব[ন্টণ্ট]ন|Time|Duration|Total\s*Marks|Full\s*Marks)\s*[:ঃ\-=]/i;

  const optDetectBulkRe =
    /(?:^|\s)[(\[]?(?:[কখগঘ]\s*[)\]]|[A-Da-d]\s*[)\]])\s*|(?:^|\s)[(\[]?(?:[কখগঘ](?:[.\u0964:ঃ]\s*|-\s+)|[A-Da-d][.:]\s+|[A-D]\.(?![A-Za-z]{1,3}\.)\s*)/g;

  const hasUpcomingMcqQuestion = (startIdx: number): boolean => {
    for (let k = startIdx; k < Math.min(lines.length, startIdx + 10); k++) {
      const cand = lines[k];
      if (!optLineRe.test(cand) && qNumRe.test(cand)) {
        return hasUpcomingOptionsBeforeBreak(lines, k + 1, qNumRe, optLineRe, optDetectBulkRe, true);
      }
      if (Array.from(cand.matchAll(optDetectBulkRe)).length >= 2) return true;
    }
    return false;
  };

  const pullHeaderCarry = (): string[] => {
    const headerCarry: string[] = [];
    while (currentLines.length > 0 && headerCarry.length < 6) {
      const tail = currentLines[currentLines.length - 1];
      const tailIsKeyRow = /^[(\[]?[0-9০-৯]{1,4}\s*[.):\-\u0964]+\s*[(\[]?[কখগঘA-Da-d][)\]]?/.test(tail);
      if (
        optLineRe.test(tail) ||
        qNumRe.test(tail) ||
        ansOrExpRe.test(tail) ||
        ansTableHeaderRe.test(tail) ||
        tailIsKeyRow ||
        hardDividerRe.test(tail)
      ) {
        break;
      }
      const popped = currentLines.pop();
      if (popped) headerCarry.unshift(popped);
    }
    return headerCarry;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    linesSinceSplit++;

    if (ansTableHeaderRe.test(line)) {
      sawAnswerKey = true;
      currentLines.push(line);
      continue;
    }

    const isOpt = optLineRe.test(line);
    const isAnsExp = ansOrExpRe.test(line);
    const qm = !isOpt && !isAnsExp ? line.match(qNumRe) : null;

    if (hardDividerRe.test(line) && currentLines.length >= 3 && (lastQNum >= 1 || sawAnswerKey)) {
      chunks.push(currentLines);
      currentLines = [];
      lastQNum = 0;
      sawAnswerKey = false;
      linesSinceSplit = 0;
      recentHeaderBeforeQ = false;
      continue;
    }

    const isNamedHeading =
      !isOpt &&
      !isAnsExp &&
      !qm &&
      !subjectSectionOnlyRe.test(line) &&
      line.length >= 4 &&
      line.length <= 120 &&
      (explicitPaperStartRe.test(line) || examHeadingRe.test(line));

    if (isNamedHeading && currentLines.length >= 3 && lastQNum >= 1 && linesSinceSplit >= 3 && hasUpcomingMcqQuestion(i + 1)) {
      chunks.push(currentLines);
      currentLines = [line];
      lastQNum = 0;
      sawAnswerKey = false;
      linesSinceSplit = 0;
      recentHeaderBeforeQ = true;
      continue;
    }

    if (metaHeaderRe.test(line) && currentLines.length >= 6 && lastQNum >= 5 && linesSinceSplit >= 6 && hasUpcomingMcqQuestion(i + 1)) {
      const carry = pullHeaderCarry();
      if (currentLines.length > 0) chunks.push(currentLines);
      currentLines = carry.concat([line]);
      lastQNum = 0;
      sawAnswerKey = false;
      linesSinceSplit = 0;
      recentHeaderBeforeQ = true;
      continue;
    }

    if (isNamedHeading) {
      recentHeaderBeforeQ = true;
    }

    if (qm) {
      const qNum = parseInt(toEnglishDigits(qm[1]), 10);
      const upcomingLooksLikeMcq = hasUpcomingOptionsBeforeBreak(lines, i + 1, qNumRe, optLineRe, optDetectBulkRe, true);
      const currentHasOptions = currentLines.some((l) => optLineRe.test(l) || Array.from(l.matchAll(optDetectBulkRe)).length >= 2);
      const isNumberReset = qNum === 1 && ((lastQNum >= 1 && currentHasOptions) || sawAnswerKey);
      const isSharpBackwardJump = lastQNum >= 8 && qNum <= 3 && (sawAnswerKey || recentHeaderBeforeQ);

      if ((isNumberReset || isSharpBackwardJump) && currentLines.length >= 3 && upcomingLooksLikeMcq) {
        const headerCarry = pullHeaderCarry();
        if (currentLines.length > 0) chunks.push(currentLines);
        currentLines = headerCarry.concat([line]);
        lastQNum = qNum;
        sawAnswerKey = false;
        linesSinceSplit = 0;
        recentHeaderBeforeQ = false;
        continue;
      }
      if (upcomingLooksLikeMcq || qNum === lastQNum + 1) {
        lastQNum = qNum;
        recentHeaderBeforeQ = false;
      }
    }

    currentLines.push(line);
  }
  if (currentLines.length > 0) chunks.push(currentLines);

  const papers: BulkPaper[] = [];
  const usedTitles = new Map<string, number>();

  chunks.forEach((chunkLines, idx) => {
    const chunkText = chunkLines.join('\n');
    const baseFallback = `${fallbackName || 'প্রশ্নপত্র'}${chunks.length > 1 ? ` - ${idx + 1}` : ''}`;
    const metaPre = detectExamMetadata(chunkText, baseFallback, 0, segments);
    const qs = parseMcqsLocally(chunkText, metaPre.examName).map((q) => ({
      ...q,
      question: stripLeadingQuestionNumber(q.question) || q.question,
    }));
    if (qs.length > 0) {
      const meta = detectExamMetadata(chunkText, metaPre.examName, qs.length, segments);
      const seenCount = usedTitles.get(meta.examName) || 0;
      usedTitles.set(meta.examName, seenCount + 1);
      const uniqueTitle = seenCount > 0 ? `${meta.examName} (${seenCount + 1})` : meta.examName;
      const cleanQs = qs.map((q) => ({ ...q, sourceName: uniqueTitle }));
      papers.push({
        id: `bp-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
        ...meta,
        examName: uniqueTitle,
        questions: cleanQs,
        includeExp: cleanQs.some((q) => Boolean((q.explanation || '').trim())),
        published: false,
        expanded: chunks.length <= 8 || idx === 0,
        publishStatus: 'live',
      });
    }
  });
  return papers;
}

export function groupDraftsIntoBulkPapers(
  drafts: DraftQuestion[],
  fallbackName: string,
  segments: ExamSegment[],
  synthesizedText = ''
): BulkPaper[] {
  const cleanDrafts = drafts.map((d) => ({
    ...d,
    question: stripLeadingQuestionNumber(d.question) || d.question,
  }));
  if (!cleanDrafts.length) return [];

  const groups: Array<{ title: string; items: DraftQuestion[] }> = [];
  const normKey = (s: string) =>
    normalizeUnicodeBengali(String(s || ''))
      .toLowerCase()
      .replace(/[\s\-_.:]+/g, ' ')
      .trim();

  cleanDrafts.forEach((d) => {
    const rawT = normalizeUnicodeBengali(String(d.sourceName || fallbackName || 'প্রশ্নপত্র')).trim();
    const t = sanitizeTitleOrSource(rawT, sanitizeTitleOrSource(fallbackName, 'প্রশ্নপত্র') || 'প্রশ্নপত্র');
    const k = normKey(t);
    const prev = groups[groups.length - 1];
    if (!prev || (k && normKey(prev.title) !== k)) {
      groups.push({ title: t, items: [d] });
    } else {
      prev.items.push(d);
    }
  });

  // If AI tagged everything under 1 flat title despite synthesizedText clearly containing multiple papers,
  // use splitBulkPapers ONLY when it preserves at least 85% of extracted questions.
  if (groups.length <= 1 && synthesizedText.trim()) {
    const splitAlt = splitBulkPapers(synthesizedText, fallbackName, segments);
    const splitTotal = splitAlt.reduce((acc, p) => acc + p.questions.length, 0);
    if (splitAlt.length >= 2 && splitTotal >= Math.floor(cleanDrafts.length * 0.85)) {
      return splitAlt;
    }
  }

  const usedTitles = new Map<string, number>();
  return groups.map((g, idx) => {
    const sampleText = [
      g.title,
      ...g.items.slice(0, 10).map((q) => `${q.question} ${q.options.A} ${q.options.B}`),
    ].join('\n');
    const meta = detectExamMetadata(sampleText, g.title || fallbackName || `প্রশ্নপত্র - ${idx + 1}`, g.items.length, segments);
    const finalBaseTitle = g.title || meta.examName;
    const seenCount = usedTitles.get(finalBaseTitle) || 0;
    usedTitles.set(finalBaseTitle, seenCount + 1);
    const uniqueTitle = seenCount > 0 ? `${finalBaseTitle} (${seenCount + 1})` : finalBaseTitle;
    const itemsClean = g.items.map((q) => ({
      ...q,
      question: stripLeadingQuestionNumber(q.question) || q.question,
      sourceName: uniqueTitle,
      segmentId: meta.segmentId,
    }));
    return {
      id: `bp-ai-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
      ...meta,
      examName: uniqueTitle,
      totalMarks: itemsClean.length || meta.totalMarks,
      marksDistribution: `মোট নম্বর: ${itemsClean.length || meta.totalMarks}`,
      questions: itemsClean,
      includeExp: itemsClean.some((q) => Boolean((q.explanation || '').trim())),
      published: false,
      expanded: groups.length <= 8 || idx === 0,
      publishStatus: 'live',
    };
  });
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

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function splitRawTextForAiChunks(text: string, maxChunkChars = 4200): string[] {
  const clean = preprocessPdfTextForAi(normalizeBengaliPdfText(String(text || ''), { isPasted: true })).normalizedText.trim();
  if (!clean || clean.length <= maxChunkChars) return clean ? [clean] : [];

  const lines = clean.split(/\r?\n/);
  const qStartBoundaryRe = /^(?:\*{0,2}(?:প্রশ্ন|Question|Q)\s*[-:#.]?\s*)?[(\[]?[0-9০-৯]{1,4}[.)\]\u0964]+\s+/i;
  const chunks: string[] = [];
  let buf: string[] = [];
  let bufLen = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const nextLen = bufLen + line.length + 1;
    const isGoodBreak = qStartBoundaryRe.test(line.trim()) || (!line.trim() && bufLen > maxChunkChars * 0.65);

    if (buf.length > 0 && nextLen > maxChunkChars && isGoodBreak) {
      chunks.push(buf.join('\n').trim());
      buf = [];
      bufLen = 0;
    } else if (buf.length > 0 && nextLen > maxChunkChars * 1.35) {
      chunks.push(buf.join('\n').trim());
      buf = [];
      bufLen = 0;
    }
    buf.push(line);
    bufLen += line.length + 1;
  }
  if (buf.length > 0) {
    const tail = buf.join('\n').trim();
    if (tail) chunks.push(tail);
  }
  return chunks;
}

function deduplicateDraftQuestions(drafts: DraftQuestion[], perPaper = false): DraftQuestion[] {
  const seen = new Set<string>();
  const unique: DraftQuestion[] = [];
  for (const d of drafts) {
    const paperScope = perPaper ? `${(d.sourceName || '').trim().toLowerCase()}||` : '';
    const sig = `${paperScope}${d.question.replace(/\s+/g, ' ').trim().toLowerCase()}||${d.options.A.trim().toLowerCase()}`;
    if (!seen.has(sig)) {
      seen.add(sig);
      unique.push(d);
    }
  }
  return unique;
}

async function extractPdfViaPageImagesAi(
  file: File,
  examNameHint: string,
  segments: ExamSegment[],
  onProgress?: (msg: string) => void,
  onDiagnostic?: (batch: AiBatchDiagnostic) => void,
  bulkMode = false
): Promise<{
  drafts: DraftQuestion[];
  meta: PaperMeta;
  rawText: string;
  papers?: BulkPaper[];
}> {
  const buf = await file.arrayBuffer();
  const pdf = await openPdfDocument(buf);
  const allDrafts: DraftQuestion[] = [];
  const rawTranscripts: string[] = [];
  let detectedTitle = '';
  let currentPaperTitle = '';
  let detectedDuration = 0;
  let detectedNegative: number | undefined;
  const pagesPerBatch = bulkMode ? 1 : 3;

  for (let startPage = 1; startPage <= pdf.numPages; startPage += pagesPerBatch) {
    const endPage = Math.min(pdf.numPages, startPage + pagesPerBatch - 1);
    const batchLabel =
      pagesPerBatch === 1 ? `পৃষ্ঠা ${startPage} (JPEG)` : `পৃষ্ঠা ${startPage}–${endPage} (JPEG ব্যাচ)`;
    onProgress?.(
      bulkMode
        ? `বাল্ক AI PDF রিডিং: পৃষ্ঠা ${startPage}/${pdf.numPages} (${allDrafts.length}টি প্রশ্ন)...`
        : `AI PDF রিডিং: পৃষ্ঠা ${startPage}–${endPage} / ${pdf.numPages}...`
    );

    const images: Array<{ mimeType: string; data: string }> = [];
    for (let p = startPage; p <= endPage; p++) {
      const page = await pdf.getPage(p);
      const vp1 = page.getViewport({ scale: 1.0 });
      const scale = Math.min(2.2, Math.max(1.35, 1450 / Math.max(400, vp1.width)));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas } as never).promise;
      }
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
      if (b64) images.push({ mimeType: 'image/jpeg', data: b64 });
      canvas.width = 0;
      canvas.height = 0;
    }

    if (!images.length) continue;

    const t0 = Date.now();
    const resp = await fetch('/api/ai/extract-mcqs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        examName: examNameHint || currentPaperTitle || detectedTitle || '',
        mode: bulkMode ? 'bulk' : 'single',
        previousPaperTitle: currentPaperTitle || undefined,
        images,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const errMsg = data.error || `AI Extraction Error HTTP ${resp.status}`;
      onDiagnostic?.({
        batchLabel,
        mode: 'page_images',
        status: 'error',
        durationMs: Date.now() - t0,
        questionsReturned: 0,
        error: errMsg,
      });
      if (allDrafts.length > 0) break;
      throw new Error(errMsg);
    }
    if (!detectedTitle && data.examName) {
      detectedTitle = normalizeUnicodeBengali(String(data.examName)).trim();
    }
    if (!detectedDuration && data.durationMinutes) {
      detectedDuration = Number(data.durationMinutes);
    }
    if (detectedNegative === undefined && data.negativeMark !== undefined && !isNaN(Number(data.negativeMark))) {
      detectedNegative = Number(data.negativeMark);
    }
    const rawQuestions = Array.isArray(data.questions) ? data.questions : [];
    const fallbackBatchTitle = currentPaperTitle || examNameHint || detectedTitle || 'চাকরি পরীক্ষার প্রশ্নপত্র';
    const batchDrafts = mapAiQuestionsToDrafts(rawQuestions, fallbackBatchTitle, allDrafts.length);
    if (batchDrafts.length > 0) {
      const lastBatchTitle = batchDrafts[batchDrafts.length - 1].sourceName;
      if (lastBatchTitle) currentPaperTitle = lastBatchTitle;
    }
    onDiagnostic?.({
      batchLabel,
      mode: 'page_images',
      status: 'success',
      durationMs: Number(data.durationMs) || Date.now() - t0,
      modelUsed: data.modelUsed ? String(data.modelUsed) : undefined,
      questionsReturned: batchDrafts.length,
    });
    allDrafts.push(...batchDrafts);
    const transcriptPart = String(data.synthesizedAiText || data.rawText || '').trim();
    if (transcriptPart) rawTranscripts.push(transcriptPart);
  }

  const deduped = deduplicateDraftQuestions(allDrafts, bulkMode);
  const cleanExamTitle = normalizeUnicodeBengali(String(examNameHint || detectedTitle || 'চাকরি পরীক্ষার প্রশ্নপত্র')).trim();
  const rawText = normalizeBengaliPdfText(rawTranscripts.join('\n\n'), { isPasted: true }).trim();
  const detectedMeta = detectExamMetadata(rawText || cleanExamTitle, cleanExamTitle, deduped.length, segments);
  const papers = bulkMode ? groupDraftsIntoBulkPapers(deduped, cleanExamTitle, segments, rawText) : undefined;

  return {
    drafts: deduped,
    rawText,
    papers,
    meta: {
      ...detectedMeta,
      examName: cleanExamTitle,
      durationMinutes: detectedDuration || detectedMeta.durationMinutes || Math.max(5, deduped.length),
      negativeMark: detectedNegative !== undefined ? detectedNegative : detectedMeta.negativeMark,
      totalMarks: deduped.length || detectedMeta.totalMarks,
      marksDistribution: `মোট নম্বর: ${deduped.length || detectedMeta.totalMarks}`,
    },
  };
}

export async function requestAiExtractMcqs(
  opts: {
    file?: File;
    text?: string;
    examName?: string;
    segments: ExamSegment[];
    bulkMode?: boolean;
    onProgress?: (msg: string) => void;
    onDiagnostic?: (batch: AiBatchDiagnostic) => void;
  }
): Promise<{
  drafts: DraftQuestion[];
  meta: PaperMeta;
  rawText: string;
  papers?: BulkPaper[];
}> {
  const isBulk = Boolean(opts.bulkMode);
  if (opts.file) {
    const isPdf = /\.pdf$/i.test(opts.file.name) || opts.file.type === 'application/pdf';
    if (isPdf) {
      let pageCount = 0;
      try {
        const probePdf = await openPdfDocument(await opts.file.arrayBuffer());
        pageCount = probePdf.numPages;
      } catch {
        pageCount = 0;
      }

      // In bulk mode with >= 2 pages, always extract page-by-page so multi-paper PDFs aren't sampled or truncated.
      // In single mode, > 4 pages or > 3.5MB uses 3-page image batches.
      const usePageImages = isBulk ? pageCount >= 2 || opts.file.size > 2.5 * 1024 * 1024 : pageCount > 4 || opts.file.size > 3.5 * 1024 * 1024;
      if (usePageImages) {
        return extractPdfViaPageImagesAi(
          opts.file,
          opts.examName || '',
          opts.segments,
          opts.onProgress,
          opts.onDiagnostic,
          isBulk
        );
      }
    } else if (opts.file.size > 10 * 1024 * 1024) {
      throw new Error('ছবির সাইজ ১০MB-এর বেশি হওয়ায় পড়া যাচ্ছে না।');
    }

    const t0 = Date.now();
    try {
      const buf = await opts.file.arrayBuffer();
      const payload = {
        examName: opts.examName || '',
        mode: isBulk ? 'bulk' : 'single',
        fileBase64: arrayBufferToBase64(buf),
        mimeType: opts.file.type || (isPdf ? 'application/pdf' : 'image/png'),
      };
      const resp = await fetch('/api/ai/extract-mcqs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data.error || `AI Extraction Error HTTP ${resp.status}`);
      }
      const cleanExamTitle = normalizeUnicodeBengali(String(data.examName || opts.examName || 'চাকরি পরীক্ষার প্রশ্নপত্র')).trim();
      const rawQuestions = Array.isArray(data.questions) ? data.questions : [];
      const drafts = mapAiQuestionsToDrafts(rawQuestions, cleanExamTitle, 0);
      opts.onDiagnostic?.({
        batchLabel: isPdf ? 'সরাসরি বাইনারি PDF' : 'সরাসরি ইমেজ আপলোড',
        mode: 'pdf_binary',
        status: 'success',
        durationMs: Number(data.durationMs) || Date.now() - t0,
        modelUsed: data.modelUsed ? String(data.modelUsed) : undefined,
        questionsReturned: drafts.length,
      });
      if (isPdf && drafts.length === 0) {
        return extractPdfViaPageImagesAi(
          opts.file,
          opts.examName || '',
          opts.segments,
          opts.onProgress,
          opts.onDiagnostic,
          isBulk
        );
      }
      const rawText = normalizeBengaliPdfText(String(data.synthesizedAiText || data.rawText || ''), { isPasted: true }).trim();
      const detectedMeta = detectExamMetadata(rawText || cleanExamTitle, cleanExamTitle, drafts.length, opts.segments);
      const papers = isBulk ? groupDraftsIntoBulkPapers(drafts, cleanExamTitle, opts.segments, rawText) : undefined;
      return {
        drafts,
        rawText,
        papers,
        meta: {
          ...detectedMeta,
          examName: cleanExamTitle,
          durationMinutes: Number(data.durationMinutes) || detectedMeta.durationMinutes || Math.max(5, drafts.length),
          negativeMark: !isNaN(Number(data.negativeMark)) ? Number(data.negativeMark) : detectedMeta.negativeMark,
          totalMarks: drafts.length || detectedMeta.totalMarks,
          marksDistribution: `মোট নম্বর: ${drafts.length || detectedMeta.totalMarks}`,
        },
      };
    } catch (directErr) {
      opts.onDiagnostic?.({
        batchLabel: isPdf ? 'সরাসরি বাইনারি PDF (ফলব্যাক হচ্ছে)' : 'সরাসরি ইমেজ আপলোড',
        mode: 'pdf_binary',
        status: 'error',
        durationMs: Date.now() - t0,
        questionsReturned: 0,
        error: directErr instanceof Error ? directErr.message : 'Direct AI call failed',
      });
      if (isPdf) {
        return extractPdfViaPageImagesAi(
          opts.file,
          opts.examName || '',
          opts.segments,
          opts.onProgress,
          opts.onDiagnostic,
          isBulk
        );
      }
      throw directErr;
    }
  }

  const preprocessedForAi = preprocessPdfTextForAi(
    normalizeBengaliPdfText(String(opts.text || ''), { isPasted: true })
  );
  const textChunks = splitRawTextForAiChunks(preprocessedForAi.normalizedText, isBulk ? 3200 : 4200);
  const allDrafts: DraftQuestion[] = [];
  const synthParts: string[] = [];
  let detectedTitle = '';
  let currentPaperTitle = '';
  let detectedDuration = 0;
  let detectedNegative: number | undefined;

  for (let c = 0; c < textChunks.length; c++) {
    const batchLabel = `টেক্সট চাঙ্ক ${c + 1}/${textChunks.length} (${textChunks[c].length} অক্ষর)`;
    if (textChunks.length > 1) {
      opts.onProgress?.(`AI স্মার্ট এক্সট্র্যাক্ট: ব্যাচ ${c + 1}/${textChunks.length} (${allDrafts.length} টি প্রশ্ন)...`);
    }
    const t0 = Date.now();
    const resp = await fetch('/api/ai/extract-mcqs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        examName: opts.examName || currentPaperTitle || detectedTitle || '',
        mode: isBulk ? 'bulk' : 'single',
        previousPaperTitle: currentPaperTitle || undefined,
        text: textChunks[c],
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const errMsg = data.error || `AI Extraction Error HTTP ${resp.status}`;
      opts.onDiagnostic?.({
        batchLabel,
        mode: 'text',
        status: 'error',
        durationMs: Date.now() - t0,
        questionsReturned: 0,
        error: errMsg,
      });
      throw new Error(errMsg);
    }
    if (!detectedTitle && data.examName) {
      detectedTitle = normalizeUnicodeBengali(String(data.examName)).trim();
    }
    if (!detectedDuration && data.durationMinutes) {
      detectedDuration = Number(data.durationMinutes);
    }
    if (detectedNegative === undefined && data.negativeMark !== undefined && !isNaN(Number(data.negativeMark))) {
      detectedNegative = Number(data.negativeMark);
    }
    const rawQuestions = Array.isArray(data.questions) ? data.questions : [];
    const batchDrafts = mapAiQuestionsToDrafts(
      rawQuestions,
      currentPaperTitle || detectedTitle || opts.examName || 'চাকরি পরীক্ষার প্রশ্নপত্র',
      allDrafts.length
    );
    if (batchDrafts.length > 0) {
      const lastBatchTitle = batchDrafts[batchDrafts.length - 1].sourceName;
      if (lastBatchTitle) currentPaperTitle = lastBatchTitle;
    }
    if (data.synthesizedAiText) {
      synthParts.push(String(data.synthesizedAiText));
    }
    opts.onDiagnostic?.({
      batchLabel,
      mode: 'text',
      status: 'success',
      durationMs: Number(data.durationMs) || Date.now() - t0,
      modelUsed: data.modelUsed ? String(data.modelUsed) : undefined,
      questionsReturned: batchDrafts.length,
    });
    allDrafts.push(...batchDrafts);
  }

  const dedupedDrafts = isBulk ? deduplicateDraftQuestions(allDrafts, true) : allDrafts;
  const cleanExamTitle = normalizeUnicodeBengali(String(opts.examName || detectedTitle || 'চাকরি পরীক্ষার প্রশ্নপত্র')).trim();
  const rawText = preprocessedForAi.normalizedText.trim();
  const aiStructuredText = synthParts.join('\n\n').trim() || rawText;
  const detectedMeta = detectExamMetadata(rawText || cleanExamTitle, cleanExamTitle, dedupedDrafts.length, opts.segments);
  const papers = isBulk
    ? groupDraftsIntoBulkPapers(dedupedDrafts, cleanExamTitle, opts.segments, aiStructuredText)
    : undefined;

  return {
    drafts: dedupedDrafts,
    rawText,
    papers,
    meta: {
      ...detectedMeta,
      examName: cleanExamTitle,
      durationMinutes: detectedDuration || detectedMeta.durationMinutes || Math.max(5, dedupedDrafts.length),
      negativeMark: detectedNegative !== undefined ? detectedNegative : detectedMeta.negativeMark,
      totalMarks: dedupedDrafts.length || detectedMeta.totalMarks,
      marksDistribution: `মোট নম্বর: ${dedupedDrafts.length || detectedMeta.totalMarks}`,
    },
  };
}

function mapAiQuestionsToDrafts(
  rawQuestions: Array<{
    paperTitle?: string;
    question?: string;
    A?: string;
    B?: string;
    C?: string;
    D?: string;
    correctAnswer?: string;
    explanation?: string;
  }>,
  cleanExamTitle: string,
  offset: number
): DraftQuestion[] {
  const safeExamTitle = sanitizeTitleOrSource(cleanExamTitle, 'চাকরি পরীক্ষার প্রশ্নপত্র') || 'চাকরি পরীক্ষার প্রশ্নপত্র';
  return rawQuestions
    .filter((q) => q?.question && String(q.question).trim().length >= 2)
    .map((q, idx) => {
      const rawQText = stripExternalPlatformText(normalizeUnicodeBengali(String(q.question || '')).trim());
      const qText = stripLeadingQuestionNumber(rawQText) || rawQText;
      const rawPaperTitle = normalizeUnicodeBengali(String(q.paperTitle || '')).trim();
      const qPaperTitle = rawPaperTitle ? sanitizeTitleOrSource(rawPaperTitle, safeExamTitle) : safeExamTitle;
      const options = {
        A: stripExternalPlatformText(normalizeUnicodeBengali(String(q.A || '-')).trim()) || '-',
        B: stripExternalPlatformText(normalizeUnicodeBengali(String(q.B || '-')).trim()) || '-',
        C: stripExternalPlatformText(normalizeUnicodeBengali(String(q.C || '-')).trim()) || '-',
        D: stripExternalPlatformText(normalizeUnicodeBengali(String(q.D || '-')).trim()) || '-',
      };
      const rawAns = String(q.correctAnswer || 'A').trim().toUpperCase();
      const correctAnswer: OptionKey = (['A', 'B', 'C', 'D'].includes(rawAns) ? rawAns : 'A') as OptionKey;
      const exp = stripExternalPlatformText(normalizeUnicodeBengali(String(q.explanation || '')).trim(), {
        stripExternalImgTokens: true,
      });
      const autoExp = exp || buildAutoExplanation({ question: qText, options, correctAnswer }, qPaperTitle);
      return {
        id: `q-ai-${Date.now()}-${offset + idx}-${Math.floor(Math.random() * 1000)}`,
        segmentId: '',
        question: qText,
        options,
        correctAnswer,
        explanation: exp,
        autoExplanation: autoExp,
        showExp: Boolean(exp),
        sourceName: qPaperTitle,
        googleSearchUrl: makeGoogleVerifyUrl(qText, options),
        sourceUrl: makeGoogleVerifyUrl(qText, options),
        needsVerify: false,
        publicationStatus: 'published',
      };
    });
}

