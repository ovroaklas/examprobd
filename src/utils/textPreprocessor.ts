import type { OptionKey, TextPreprocessingStats } from '../types';
import { hasExternalPlatformReference, stripExternalPlatformText } from './platformSanitizer.ts';

export interface PreprocessPdfTextOptions {
  /** Split inline multi-option lines (e.g. `ক) ... খ) ... গ) ... ঘ) ...`) onto separate lines */
  splitInlineOptions?: boolean;
  /** Rejoin hanging wrapped continuation lines that were split mid-sentence by narrow PDF columns */
  rejoinIndentedWraps?: boolean;
  /** Insert clean blank line separators before numbered questions for chunking & AI clarity */
  separateQuestions?: boolean;
}

export interface PreprocessPdfTextResult {
  normalizedText: string;
  stats: TextPreprocessingStats;
}

const CIRCLED_BULLET_MAP: Record<string, string> = {
  'Ⓐ': 'A',
  'ⓐ': 'A',
  'Ⓑ': 'B',
  'ⓑ': 'B',
  'Ⓒ': 'C',
  'ⓒ': 'C',
  'Ⓓ': 'D',
  'ⓓ': 'D',
};

const ACADEMIC_OR_INITIAL_RE =
  /^(?:[A-Z]\.|Sc\.?|A\.?|Ed\.?|Com\.?|Phil\.?|Litt\.?|Tech\.?|Engg\.?|Arch\.?|Pharm\.?|m\.?|p\.m\.?|a\.m\.?|M\.?|R\.?|K\.?|H\.?|J\.?|S\.?)\b/i;

const BULK_DIVIDER_RE = /^[-=_*]{4,}$/;

const QUESTION_PREFIX_RE =
  /^(?:Q\.?|Ques(?:tion)?\.?|প্রশ্ন(?:\s*নং)?)\s*[-:#.]?\s*([0-9০-৯]{1,3})\s*(?:[.):\]।\u0964-]\s*)?(?=\S|$)/i;

const BRACKET_NUM_RE = /^[\(\[]\s*([0-9০-৯]{1,3})\s*[\)\]]\s*[.:।]?\s*(?=\S|$)/;

const NUM_DOT_RE = /^([0-9০-৯]{1,3})\s*([.)\]।\u0964:])(?:\s+|(?![0-9০-৯\s.,/%:]))/;

const ORPHAN_NUM_RE = /^([0-9০-৯]{1,3})\.$/;
const ORPHAN_OPT_RE = /^([কখগঘA-D])\)$/;

const ANS_LABEL_NORM_RE =
  /^(সঠিক\s*উত্তর|উত্তর|উঃ|Right\s*Answer|Correct\s*(?:Ans(?:wer)?|Option)|Ans(?:wer)?|Key)\s*([:ঃ\-–—=.]+)\s*(.*)$/i;

const EXP_LABEL_NORM_RE =
  /^(সংক্ষিপ্ত\s*ব্যাখ্যা|সঠিক\s*ব্যাখ্যা|উত্তর\s*ব্যাখ্যা|প্রশ্নের\s*ব্যাখ্যা|বিস্তারিত\s*(?:তথ্য|ব্যাখ্যা)|সহজ\s*সমাধান|উত্তর\s*বিশ্লেষণ|ব্যাখ্যা|ব্যাক্ষা|ব্যাখা|সমাধান|বিস্তারিত|নোট|শর্টকাট|টেকনিক|মনে\s*রাখুন|বিঃদ্রঃ|বি\.দ্র\.|Explanations?|Explain|Solutions?|Soln?|Details?|Hints?|Notes?)\s*([:ঃ\-–—=.]+)\s*(.*)$/i;

const ANY_OPTION_START_RE = /^[কখগঘA-D]\)\s/;
const ANY_QUESTION_START_RE = /^[0-9০-৯]{1,3}\.\s/;
const ANY_ANSWER_OR_EXP_START_RE =
  /^(?:সঠিক\s*উত্তর|উত্তর|উঃ|Right\s*Answer|Correct\s*(?:Ans|Option)|Ans(?:wer)?|Key|সংক্ষিপ্ত\s*ব্যাখ্যা|সঠিক\s*ব্যাখ্যা|উত্তর\s*ব্যাখ্যা|প্রশ্নের\s*ব্যাখ্যা|বিস্তারিত|সহজ\s*সমাধান|উত্তর\s*বিশ্লেষণ|ব্যাখ্যা|ব্যাক্ষা|ব্যাখা|সমাধান|নোট|শর্টকাট|টেকনিক|মনে\s*রাখুন|বিঃদ্রঃ|বি\.দ্র\.|Explanations?|Explain|Solutions?|Soln?|Details?|Hints?|Notes?)\s*(?:[:ঃ\-–—=.]|$)/i;

function mapRawLetterToCanonicalBullet(ch: string): string {
  const c = ch.trim();
  if (CIRCLED_BULLET_MAP[c]) return CIRCLED_BULLET_MAP[c];
  if (c === 'ক' || c === 'খ' || c === 'গ' || c === 'ঘ') return c;
  const up = c.toUpperCase();
  if (up === 'A' || up === 'B' || up === 'C' || up === 'D') return up;
  return c;
}

function letterToOrderIndex(ch: string): OptionKey | '' {
  const c = mapRawLetterToCanonicalBullet(ch.trim());
  if (c === 'ক' || c.toUpperCase() === 'A') return 'A';
  if (c === 'খ' || c.toUpperCase() === 'B') return 'B';
  if (c === 'গ' || c.toUpperCase() === 'C') return 'C';
  if (c === 'ঘ' || c.toUpperCase() === 'D') return 'D';
  return '';
}

function normalizeLeadingLetterBullet(
  line: string
): { line: string; changed: boolean } {
  // 1. Circled Unicode letters Ⓐ ⓑ etc.
  const circledM = line.match(/^([ⒶⓐⒷⓑⒸⓒⒹⓓ])\s*[.)]?\s*(.*)$/);
  if (circledM) {
    const mapped = CIRCLED_BULLET_MAP[circledM[1]];
    const rest = circledM[2].trim();
    return {
      line: rest ? `${mapped}) ${rest}` : `${mapped})`,
      changed: true,
    };
  }

  // 2. Bracketed single option bullet: `( ক ) ঢাকা`, `[b] option`, `(A)Dhaka`
  const bracketM = line.match(/^[\(\[]\s*([কখগঘA-Da-d])\s*[\)\]]\s*[.:।]?\s*(.*)$/);
  if (bracketM) {
    const bullet = mapRawLetterToCanonicalBullet(bracketM[1]);
    const rest = bracketM[2].trim();
    return {
      line: rest ? `${bullet}) ${rest}` : `${bullet})`,
      changed: true,
    };
  }

  // 3. Bengali option letter with punctuation: `ক . ঢাকা`, `খ)ঢাকা`, `গ । ঢাকা`, `ঘ: ঢাকা`
  const bnBulletM = line.match(/^([কখগঘ])\s*([.):।\u0964-]+)\s*(.*)$/);
  if (bnBulletM) {
    const bullet = bnBulletM[1];
    const delim = bnBulletM[2];
    const rest = bnBulletM[3].trim();
    // Already canonical `ক) text` or `ক)`
    const alreadyCanonical =
      delim === ')' &&
      (rest.length === 0 ? line === `${bullet})` : line.startsWith(`${bullet}) `));
    return {
      line: rest ? `${bullet}) ${rest}` : `${bullet})`,
      changed: !alreadyCanonical,
    };
  }

  // 4. English option letter with `)` or `]`: `a)opt`, `B ) opt`, `c] opt`
  const enParenM = line.match(/^([A-Da-d])\s*([)\]])\s*(.*)$/);
  if (enParenM) {
    const bullet = enParenM[1].toUpperCase();
    const rest = enParenM[3].trim();
    const alreadyCanonical =
      enParenM[1] === bullet &&
      enParenM[2] === ')' &&
      (rest.length === 0 ? line === `${bullet})` : line.startsWith(`${bullet}) `));
    return {
      line: rest ? `${bullet}) ${rest}` : `${bullet})`,
      changed: !alreadyCanonical,
    };
  }

  // 5. English option letter with dot: `a. opt`, `A . opt`, `b.opt` (safely skip unspaced uppercase initials like `A. K.`)
  const enDotM = line.match(/^([A-Da-d])(\s*)\.\s*(.+)$/);
  if (enDotM) {
    const rawLetter = enDotM[1];
    const hasSpaceBeforeDot = enDotM[2].length > 0;
    const rest = enDotM[3].trim();
    const looksLikeTrueInitial =
      rawLetter === rawLetter.toUpperCase() &&
      !hasSpaceBeforeDot &&
      (ACADEMIC_OR_INITIAL_RE.test(rest) || (/^[A-Z]\b/.test(rest) && rest.length <= 3));
    if (!looksLikeTrueInitial) {
      const bullet = rawLetter.toUpperCase();
      return {
        line: `${bullet}) ${rest}`,
        changed: true,
      };
    }
  }

  return { line, changed: false };
}

function splitInlineOptionMarkers(line: string): { lines: string[]; splitCount: number; bulletNormalized: number } {
  // Match candidate inline bullets preceded by start-of-string or whitespace:
  // `(ক)`, `ক)`, `ক.`, `(a)`, `A)`, `a.`, `Ⓐ`
  const candidateRe =
    /(^|\s+)(?:([ⒶⓐⒷⓑⒸⓒⒹⓓ])|[\(\[]\s*([কখগঘA-Da-d])\s*[\)\]]\s*[.:।]?|([কখগঘ])\s*[.):।\u0964]+|([A-Da-d])\s*[)\]]|([A-Da-d])\s*\.(?=\s+\S))/g;

  interface InlineHit {
    matchStart: number;
    markerStart: number;
    markerEnd: number;
    canonical: string;
    order: OptionKey;
  }

  const hits: InlineHit[] = [];
  for (const m of line.matchAll(candidateRe)) {
    const fullIdx = m.index ?? 0;
    const leadWs = m[1] || '';
    const markerStart = fullIdx + leadWs.length;
    const markerEnd = fullIdx + m[0].length;
    const rawChar = m[2] || m[3] || m[4] || m[5] || m[6] || '';
    const order = letterToOrderIndex(rawChar);
    if (!order) continue;

    // Guard against unspaced uppercase `A. K.` / `B. Sc.` initials while allowing `a . A. K.` / `b . B. Sc.`
    if (m[6]) {
      const isUppercase = rawChar === rawChar.toUpperCase();
      const hasSpaceBeforeDot = /\s+\./.test(m[0]);
      const afterText = line.slice(markerEnd).trimStart();
      if (isUppercase && !hasSpaceBeforeDot && ACADEMIC_OR_INITIAL_RE.test(afterText)) continue;
    }

    // Avoid triggering right inside an `উত্তর: ক)` answer tag
    const beforeCtx = line.slice(Math.max(0, markerStart - 20), markerStart);
    if (/(?:উত্তর|উঃ|Ans(?:wer)?|Key|Option)\s*[:ঃ\-=]?\s*$/i.test(beforeCtx)) continue;

    const canonical = mapRawLetterToCanonicalBullet(rawChar);
    hits.push({
      matchStart: fullIdx,
      markerStart,
      markerEnd,
      canonical,
      order,
    });
  }

  if (hits.length < 2) {
    return { lines: [line], splitCount: 0, bulletNormalized: 0 };
  }

  // Verify sequential chain starting from A (or paired C->D after A/B earlier)
  const expectedOrder: OptionKey[] = ['A', 'B', 'C', 'D'];
  let bestChain: InlineHit[] = [];

  for (let i = 0; i < hits.length; i++) {
    if (hits[i].order !== 'A' && hits[i].order !== 'C') continue;
    const startIdx = expectedOrder.indexOf(hits[i].order);
    const chain: InlineHit[] = [hits[i]];
    let want = startIdx + 1;
    for (let j = i + 1; j < hits.length && want < expectedOrder.length; j++) {
      if (hits[j].order === expectedOrder[want]) {
        const between = line.slice(chain[chain.length - 1].markerEnd, hits[j].markerStart).trim();
        if (between.length > 0) {
          chain.push(hits[j]);
          want++;
        }
      }
    }
    if (chain.length > bestChain.length) {
      bestChain = chain;
    }
  }

  // Also support 2x2 grid lines (`A) ... C) ...` or `B) ... D) ...`)
  if (bestChain.length < 2 && hits.length === 2) {
    if (
      (hits[0].order === 'A' && hits[1].order === 'C') ||
      (hits[0].order === 'B' && hits[1].order === 'D')
    ) {
      const between = line.slice(hits[0].markerEnd, hits[1].markerStart).trim();
      if (between.length > 0) bestChain = hits;
    }
  }

  if (bestChain.length < 2) {
    return { lines: [line], splitCount: 0, bulletNormalized: 0 };
  }

  const outLines: string[] = [];
  const prefixStem = line.slice(0, bestChain[0].markerStart).trim();
  if (prefixStem) {
    outLines.push(prefixStem);
  }

  for (let k = 0; k < bestChain.length; k++) {
    const cur = bestChain[k];
    const nextStart = k + 1 < bestChain.length ? bestChain[k + 1].markerStart : line.length;
    const body = line.slice(cur.markerEnd, nextStart).trim();
    outLines.push(body ? `${cur.canonical}) ${body}` : `${cur.canonical})`);
  }

  return {
    lines: outLines,
    splitCount: outLines.length - 1,
    bulletNormalized: bestChain.length,
  };
}

function isSentenceComplete(line: string): boolean {
  return /[?।!.:\]"'”’)]$/.test(line.trim());
}

/**
 * Preprocessing utility for PDF-extracted or pasted MCQ text.
 * Identifies and normalizes:
 * 1. Irregular whitespace, Unicode space variants, tabs, and line-level indentation
 * 2. Question number-dot patterns (`1 .`, `(1)`, `১।`, `Q.1:`, `1.Text`)
 * 3. Option letter bullet patterns (`(ক)`, `ক .`, `A )`, `a.`, `ⓐ`, inline option grids)
 * 4. Orphan/wrapped markers and hanging indented continuations
 * 5. Answer & explanation labels (`উত্তর  :`, `ব্যাখ্যা  -`)
 *
 * Designed to normalize messy PDF text cleanly before sending to the Gemini API
 * or local MCQ parsers, without altering Bengali/English/Math content semantics.
 */
export function preprocessPdfTextForAi(
  rawText: string,
  options?: PreprocessPdfTextOptions
): PreprocessPdfTextResult {
  const splitInline = options?.splitInlineOptions !== false;
  const rejoinWraps = options?.rejoinIndentedWraps !== false;
  const separateQuestions = options?.separateQuestions !== false;

  const source = String(rawText || '');
  const stats: TextPreprocessingStats = {
    rawCharCount: source.length,
    normalizedCharCount: 0,
    lineCount: 0,
    numberDotsNormalized: 0,
    letterBulletsNormalized: 0,
    indentationLinesNormalized: 0,
    whitespaceCollapsedCount: 0,
    wrappedMarkersJoined: 0,
    inlineOptionsSplit: 0,
  };

  if (!source.trim()) {
    return { normalizedText: '', stats };
  }

  // Step 1: Line endings & invisible/non-standard Unicode spaces
  let cleaned = source
    .replace(/\r\n?/g, '\n')
    .replace(/[\u200B\u200E\u200F\uFEFF\u00AD]/g, '');

  const nonAsciiSpaceRe = /[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g;
  const nonAsciiSpaceMatches = cleaned.match(nonAsciiSpaceRe);
  if (nonAsciiSpaceMatches) {
    stats.whitespaceCollapsedCount += nonAsciiSpaceMatches.length;
    cleaned = cleaned.replace(nonAsciiSpaceRe, ' ');
  }

  const rawLines = cleaned.split('\n');
  interface TaggedLine {
    text: string;
    hadDeepIndent: boolean;
  }

  const normalizedLines: TaggedLine[] = [];

  for (let i = 0; i < rawLines.length; i++) {
    const origLine = rawLines[i];
    const leadingMatch = origLine.match(/^([ \t]+)/);
    const leadingRaw = leadingMatch ? leadingMatch[1] : '';
    const leadingWidth = leadingRaw.replace(/\t/g, '  ').length;
    const hadDeepIndent = leadingWidth >= 2;

    if (leadingMatch || /[ \t]+$/.test(origLine)) {
      stats.indentationLinesNormalized++;
    }

    // Replace tabs inside line with 2 spaces before inline option splitting so column gaps stay distinct
    let line = origLine.replace(/\t+/g, '  ').trim();
    if (line && hasExternalPlatformReference(line)) {
      line = stripExternalPlatformText(line);
    }
    if (!line) {
      normalizedLines.push({ text: '', hadDeepIndent: false });
      continue;
    }

    if (BULK_DIVIDER_RE.test(line)) {
      normalizedLines.push({ text: '----', hadDeepIndent: false });
      continue;
    }

    // Strip decorative list bullets ONLY when preceding MCQ markers/labels
    const strippedBullet = line.replace(
      /^(?:[•▪▫▸►▶▷◆◇○●◉❖➢➣➔➞➡➜]+|[-*](?=\s+(?:\*{0,2})(?:প্রশ্ন|Questions?|Q\.?|[0-9০-৯]{1,3}[.)\]:\u0964]|[([]?[কখগঘA-Da-d][.)\]]|উত্তর|সঠিক|উঃ|Ans|Answer|ব্যাখ্যা|সমাধান|Explanation|Solution)))\s*/i,
      ''
    );
    if (strippedBullet !== line) {
      stats.letterBulletsNormalized++;
      line = strippedBullet.trim();
    }

    // Strip markdown bold markers strictly wrapping markers (keep actual math symbols untouched)
    line = line
      .replace(/^\*{1,2}([([]?[0-9০-৯]{1,3}[.)\]:\u0964]?)\*{1,2}/, '$1')
      .replace(/\*{1,2}([([]?[কখগঘA-Da-d][.)\]])\*{1,2}/g, '$1');

    // Step 2: Normalize Question Number Dots
    const qPrefixM = line.match(QUESTION_PREFIX_RE);
    if (qPrefixM) {
      const rest = line.slice(qPrefixM[0].length).trim();
      line = rest ? `${qPrefixM[1]}. ${rest}` : `${qPrefixM[1]}.`;
      stats.numberDotsNormalized++;
    } else {
      const brNumM = line.match(BRACKET_NUM_RE);
      if (brNumM) {
        const rest = line.slice(brNumM[0].length).trim();
        line = rest ? `${brNumM[1]}. ${rest}` : `${brNumM[1]}.`;
        stats.numberDotsNormalized++;
      } else {
        const numDotM = line.match(NUM_DOT_RE);
        if (numDotM) {
          const num = numDotM[1];
          const sep = numDotM[2];
          const rest = line.slice(numDotM[0].length).trim();
          const alreadyCanonical =
            sep === '.' && (rest.length === 0 ? line === `${num}.` : line.startsWith(`${num}. `));
          line = rest ? `${num}. ${rest}` : `${num}.`;
          if (!alreadyCanonical) {
            stats.numberDotsNormalized++;
          }
        }
      }
    }

    // Step 3: Normalize Answer / Explanation label punctuation spacing
    const ansM = line.match(ANS_LABEL_NORM_RE);
    if (ansM) {
      const rebuilt = `${ansM[1].trim()}: ${ansM[3].trim()}`.trim();
      if (rebuilt !== line) {
        stats.whitespaceCollapsedCount++;
        line = rebuilt;
      }
    } else {
      const expM = line.match(EXP_LABEL_NORM_RE);
      if (expM) {
        const rebuilt = expM[3].trim()
          ? `${expM[1].trim()}: ${expM[3].trim()}`
          : `${expM[1].trim()}:`;
        if (rebuilt !== line) {
          stats.whitespaceCollapsedCount++;
          line = rebuilt;
        }
      }
    }

    // Step 4: Normalize Letter Bullets (single line-start bullet or multi-bullet inline row)
    if (splitInline) {
      const inlineRes = splitInlineOptionMarkers(line);
      if (inlineRes.lines.length > 1) {
        stats.inlineOptionsSplit += inlineRes.splitCount;
        stats.letterBulletsNormalized += inlineRes.bulletNormalized;
        inlineRes.lines.forEach((sub, idx) => {
          const collapsed = sub.replace(/ {2,}/g, ' ').trim();
          if (collapsed !== sub.trim()) stats.whitespaceCollapsedCount++;
          normalizedLines.push({
            text: collapsed,
            hadDeepIndent: idx === 0 ? hadDeepIndent : false,
          });
        });
        continue;
      }
    }

    const bulletRes = normalizeLeadingLetterBullet(line);
    if (bulletRes.changed) {
      stats.letterBulletsNormalized++;
      line = bulletRes.line;
    }

    // Collapse excess internal horizontal spaces
    const collapsed = line.replace(/ {2,}/g, ' ').trim();
    if (collapsed !== line) {
      stats.whitespaceCollapsedCount++;
      line = collapsed;
    }

    normalizedLines.push({ text: line, hadDeepIndent });
  }

  // Step 5: Join orphan markers (`12.` alone on a line, `ক)` alone on a line) & indented continuation lines
  const mergedLines: string[] = [];
  for (let i = 0; i < normalizedLines.length; i++) {
    const cur = normalizedLines[i];
    if (!cur.text) {
      mergedLines.push('');
      continue;
    }

    // Orphan question number (`12.` on its own line -> join next non-empty line if it isn't another marker)
    if (ORPHAN_NUM_RE.test(cur.text)) {
      let nextIdx = i + 1;
      while (nextIdx < normalizedLines.length && !normalizedLines[nextIdx].text) nextIdx++;
      if (
        nextIdx < normalizedLines.length &&
        !ANY_QUESTION_START_RE.test(normalizedLines[nextIdx].text) &&
        !ANY_OPTION_START_RE.test(normalizedLines[nextIdx].text) &&
        !ANY_ANSWER_OR_EXP_START_RE.test(normalizedLines[nextIdx].text)
      ) {
        mergedLines.push(`${cur.text} ${normalizedLines[nextIdx].text}`);
        stats.wrappedMarkersJoined++;
        i = nextIdx;
        continue;
      }
    }

    // Orphan option bullet (`ক)` on its own line -> join next non-empty line if it isn't another marker)
    if (ORPHAN_OPT_RE.test(cur.text)) {
      let nextIdx = i + 1;
      while (nextIdx < normalizedLines.length && !normalizedLines[nextIdx].text) nextIdx++;
      if (
        nextIdx < normalizedLines.length &&
        !ANY_QUESTION_START_RE.test(normalizedLines[nextIdx].text) &&
        !ANY_OPTION_START_RE.test(normalizedLines[nextIdx].text) &&
        !ANY_ANSWER_OR_EXP_START_RE.test(normalizedLines[nextIdx].text)
      ) {
        mergedLines.push(`${cur.text} ${normalizedLines[nextIdx].text}`);
        stats.wrappedMarkersJoined++;
        i = nextIdx;
        continue;
      }
    }

    // Hanging indented continuation line: join onto previous non-empty line if current line had PDF indent,
    // starts no new MCQ marker, and previous line didn't finish a sentence or bulk divider.
    if (
      rejoinWraps &&
      cur.hadDeepIndent &&
      mergedLines.length > 0 &&
      mergedLines[mergedLines.length - 1] !== '' &&
      !BULK_DIVIDER_RE.test(mergedLines[mergedLines.length - 1]) &&
      !ANY_QUESTION_START_RE.test(cur.text) &&
      !ANY_OPTION_START_RE.test(cur.text) &&
      !ANY_ANSWER_OR_EXP_START_RE.test(cur.text) &&
      !isSentenceComplete(mergedLines[mergedLines.length - 1])
    ) {
      mergedLines[mergedLines.length - 1] = `${mergedLines[mergedLines.length - 1]} ${cur.text}`;
      stats.wrappedMarkersJoined++;
      continue;
    }

    mergedLines.push(cur.text);
  }

  // Step 6: Clean blank lines & optionally ensure blank-line separation before numbered question boundaries
  const finalLines: string[] = [];
  for (let i = 0; i < mergedLines.length; i++) {
    const line = mergedLines[i];
    if (!line) {
      if (finalLines.length > 0 && finalLines[finalLines.length - 1] !== '') {
        finalLines.push('');
      }
      continue;
    }
    if (
      separateQuestions &&
      ANY_QUESTION_START_RE.test(line) &&
      finalLines.length > 0 &&
      finalLines[finalLines.length - 1] !== '' &&
      !BULK_DIVIDER_RE.test(finalLines[finalLines.length - 1])
    ) {
      finalLines.push('');
    }
    finalLines.push(line);
  }

  while (finalLines.length > 0 && finalLines[finalLines.length - 1] === '') {
    finalLines.pop();
  }

  const normalizedText = finalLines.join('\n');
  stats.normalizedCharCount = normalizedText.length;
  stats.lineCount = finalLines.length;

  return { normalizedText, stats };
}

/**
 * Strips leading question numbering markers (including stacked double-numbering
 * such as `1. ৫. ...`, `(12) ...`, `Q. 5: ...`, `প্রশ্ন নং ৪। ...`) from a question stem,
 * while preserving real numbers/years/decimals like `1971 সালে...` or `3.5%...`.
 */
export function stripLeadingQuestionNumber(text: string): string {
  let out = String(text || '').trim();
  if (!out) return '';

  const prefixedQRe =
    /^(?:#\s*)?(?:প্রশ্ন(?:\s*(?:নং|নম্বর))?|Questions?|Ques\.?|Q\.?)\s*[-:#.]?\s*[0-9০-৯]{1,4}\s*(?:[.)\]।\u0964:-]\s*|\s+)/i;
  const bracketedQRe = /^[\(\[]\s*[0-9০-৯]{1,3}\s*[\)\]]\s*[.:।\u0964-]?\s*/;
  const numericDotQRe = /^([0-9০-৯]{1,3})\s*([.)\]।\u0964:])(?:\s+|(?=[\u0980-\u09FFA-Za-z"'‘“(\[]))/;

  for (let pass = 0; pass < 3; pass++) {
    const trimmed = out.trimStart();
    let candidate = '';
    if (prefixedQRe.test(trimmed)) {
      candidate = trimmed.replace(prefixedQRe, '').trimStart();
    } else if (bracketedQRe.test(trimmed)) {
      candidate = trimmed.replace(bracketedQRe, '').trimStart();
    } else if (numericDotQRe.test(trimmed)) {
      candidate = trimmed.replace(numericDotQRe, '').trimStart();
    } else {
      break;
    }
    if (!candidate || candidate === out) break;
    out = candidate;
  }

  return out.trim();
}
