import type { Exam, OptionKey, Question } from '../types';

const COPYRIGHT_BANNER_RE =
  /[@©]?\s*All\s*Rights\s*Reserved(?:\s*(?:by|to)\s*[^\n|]*)?/gi;

const MODHUDA_RE =
  /(?:মধু[\s'’\-]*দা(?:র|'র|’র)?[\s'’\-]*(?:এম[\u09BF\u09C0]?[সশ][\u09BF\u09C0]?ক[\u09C1\u09C2]?[উও]?|এমসিকিউ|mcq)?|\bMODHUDA(?:\s*MCQ)?\b|\bmoduda(?:\s*mcq)?\b)/gi;

const OTHER_PLATFORM_RE =
  /(?:\b(?:uttoron\s*academy|uttoron\.academy|satt\s*academy|sattacademy(?:\.com)?|biddabari(?:\.com)?|chakri\s*bangla|chakribangla(?:\.com)?|live\s*mcq|livemcq(?:\.com)?|bcs\s*confidence|bcsprostuti(?:\.com)?|p2a\s*academy|edpdbd(?:\.com)?|porikkhbd(?:\.com)?|questionbankbd(?:\.com)?|10\s*minute\s*school|shikho(?:\.com)?)\b|উত্তরণ\s*একাডেমি|বিদ্যাবাড়[িী]|চাকরি\s*বাংলা|স্যাট\s*একাডেমি|লাইভ\s*এমসিকিউ|বিসিএস\s*কনফিডেন্স|টেন\s*মিনিট\s*স্কুল)/gi;

const EXTERNAL_PLATFORM_IMG_TOKEN_RE =
  /\[img:https?:\/\/(?:www\.)?(?:uttoron\.academy|sattacademy\.com|biddabari\.com|livemcq\.com|modhudamcq\.com|chakribangla\.com)[^\]]*\]/gi;

const EXTERNAL_PLATFORM_URL_RE =
  /https?:\/\/(?:www\.)?(?:uttoron\.academy|sattacademy\.com|biddabari\.com|livemcq\.com|modhudamcq\.com|chakribangla\.com)[^\s\]\)]*/gi;

export function hasExternalPlatformReference(text?: string): boolean {
  const s = String(text || '');
  if (!s) return false;
  COPYRIGHT_BANNER_RE.lastIndex = 0;
  MODHUDA_RE.lastIndex = 0;
  OTHER_PLATFORM_RE.lastIndex = 0;
  EXTERNAL_PLATFORM_IMG_TOKEN_RE.lastIndex = 0;
  EXTERNAL_PLATFORM_URL_RE.lastIndex = 0;
  return (
    COPYRIGHT_BANNER_RE.test(s) ||
    MODHUDA_RE.test(s) ||
    OTHER_PLATFORM_RE.test(s) ||
    EXTERNAL_PLATFORM_IMG_TOKEN_RE.test(s) ||
    EXTERNAL_PLATFORM_URL_RE.test(s)
  );
}

export function stripExternalPlatformText(
  raw?: string,
  opts?: { stripExternalImgTokens?: boolean }
): string {
  let s = String(raw || '');
  if (!s) return '';

  if (opts?.stripExternalImgTokens) {
    s = s.replace(EXTERNAL_PLATFORM_IMG_TOKEN_RE, '');
    s = s.replace(EXTERNAL_PLATFORM_URL_RE, '');
  } else {
    // Keep standalone question-stem [img:https://...] diagrams intact while stripping bare external URLs outside [img:...]
    const urlOutsideImgRe = new RegExp(`(\\[img:[^\\]]*\\])|${EXTERNAL_PLATFORM_URL_RE.source}`, 'gi');
    s = s.replace(urlOutsideImgRe, (_full, imgTag) => (imgTag ? imgTag : ''));
  }

  s = s
    .replace(COPYRIGHT_BANNER_RE, '')
    .replace(MODHUDA_RE, '')
    .replace(OTHER_PLATFORM_RE, '');

  // Clean leftover empty brackets, trailing/leading punctuation artifacts, and extra spaces
  s = s
    .replace(/\(\s*\)|\[\s*\]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^[\s\-–—·|,;:•]+|[\s\-–—·|,;:•]+$/g, '')
    .trim();

  return s;
}

export function sanitizeTitleOrSource(raw: string | undefined, fallback: string): string {
  const original = String(raw || '').trim();
  if (!original) return '';
  const cleaned = stripExternalPlatformText(original);
  return cleaned || fallback;
}

export function sanitizeQuestionRecord(q: Question): Question {
  const cleanOpt = (val: string | undefined): string => {
    const raw = String(val || '').trim();
    if (!raw || raw === '-') return '-';
    const cleaned = stripExternalPlatformText(raw);
    return cleaned || '-';
  };

  const options: Record<OptionKey, string> = {
    A: cleanOpt(q.options?.A),
    B: cleanOpt(q.options?.B),
    C: cleanOpt(q.options?.C),
    D: cleanOpt(q.options?.D),
  };

  const questionText = stripExternalPlatformText(q.question) || q.question;
  const explanationText = stripExternalPlatformText(q.explanation || '', {
    stripExternalImgTokens: true,
  });
  const sourceName = q.sourceName
    ? sanitizeTitleOrSource(q.sourceName, 'প্রশ্ন সংকলন')
    : '';
  const marksDistribution = q.marksDistribution
    ? stripExternalPlatformText(q.marksDistribution)
    : q.marksDistribution;
  const subject = q.subject ? stripExternalPlatformText(q.subject) : q.subject;
  const topic = q.topic ? stripExternalPlatformText(q.topic) : q.topic;
  const cleanSourceUrl =
    q.sourceUrl && hasExternalPlatformReference(q.sourceUrl) ? '' : q.sourceUrl;

  return {
    ...q,
    question: questionText,
    options,
    explanation: explanationText,
    sourceName,
    sourceUrl: cleanSourceUrl,
    marksDistribution,
    subject,
    topic,
  };
}

export function sanitizeExamRecord(ex: Exam): Exam {
  const titleBn = sanitizeTitleOrSource(ex.titleBn || ex.titleEn, 'মডেল টেস্ট') || 'মডেল টেস্ট';
  const titleEn = sanitizeTitleOrSource(ex.titleEn || ex.titleBn, 'Model Test') || 'Model Test';
  return {
    ...ex,
    titleBn,
    titleEn,
    instructionsBn: stripExternalPlatformText(ex.instructionsBn || ''),
    instructionsEn: stripExternalPlatformText(ex.instructionsEn || ''),
    marksDistribution: stripExternalPlatformText(ex.marksDistribution || ''),
  };
}

export function isQuestionDirtyWithExternalRef(q: Question): boolean {
  const clean = sanitizeQuestionRecord(q);
  return (
    clean.question !== q.question ||
    clean.options.A !== (q.options?.A || '-') ||
    clean.options.B !== (q.options?.B || '-') ||
    clean.options.C !== (q.options?.C || '-') ||
    clean.options.D !== (q.options?.D || '-') ||
    clean.explanation !== (q.explanation || '') ||
    clean.sourceName !== (q.sourceName || '') ||
    (clean.sourceUrl || '') !== (q.sourceUrl || '') ||
    (clean.topic || '') !== (q.topic || '') ||
    (clean.subject || '') !== (q.subject || '') ||
    (clean.marksDistribution || '') !== (q.marksDistribution || '')
  );
}

export function isExamDirtyWithExternalRef(ex: Exam): boolean {
  const clean = sanitizeExamRecord(ex);
  return (
    clean.titleBn !== (ex.titleBn || ex.titleEn || '') ||
    clean.titleEn !== (ex.titleEn || ex.titleBn || '') ||
    (clean.instructionsBn || '') !== (ex.instructionsBn || '') ||
    (clean.instructionsEn || '') !== (ex.instructionsEn || '') ||
    (clean.marksDistribution || '') !== (ex.marksDistribution || '')
  );
}
