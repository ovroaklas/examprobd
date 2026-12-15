function bnDigitsToEn(str: string): string {
  const map: Record<string, string> = {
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
  return str.replace(/[০-৯]/g, (ch) => map[ch] || ch);
}

export function getDhakaTodayIso(date = new Date()): string {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = fmt.formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function parseIsoDateParts(raw: string): { year: number; month: number; day: number } | null {
  const clean = bnDigitsToEn(String(raw || '')).trim();
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

/**
 * Number of calendar days between Bangladesh (Asia/Dhaka) today and circular deadline:
 *   0  => Deadline is today
 *  -1  => Deadline passed yesterday (final 1-day grace period)
 * <=-2 => More than 1 day past deadline -> auto-delete eligible
 */
export function getCircularDaysRemainingDhaka(deadline: string, now = new Date()): number | null {
  const targetParts = parseIsoDateParts(deadline);
  const todayParts = parseIsoDateParts(getDhakaTodayIso(now));
  if (!targetParts || !todayParts) return null;

  const targetUtc = Date.UTC(targetParts.year, targetParts.month - 1, targetParts.day);
  const todayUtc = Date.UTC(todayParts.year, todayParts.month - 1, todayParts.day);
  return Math.round((targetUtc - todayUtc) / 86400000);
}

/**
 * Returns true strictly 1 full day after the application deadline date passes in Bangladesh Time.
 * Example: deadline 2026-12-14 -> visible on Dec 14 (0) & Dec 15 (-1), auto-deleted from Dec 16 (-2).
 */
export function isCircularExpiredForAutoDelete(deadline: string, now = new Date()): boolean {
  const diff = getCircularDaysRemainingDhaka(deadline, now);
  return diff !== null && diff < -1;
}
