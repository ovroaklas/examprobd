import crypto from 'crypto';
import dns from 'dns/promises';
import fs from 'fs';
import net from 'net';
import path from 'path';
import type {
  JobCircular,
  JobCircularCategory,
  JobCircularKind,
  JobCircularPosition,
} from '../types.ts';
import { isCircularExpiredForAutoDelete } from '../utils/jobCircularExpiry.ts';
import {
  extractSpecificAgencyHost,
  isUmbrellaCircularTitle,
  parsePositionsFromSummary,
} from '../utils/parseCircularPositions.ts';
import { stripExternalPlatformText } from '../utils/platformSanitizer.ts';

export interface SyncSourceDescriptor {
  id: string;
  name: string;
  url: string;
  defaultKind: JobCircularKind;
  defaultCategory: JobCircularCategory;
  enabled: boolean;
  isBuiltIn?: boolean;
}

export interface SourceSyncReport {
  sourceId: string;
  name: string;
  url: string;
  ok: boolean;
  count: number;
  error?: string;
  syncedAt: string;
}

export interface SyncedCircularsSnapshot {
  lastSyncedAt: string;
  lastDhakaDate: string;
  lastTrigger: 'auto_8am' | 'manual_admin' | 'startup';
  scheduleLabelBn: string;
  autoSyncEnabled: boolean;
  sourceReports: SourceSyncReport[];
  circulars: JobCircular[];
}

const DEFAULT_BUILT_IN_SOURCES: SyncSourceDescriptor[] = [
  {
    id: 'src-alljobs-teletalk',
    name: 'Alljobs by Teletalk (Official)',
    url: 'https://alljobs.teletalk.com.bd',
    defaultKind: 'govt',
    defaultCategory: 'govt',
    enabled: true,
    isBuiltIn: true,
  },
  {
    id: 'src-bdjobs-govt',
    name: 'Bdjobs (সরকারি চাকরি)',
    url: 'https://bdjobs.com/h/jobs?requestType=government',
    defaultKind: 'govt',
    defaultCategory: 'govt',
    enabled: true,
    isBuiltIn: true,
  },
];

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
]);

function isPrivateOrReservedIp(ipRaw: string): boolean {
  const ip = ipRaw.replace(/^\[|\]$/g, '').toLowerCase();
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(ip.slice('::ffff:'.length));
    }
    if (ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80') || ip.startsWith('ff')) {
      return true;
    }
    return false;
  }
  return true;
}

export async function validateSafeExternalUrl(rawUrl: string): Promise<URL> {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || trimmed.length > 600) {
    throw new Error('URL খালি বা অনুমোদিত দৈর্ঘ্যের বেশি।');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('সঠিক http:// বা https:// URL প্রদান করুন।');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('শুধুমাত্র http:// বা https:// লিংক অনুমোদিত।');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URL-এ ইউজারনেম বা পাসওয়ার্ড থাকা অনুমোদিত নয়।');
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || BLOCKED_HOSTNAMES.has(host) || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('লোকাল বা প্রাইভেট নেটওয়ার্ক ঠিকানা অনুমোদিত নয়।');
  }
  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('প্রাইভেট IP ঠিকানায় সংযোগ অনুমোদিত নয়।');
    }
    return parsed;
  }
  const records = await dns.lookup(host, { all: true });
  if (!records || records.length === 0) {
    throw new Error(`ডোমেইন খুঁজে পাওয়া যায়নি: ${host}`);
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error('প্রাইভেট বা ইন্টারনাল IP ঠিকানায় রিডাইরেক্ট অনুমোদিত নয়।');
    }
  }
  return parsed;
}

async function fetchExternalSafe(
  rawUrl: string,
  accept = 'text/html,application/json,application/xml;q=0.9,*/*;q=0.8'
): Promise<{ finalUrl: string; contentType: string; body: string }> {
  let currentUrl = rawUrl;
  for (let hop = 0; hop < 4; hop++) {
    const validated = await validateSafeExternalUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const resp = await fetch(validated.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; JobExamProCircularBot/1.0)',
          Accept: accept,
          'Accept-Language': 'bn-BD,bn;q=0.9,en-US;q=0.8,en;q=0.7',
        },
      });
      if (resp.status >= 300 && resp.status < 400) {
        const loc = resp.headers.get('location');
        if (!loc) throw new Error(`Redirect (${resp.status}) missing location`);
        currentUrl = new URL(loc, validated).toString();
        continue;
      }
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const contentType = String(resp.headers.get('content-type') || '').toLowerCase();
      const buf = Buffer.from(await resp.arrayBuffer());
      if (buf.length > 2.5 * 1024 * 1024) {
        return {
          finalUrl: validated.toString(),
          contentType,
          body: buf.subarray(0, 2.5 * 1024 * 1024).toString('utf8'),
        };
      }
      return {
        finalUrl: validated.toString(),
        contentType,
        body: buf.toString('utf8'),
      };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('অতিরিক্ত রিডাইরেক্ট হয়েছে।');
}

function makeCircularId(seedKey: string): string {
  const hash = crypto.createHash('sha1').update(seedKey).digest('hex').slice(0, 16);
  return `sync_${hash}`;
}

function sanitizeHttpUrlOrEmpty(raw: unknown, baseOrigin?: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    const u = baseOrigin ? new URL(s, baseOrigin) : new URL(s);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return u.toString().slice(0, 600);
    }
  } catch {
    // ignore malformed link
  }
  return '';
}

function isGenericPortalRoot(urlStr: string): boolean {
  if (!urlStr) return true;
  try {
    const u = new URL(urlStr);
    const host = u.hostname.toLowerCase();
    const path = u.pathname.replace(/\/+$/, '');
    if (host === 'alljobs.teletalk.com.bd') {
      return (
        path === '' ||
        path === '/jobs/government' ||
        path === '/jobs/private' ||
        path === '/admit-cards' ||
        path === '/general-notices'
      );
    }
    if (host === 'bdjobs.com' || host === 'www.bdjobs.com') {
      return path === '' || path === '/h/jobs';
    }
    return false;
  } catch {
    return true;
  }
}

function extractSpecificUrlFromHtml(rawHtml: unknown, baseOrigin?: string): string {
  const text = String(rawHtml || '');
  if (!text) return '';

  const candidates: string[] = [];
  const hrefRe = /<a\b[^>]*href=["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = hrefRe.exec(text)) !== null) {
    if (m[1]) candidates.push(m[1]);
  }
  const plainUrlRe = /https?:\/\/[^\s<>"')\]\}]+/gi;
  while ((m = plainUrlRe.exec(text)) !== null) {
    if (m[0]) candidates.push(m[0]);
  }

  for (const raw of candidates) {
    const cleaned = sanitizeHttpUrlOrEmpty(raw.replace(/[.,;]+$/, ''), baseOrigin);
    if (!cleaned || isGenericPortalRoot(cleaned)) continue;
    try {
      const host = new URL(cleaned).hostname.toLowerCase();
      if (
        host.includes('facebook.com') ||
        host.includes('youtube.com') ||
        host.includes('twitter.com') ||
        host.includes('instagram.com') ||
        host.includes('linkedin.com') ||
        host.includes('w3.org')
      ) {
        continue;
      }
      return cleaned;
    } catch {
      // ignore invalid
    }
  }
  return '';
}

function cleanText(raw: unknown, maxLen: number): string {
  const decoded = String(raw || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n) || 32))
    .replace(/\s+/g, ' ')
    .trim();
  return stripExternalPlatformText(decoded).slice(0, maxLen).trim();
}

function cleanMultilineText(raw: unknown, maxLen: number): string {
  const decoded = String(raw || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n) || 32))
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return stripExternalPlatformText(decoded).slice(0, maxLen).trim();
}

function bnToEnDigits(str: string): string {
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

function toIsoDate(raw: unknown, fallbackDaysAhead = 21): string {
  const str = bnToEnDigits(String(raw || '').trim());
  const isoMatch = str.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  const dmyMatch = str.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }
  const d = new Date(Date.now() + fallbackDaysAhead * 86400000);
  return getDhakaClock(d).dateStr;
}

function detectCategory(text: string, fallback: JobCircularCategory = 'govt'): JobCircularCategory {
  const low = text.toLowerCase();
  if (/বিসিএস|\bbcs\b|পিএসসি|\bbpsc\b|psc\b/.test(low)) return 'bcs_psc';
  if (/ব্যাংক|\bbank\b|sonali|rupali|janata|agrani|krishi|probashi/.test(low)) return 'bank';
  if (/শিক্ষক|প্রাথমিক|\bprimary\b|\bntrca\b|স্কুল|কলেজ|বিশ্ববিদ্যালয়|university|teacher/.test(low)) {
    return 'teacher';
  }
  if (/পুলিশ|সেনা|নৌ|বিমান|বিজিবি|আনসার|\bpolice\b|\barmy\b|\bnavy\b|defence|bgb|rab/.test(low)) {
    return 'defence';
  }
  if (/রেলওয়ে|\brailway\b/.test(low)) return 'railway';
  return fallback;
}

function detectCircularKind(text: string, fallback: JobCircularKind = 'govt'): JobCircularKind {
  const low = text.toLowerCase();
  if (/প্রবেশপত্র|অ্যাডমিট|\badmit\b|আসন বিন্যাস|seat plan/.test(low)) return 'admit_card';
  if (/ফলাফল|\bresult\b|সময়সূচি|স্থগিত|সংশোধনী|\bnotice\b|নোটিশ|ভর্তি|দরপত্র/.test(low)) return 'notice';
  if (/বেসরকারি|\bprivate\b|\bngo\b|company|limited|ltd\b/.test(low)) return 'private';
  return fallback;
}

export function getDhakaClock(date = new Date()): {
  dateStr: string;
  hour: number;
  minute: number;
} {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  const y = get('year');
  const m = get('month');
  const d = get('day');
  const hRaw = Number(get('hour'));
  const hour = hRaw === 24 ? 0 : hRaw;
  const minute = Number(get('minute'));
  return {
    dateStr: `${y}-${m}-${d}`,
    hour,
    minute,
  };
}

async function syncAlljobsOfficial(source: SyncSourceDescriptor): Promise<JobCircular[]> {
  const out: JobCircular[] = [];
  const nowIso = new Date().toISOString();

  // 1) Government Jobs from Alljobs public API (fetch up to 3 pages so multi-post circulars stay complete)
  try {
    const seenGovtIds = new Set<string>();
    const allGovtJobs: Array<Record<string, unknown>> = [];
    for (let page = 1; page <= 3; page++) {
      try {
        const govtRes = await fetchExternalSafe(
          `https://alljobs.teletalk.com.bd/api/v1/govt-jobs/list?page=${page}&limit=20`,
          'application/json'
        );
        const parsed = JSON.parse(govtRes.body) as {
          govtJobs?: Array<Record<string, unknown>>;
        };
        const pageJobs = Array.isArray(parsed.govtJobs) ? parsed.govtJobs : [];
        if (pageJobs.length === 0) break;
        for (const j of pageJobs) {
          const idKey = String(j.id || j.job_id || '');
          if (idKey && seenGovtIds.has(idKey)) continue;
          if (idKey) seenGovtIds.add(idKey);
          allGovtJobs.push(j);
        }
      } catch (pageErr) {
        if (page === 1) throw pageErr;
        break;
      }
    }

    for (const j of allGovtJobs) {
      const orgObj = (j.job_utilities_govtorganization || {}) as Record<string, unknown>;
      const title = cleanText(j.job_title_bn || j.job_title || '', 220);
      const orgName = cleanText(orgObj.name_bn || orgObj.name || orgObj.short_name || 'সরকারি প্রতিষ্ঠান', 200);
      if (!title) continue;
      const jobNumId = String(j.id || j.job_id || '');
      const orgId = String(j.organization_id || orgObj.id || '');
      const detailPageUrl =
        orgId && jobNumId
          ? `https://alljobs.teletalk.com.bd/jobs/government/${encodeURIComponent(orgId)}?jobId=${encodeURIComponent(jobNumId)}`
          : '';
      const candidateApply =
        sanitizeHttpUrlOrEmpty(j.application_site) ||
        sanitizeHttpUrlOrEmpty(j.job_source) ||
        sanitizeHttpUrlOrEmpty(orgObj.website);
      const applyUrl =
        (candidateApply && !isGenericPortalRoot(candidateApply) ? candidateApply : '') ||
        detailPageUrl ||
        'https://alljobs.teletalk.com.bd/jobs/government';
      const sourceUrl =
        detailPageUrl ||
        sanitizeHttpUrlOrEmpty(orgObj.website) ||
        'https://alljobs.teletalk.com.bd/jobs/government';
      const vacancy = cleanText(
        j.vacancy_not_specific ? 'নির্দিষ্ট নয়' : j.vacancy ? `${j.vacancy} টি` : '',
        80
      );
      const startDate = j.published_date ? toIsoDate(j.published_date, 0) : '';
      const deadline = toIsoDate(j.deadline_date, 21);
      const category = detectCategory(`${title} ${orgName}`, 'govt');

      out.push({
        id: makeCircularId(`alljobs-govt-${jobNumId || title}-${orgId}`),
        title,
        organization: orgName,
        category,
        circularKind: 'govt',
        vacancies: vacancy,
        qualification: cleanText(j.job_title && j.job_title_bn ? String(j.job_title) : '', 400),
        salaryGrade: '',
        applicationFee: '',
        startDate,
        deadline,
        applyUrl,
        sourceUrl,
        sourceName: 'Alljobs',
        syncSourceId: source.id,
        summary: cleanText(
          `${orgName} — পদ: ${title}${vacancy ? ` (${vacancy})` : ''}। আবেদন কোড: ${String(j.job_id || jobNumId)}।`,
          2500
        ),
        featured: false,
        active: true,
        authorUid: 'system-sync',
        authorName: 'Alljobs Auto Sync',
        createdAt: String(j.created_at || j.published_date || nowIso),
      });
    }
  } catch (err) {
    console.warn('Alljobs govt-jobs sync warning:', err instanceof Error ? err.message : err);
  }

  // 2) Private Jobs from Alljobs public API
  try {
    const pvtRes = await fetchExternalSafe(
      'https://alljobs.teletalk.com.bd/api/v1/private-jobs/list?page=1&limit=25',
      'application/json'
    );
    const parsed = JSON.parse(pvtRes.body) as {
      privateJobs?: Array<Record<string, unknown>>;
    };
    const pvtJobs = Array.isArray(parsed.privateJobs) ? parsed.privateJobs : [];
    for (const j of pvtJobs) {
      const orgObj = (j.job_utilities_privateorganization || j.organization || {}) as Record<string, unknown>;
      const title = cleanText(j.job_title_bn || j.job_title || j.title || '', 220);
      const orgName = cleanText(orgObj.name_bn || orgObj.name || j.organization_name || 'বেসরকারি প্রতিষ্ঠান', 200);
      if (!title) continue;
      const pvtId = String(j.id || j.job_id || '');
      const applyUrl =
        sanitizeHttpUrlOrEmpty(j.application_site) ||
        extractSpecificUrlFromHtml(j.description || j.notice_text) ||
        sanitizeHttpUrlOrEmpty(orgObj.website) ||
        'https://alljobs.teletalk.com.bd/jobs/private';
      out.push({
        id: makeCircularId(`alljobs-pvt-${pvtId || title}-${orgName}`),
        title,
        organization: orgName,
        category: detectCategory(`${title} ${orgName}`, 'other'),
        circularKind: 'private',
        vacancies: cleanText(j.vacancy ? `${j.vacancy} টি` : '', 80),
        qualification: cleanText(j.job_title && j.job_title_bn ? String(j.job_title) : '', 400),
        salaryGrade: '',
        applicationFee: '',
        startDate: j.published_date ? toIsoDate(j.published_date, 0) : '',
        deadline: toIsoDate(j.deadline_date, 21),
        applyUrl,
        sourceUrl: 'https://alljobs.teletalk.com.bd/jobs/private',
        sourceName: 'Alljobs Private',
        syncSourceId: source.id,
        summary: cleanText(`${orgName} — পদ: ${title}।`, 2500),
        featured: false,
        active: true,
        authorUid: 'system-sync',
        authorName: 'Alljobs Auto Sync',
        createdAt: String(j.created_at || j.published_date || nowIso),
      });
    }
  } catch (err) {
    console.warn('Alljobs private-jobs sync warning:', err instanceof Error ? err.message : err);
  }

  // 3) Notices & Admit Cards from Alljobs public API
  try {
    const noticeRes = await fetchExternalSafe(
      'https://alljobs.teletalk.com.bd/api/v1/notices/list?page=1&limit=20',
      'application/json'
    );
    const parsed = JSON.parse(noticeRes.body) as {
      notices?: Array<Record<string, unknown>>;
    };
    const notices = Array.isArray(parsed.notices) ? parsed.notices : [];
    for (const n of notices) {
      const title = cleanText(n.notice_title || '', 220);
      if (!title) continue;
      const orgName = cleanText(n.organization_name || 'সরকারি নিয়োগ ও নোটিশ বোর্ড', 200);
      const noticeId = String(n.id || '');
      const kind = detectCircularKind(title, 'notice');
      const targetPortal =
        kind === 'admit_card'
          ? 'https://alljobs.teletalk.com.bd/admit-cards'
          : 'https://alljobs.teletalk.com.bd/general-notices';
      const attachmentUrl = n.attachment
        ? sanitizeHttpUrlOrEmpty(
            `https://alljobs.teletalk.com.bd/media/${String(n.attachment).replace(/^\/+/, '')}`
          )
        : '';
      const embeddedUrl = extractSpecificUrlFromHtml(n.description);
      const directUrl = embeddedUrl || attachmentUrl || targetPortal;

      out.push({
        id: makeCircularId(`alljobs-notice-${noticeId || title}`),
        title,
        organization: orgName,
        category: detectCategory(title, 'govt'),
        circularKind: kind,
        vacancies: '',
        qualification: '',
        salaryGrade: '',
        applicationFee: '',
        startDate: n.published_at ? toIsoDate(n.published_at, 0) : '',
        deadline: toIsoDate(n.deadline_date || '', 15),
        applyUrl: directUrl,
        sourceUrl: attachmentUrl || embeddedUrl || targetPortal,
        sourceName: 'Alljobs Notice',
        syncSourceId: source.id,
        summary: cleanText(n.description && n.description !== 'TRC' ? String(n.description) : title, 2500),
        featured: Boolean(n.is_urgent),
        active: true,
        authorUid: 'system-sync',
        authorName: 'Alljobs Auto Sync',
        createdAt: String(n.published_at || n.created_at || nowIso),
      });
    }
  } catch (err) {
    console.warn('Alljobs notices sync warning:', err instanceof Error ? err.message : err);
  }

  if (out.length === 0) {
    throw new Error('Alljobs থেকে কোনো বিজ্ঞপ্তি পাওয়া যায়নি।');
  }

  return out;
}

function extractBdjobsPublicToken(html: string): string {
  const scriptMatch = html.match(/<script[^>]*\bid=["']ng-state["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!scriptMatch?.[1]) return '';
  try {
    const parsed = JSON.parse(scriptMatch[1]) as Record<string, unknown>;
    const tokenObj = parsed?.['public-jobs-token'] as { token?: unknown } | undefined;
    if (tokenObj && typeof tokenObj.token === 'string' && tokenObj.token.trim()) {
      return tokenObj.token.trim();
    }
    for (const val of Object.values(parsed)) {
      if (val && typeof val === 'object' && typeof (val as { token?: unknown }).token === 'string') {
        const candidate = String((val as { token?: unknown }).token).trim();
        if (candidate.split('.').length === 3) return candidate;
      }
    }
  } catch {
    // ignore malformed ng-state JSON
  }
  return '';
}

async function syncBdjobs(
  source: SyncSourceDescriptor,
  finalUrl: string,
  html: string
): Promise<JobCircular[]> {
  const token = extractBdjobsPublicToken(html);
  if (!token) {
    throw new Error('Bdjobs পাবলিক টোকেন পাওয়া যায়নি।');
  }

  let isGovt = source.defaultKind === 'govt';
  let orgParam = '';
  try {
    const u = new URL(finalUrl);
    const reqType = (u.searchParams.get('requestType') || '').trim().toLowerCase();
    const explicitOrg = (u.searchParams.get('org') || '').trim();
    if (reqType === 'government' || explicitOrg === '1') {
      isGovt = true;
      orgParam = '&org=1';
    } else if (explicitOrg && /^\d+$/.test(explicitOrg)) {
      orgParam = `&org=${explicitOrg}`;
    } else if (isGovt) {
      orgParam = '&org=1';
    }
  } catch {
    if (isGovt) orgParam = '&org=1';
  }

  const apiUrl = `https://api.bdjobs.com/jobs/api/v1/JobSearch/GetJobSearch?pg=1&rpp=40&ToggleJobs=true${orgParam}`;
  const validatedApi = await validateSafeExternalUrl(apiUrl);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  let rawJsonText = '';
  try {
    const resp = await fetch(validatedApi.toString(), {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        'Accept-Language': 'bn-BD,bn;q=0.9,en-US;q=0.8,en;q=0.7',
        'User-Agent': 'Mozilla/5.0 (compatible; JobExamProCircularBot/1.0)',
      },
    });
    if (!resp.ok) {
      throw new Error(`Bdjobs API HTTP ${resp.status}`);
    }
    rawJsonText = await resp.text();
  } finally {
    clearTimeout(timer);
  }

  const parsed = JSON.parse(rawJsonText) as {
    data?: Array<Record<string, unknown>>;
  };
  const rows = Array.isArray(parsed?.data) ? parsed.data : [];
  const out: JobCircular[] = [];
  const nowIso = new Date().toISOString();

  for (const j of rows) {
    const jobId = String(j.Jobid || '').trim();
    const titleBn = cleanText(j.JobTitleBng || '', 220);
    const titleEn = cleanText(j.jobTitle || '', 220);
    const title = titleBn || titleEn;
    if (!title) continue;

    const orgName = cleanText(j.companyName || (isGovt ? 'সরকারি প্রতিষ্ঠান' : source.name), 200);
    const detailUrl = jobId
      ? `https://bdjobs.com/h/details/${encodeURIComponent(jobId)}`
      : sanitizeHttpUrlOrEmpty(finalUrl) || 'https://bdjobs.com/h/jobs?requestType=government';

    const vacCount = Number(j.Vacancies);
    const vacancies = Number.isFinite(vacCount) && vacCount > 0 ? cleanText(`${vacCount} টি`, 80) : '';

    const eduRec = cleanText(j.eduRec || '', 400);
    const qualification = eduRec || (titleBn && titleEn && titleBn !== titleEn ? titleEn : '');

    const rawSalary = String(j.Salary || '').trim();
    const salaryGrade =
      !rawSalary || rawSalary === '--'
        ? ''
        : rawSalary.toLowerCase() === 'negotiable'
          ? 'আলোচনা সাপেক্ষে'
          : cleanText(rawSalary, 120);

    const startDate = j.publishDate ? toIsoDate(j.publishDate, 0) : '';
    const deadline = toIsoDate(j.deadlineDB || j.deadline || '', 21);

    const loc = cleanText(j.location || '', 120);
    const exp = cleanText(j.experience && String(j.experience).trim().toUpperCase() !== 'NA' ? j.experience : '', 120);
    const jobType = cleanText(j.JobType || '', 80);

    const summaryParts = [
      `${orgName} — পদ: ${title}`,
      vacancies ? `পদসংখ্যা: ${vacancies}` : '',
      loc ? `কর্মস্থল: ${loc}` : '',
      jobType ? `ধরন: ${jobType}` : '',
      exp ? `অভিজ্ঞতা: ${exp}` : '',
      eduRec ? `শিক্ষাগত যোগ্যতা: ${eduRec}` : '',
    ].filter(Boolean);

    let createdAtIso = nowIso;
    if (startDate) {
      const parsedCreated = new Date(`${startDate}T08:00:00+06:00`);
      if (!Number.isNaN(parsedCreated.getTime())) {
        createdAtIso = parsedCreated.toISOString();
      }
    }

    const combinedText = `${title} ${titleEn} ${orgName}`;
    out.push({
      id: makeCircularId(`bdjobs-${jobId || title}-${orgName}`),
      title,
      organization: orgName,
      category: detectCategory(combinedText, isGovt ? 'govt' : source.defaultCategory),
      circularKind: isGovt ? 'govt' : detectCircularKind(combinedText, source.defaultKind),
      vacancies,
      qualification,
      salaryGrade,
      applicationFee: '',
      startDate,
      deadline,
      applyUrl: detailUrl,
      sourceUrl: detailUrl,
      sourceName: source.name.slice(0, 160) || 'Bdjobs (সরকারি চাকরি)',
      syncSourceId: source.id,
      summary: cleanText(`${summaryParts.join(' · ')}।`, 2500),
      featured: false,
      active: true,
      authorUid: 'system-sync',
      authorName: 'Bdjobs Auto Sync',
      createdAt: createdAtIso,
    });
  }

  if (out.length === 0) {
    throw new Error('Bdjobs থেকে কোনো চলমান বিজ্ঞপ্তি পাওয়া যায়নি।');
  }

  return out;
}

function parseRssOrAtom(xml: string, source: SyncSourceDescriptor): JobCircular[] {
  const out: JobCircular[] = [];
  const items = xml.match(/<(?:item|entry)\b[^>]*>[\s\S]*?<\/(?:item|entry)>/gi) || [];
  const nowIso = new Date().toISOString();

  for (const itemXml of items.slice(0, 30)) {
    const titleMatch = itemXml.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    const linkMatch =
      itemXml.match(/<link\b[^>]*href=["']([^"']+)["']/i) ||
      itemXml.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i);
    const descMatch = itemXml.match(/<(?:description|summary|content)\b[^>]*>([\s\S]*?)<\/(?:description|summary|content)>/i);
    const dateMatch = itemXml.match(/<(?:pubDate|published|updated)\b[^>]*>([\s\S]*?)<\/(?:pubDate|published|updated)>/i);

    const title = cleanText(titleMatch?.[1] || '', 220);
    const link = sanitizeHttpUrlOrEmpty(cleanText(linkMatch?.[1] || '', 600), source.url);
    if (!title || title.length < 6) continue;

    const summary = cleanText(descMatch?.[1] || '', 2500);
    const deadline = toIsoDate(summary || dateMatch?.[1] || '', 21);

    out.push({
      id: makeCircularId(`${source.id}-${link || title}`),
      title,
      organization: source.name,
      category: detectCategory(`${title} ${summary}`, source.defaultCategory),
      circularKind: detectCircularKind(`${title} ${summary}`, source.defaultKind),
      vacancies: '',
      qualification: '',
      salaryGrade: '',
      applicationFee: '',
      startDate: dateMatch?.[1] ? toIsoDate(dateMatch[1], 0) : '',
      deadline,
      applyUrl: link || source.url,
      sourceUrl: link || source.url,
      sourceName: source.name.slice(0, 160),
      syncSourceId: source.id,
      summary,
      featured: false,
      active: true,
      authorUid: 'system-sync',
      authorName: 'Auto Sync',
      createdAt: nowIso,
    });
  }
  return out;
}

function parseJsonFeed(rawBody: string, source: SyncSourceDescriptor): JobCircular[] {
  const parsed = JSON.parse(rawBody) as unknown;
  const rows: Array<Record<string, unknown>> = Array.isArray(parsed)
    ? (parsed as Array<Record<string, unknown>>)
    : parsed && typeof parsed === 'object'
      ? ((
          (parsed as Record<string, unknown>).jobs ||
          (parsed as Record<string, unknown>).govtJobs ||
          (parsed as Record<string, unknown>).data ||
          (parsed as Record<string, unknown>).items ||
          (parsed as Record<string, unknown>).posts ||
          []
        ) as Array<Record<string, unknown>>)
      : [];
  const out: JobCircular[] = [];
  const nowIso = new Date().toISOString();

  for (const row of rows.slice(0, 35)) {
    const titleObj = row.title as { rendered?: string } | string | undefined;
    const rawTitle =
      typeof titleObj === 'object' && titleObj !== null
        ? titleObj.rendered
        : row.job_title_bn || row.job_title || row.title || row.name;
    const title = cleanText(rawTitle || '', 220);
    if (!title || title.length < 5) continue;

    const org = cleanText(row.organization || row.company || row.org || source.name, 200);
    const rawLink = row.applyUrl || row.application_site || row.link || row.url || source.url;
    const link = sanitizeHttpUrlOrEmpty(rawLink, source.url) || source.url;
    const deadline = toIsoDate(row.deadline || row.deadline_date || row.lastDate || '', 21);

    out.push({
      id: makeCircularId(`${source.id}-${String(row.id || link)}-${title}`),
      title,
      organization: org,
      category: detectCategory(`${title} ${org}`, source.defaultCategory),
      circularKind: detectCircularKind(title, source.defaultKind),
      vacancies: cleanText(row.vacancies || row.vacancy || '', 80),
      qualification: cleanText(row.qualification || '', 400),
      salaryGrade: cleanText(row.salaryGrade || row.salary || '', 120),
      applicationFee: cleanText(row.applicationFee || row.fee || '', 120),
      startDate: row.startDate ? toIsoDate(row.startDate, 0) : '',
      deadline,
      applyUrl: link,
      sourceUrl: sanitizeHttpUrlOrEmpty(row.sourceUrl || row.link || link, source.url) || source.url,
      sourceName: source.name.slice(0, 160),
      syncSourceId: source.id,
      summary: cleanText(
        (row.excerpt as { rendered?: string } | undefined)?.rendered || row.summary || row.description || '',
        2500
      ),
      featured: false,
      active: true,
      authorUid: 'system-sync',
      authorName: 'Auto Sync',
      createdAt: nowIso,
    });
  }
  return out;
}

function parseGenericHtml(html: string, finalUrl: string, source: SyncSourceDescriptor): JobCircular[] {
  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ');

  const anchors: Array<{ href: string; text: string; context: string }> = [];
  const anchorRe = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = anchorRe.exec(stripped)) !== null) {
    const href = match[1].trim();
    if (!href || href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('mailto:')) {
      continue;
    }
    const text = cleanText(match[2], 220);
    if (text.length < 10) continue;
    const ctxSlice = stripped.slice(Math.max(0, match.index - 120), Math.min(stripped.length, match.index + match[0].length + 220));
    anchors.push({ href, text, context: cleanText(ctxSlice, 400) });
  }

  const jobKeywords =
    /নিয়োগ|নিয়োগ|বিজ্ঞপ্তি|সার্কুলার|চাকরি|চাকুরী|পদ|আবেদন|প্রবেশপত্র|ফলাফল|circular|recruit|vacancy|job|career|admit|notice|result|bcs|bank|teletalk|\.pdf$/i;

  const seenUrl = new Set<string>();
  const out: JobCircular[] = [];
  const nowIso = new Date().toISOString();

  const candidates = anchors.filter((a) => jobKeywords.test(`${a.text} ${a.href}`));
  const pool = candidates.length >= 2 ? candidates : anchors.filter((a) => a.text.length >= 18);

  for (const item of pool) {
    const resolved = sanitizeHttpUrlOrEmpty(item.href, finalUrl);
    if (!resolved || seenUrl.has(resolved)) continue;
    seenUrl.add(resolved);

    const low = item.text.toLowerCase();
    if (/^(home|about|contact|login|sign in|register|privacy|terms|menu|লগইন|হোম|যোগাযোগ)$/i.test(low)) {
      continue;
    }

    const dateMatches = bnToEnDigits(item.context).match(
      /(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})/g
    );
    const deadline = dateMatches?.length ? toIsoDate(dateMatches[dateMatches.length - 1], 21) : toIsoDate('', 21);

    out.push({
      id: makeCircularId(`${source.id}-${resolved}`),
      title: item.text,
      organization: source.name,
      category: detectCategory(`${item.text} ${item.context}`, source.defaultCategory),
      circularKind: detectCircularKind(`${item.text} ${item.context}`, source.defaultKind),
      vacancies: '',
      qualification: '',
      salaryGrade: '',
      applicationFee: '',
      startDate: '',
      deadline,
      applyUrl: resolved,
      sourceUrl: resolved,
      sourceName: source.name.slice(0, 160),
      syncSourceId: source.id,
      summary: item.context !== item.text ? item.context : '',
      featured: false,
      active: true,
      authorUid: 'system-sync',
      authorName: 'Auto Sync',
      createdAt: nowIso,
    });

    if (out.length >= 25) break;
  }

  return out;
}

async function syncSingleSource(source: SyncSourceDescriptor): Promise<JobCircular[]> {
  let host = '';
  try {
    host = new URL(source.url).hostname.toLowerCase();
  } catch {
    throw new Error('অবৈধ সাইট URL।');
  }

  if (host === 'alljobs.teletalk.com.bd' || source.id === 'src-alljobs-teletalk') {
    return syncAlljobsOfficial(source);
  }

  const res = await fetchExternalSafe(source.url);
  let finalHost = '';
  try {
    finalHost = new URL(res.finalUrl).hostname.toLowerCase();
  } catch {
    finalHost = host;
  }
  if (finalHost === 'bdjobs.com' || finalHost.endsWith('.bdjobs.com')) {
    return syncBdjobs(source, res.finalUrl, res.body);
  }
  if (res.contentType.includes('application/json') || res.body.trim().startsWith('{') || res.body.trim().startsWith('[')) {
    return parseJsonFeed(res.body, source);
  }
  if (
    res.contentType.includes('xml') ||
    res.body.trim().startsWith('<?xml') ||
    /<rss\b|<feed\b/i.test(res.body.slice(0, 500))
  ) {
    return parseRssOrAtom(res.body, source);
  }
  return parseGenericHtml(res.body, res.finalUrl, source);
}

export class JobCircularSyncService {
  private readonly cachePath: string;
  private readonly sourcesPath: string;
  private readonly suppressedPath: string;
  private readonly getFirebaseConfig: () => { projectId: string; firestoreDatabaseId: string };
  private snapshot: SyncedCircularsSnapshot;
  private customSources: SyncSourceDescriptor[] = [];
  private suppressedIds: Set<string> = new Set();
  private syncingPromise: Promise<SyncedCircularsSnapshot> | null = null;
  private schedulerTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    downloadsDir: string,
    getFirebaseConfig: () => { projectId: string; firestoreDatabaseId: string }
  ) {
    fs.mkdirSync(downloadsDir, { recursive: true });
    this.cachePath = path.join(downloadsDir, 'synced-circulars.json');
    this.sourcesPath = path.join(downloadsDir, 'job-sync-sources.json');
    this.suppressedPath = path.join(downloadsDir, 'job-sync-suppressed.json');
    this.getFirebaseConfig = getFirebaseConfig;

    this.snapshot = this.readSnapshotFromDisk() || {
      lastSyncedAt: '',
      lastDhakaDate: '',
      lastTrigger: 'startup',
      scheduleLabelBn: 'প্রতিদিন সকাল ৮:০০ (বাংলাদেশ সময়)',
      autoSyncEnabled: true,
      sourceReports: [],
      circulars: [],
    };
    this.customSources = this.readSourcesFromDisk();
    this.suppressedIds = this.readSuppressedFromDisk();
  }

  private readSnapshotFromDisk(): SyncedCircularsSnapshot | null {
    try {
      if (!fs.existsSync(this.cachePath)) return null;
      const parsed = JSON.parse(fs.readFileSync(this.cachePath, 'utf8')) as SyncedCircularsSnapshot;
      if (parsed && Array.isArray(parsed.circulars)) return parsed;
    } catch {
      // ignore corrupted cache
    }
    return null;
  }

  private writeSnapshotToDisk(data: SyncedCircularsSnapshot) {
    const tmp = `${this.cachePath}.tmp-${Date.now()}`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, this.cachePath);
  }

  private readSourcesFromDisk(): SyncSourceDescriptor[] {
    try {
      if (!fs.existsSync(this.sourcesPath)) return [];
      const parsed = JSON.parse(fs.readFileSync(this.sourcesPath, 'utf8')) as SyncSourceDescriptor[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private writeSourcesToDisk(sources: SyncSourceDescriptor[]) {
    const tmp = `${this.sourcesPath}.tmp-${Date.now()}`;
    fs.writeFileSync(tmp, JSON.stringify(sources, null, 2), 'utf8');
    fs.renameSync(tmp, this.sourcesPath);
  }

  private readSuppressedFromDisk(): Set<string> {
    try {
      if (!fs.existsSync(this.suppressedPath)) return new Set();
      const parsed = JSON.parse(fs.readFileSync(this.suppressedPath, 'utf8')) as string[];
      return new Set(Array.isArray(parsed) ? parsed.map((x) => String(x)) : []);
    } catch {
      return new Set();
    }
  }

  private writeSuppressedToDisk() {
    const tmp = `${this.suppressedPath}.tmp-${Date.now()}`;
    fs.writeFileSync(tmp, JSON.stringify(Array.from(this.suppressedIds).slice(0, 1000), null, 2), 'utf8');
    fs.renameSync(tmp, this.suppressedPath);
  }

  public setCircularSuppressed(id: string, suppressed: boolean): string[] {
    const cleanId = String(id || '').trim().slice(0, 128);
    if (!cleanId) return Array.from(this.suppressedIds);
    if (suppressed) {
      this.suppressedIds.add(cleanId);
    } else {
      this.suppressedIds.delete(cleanId);
    }
    this.writeSuppressedToDisk();
    return Array.from(this.suppressedIds);
  }

  private async loadSourcesFromFirestore(): Promise<SyncSourceDescriptor[]> {
    const { projectId, firestoreDatabaseId } = this.getFirebaseConfig();
    if (!projectId) return [];
    const runQueryUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents:runQuery`;
    try {
      const resp = await fetch(runQueryUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'job_sync_sources' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'enabled' },
                op: 'EQUAL',
                value: { booleanValue: true },
              },
            },
            limit: 100,
          },
        }),
      });
      if (!resp.ok) return [];
      const rows = (await resp.json()) as Array<{
        document?: { fields?: Record<string, Record<string, unknown>> };
      }>;
      if (!Array.isArray(rows)) return [];
      const out: SyncSourceDescriptor[] = [];
      for (const row of rows) {
        const f = row.document?.fields || {};
        if (!row.document?.fields) continue;
        const enabled = f.enabled?.booleanValue !== false;
        const id = String(f.id?.stringValue || '').trim();
        const name = String(f.name?.stringValue || '').trim();
        const url = String(f.url?.stringValue || '').trim();
        if (!id || !name || !url || !enabled) continue;
        const rawKind = String(f.defaultKind?.stringValue || 'govt') as JobCircularKind;
        const rawCat = String(f.defaultCategory?.stringValue || 'govt') as JobCircularCategory;
        out.push({
          id,
          name,
          url,
          defaultKind: ['govt', 'private', 'admit_card', 'notice'].includes(rawKind) ? rawKind : 'govt',
          defaultCategory: ['bcs_psc', 'govt', 'bank', 'teacher', 'defence', 'railway', 'other'].includes(rawCat)
            ? rawCat
            : 'govt',
          enabled: true,
          isBuiltIn: Boolean(f.isBuiltIn?.booleanValue),
        });
      }
      return out;
    } catch {
      return [];
    }
  }

  public setLocalSourcesCache(sources: SyncSourceDescriptor[]) {
    this.customSources = sources.filter((s) => s && s.id && s.url);
    this.writeSourcesToDisk(this.customSources);
  }

  public purgeExpiredCirculars(now = new Date()): number {
    const before = this.snapshot.circulars.length;
    const active = this.snapshot.circulars.filter((c) => !isCircularExpiredForAutoDelete(c.deadline, now));
    const removedCount = before - active.length;
    if (removedCount > 0) {
      this.snapshot = {
        ...this.snapshot,
        circulars: active,
      };
      this.writeSnapshotToDisk(this.snapshot);
    }
    return removedCount;
  }

  public getSnapshot(): SyncedCircularsSnapshot {
    const now = new Date();
    this.purgeExpiredCirculars(now);
    return {
      ...this.snapshot,
      circulars: this.snapshot.circulars.filter(
        (c) => !this.suppressedIds.has(c.id) && !isCircularExpiredForAutoDelete(c.deadline, now)
      ),
    };
  }

  public async runSync(
    trigger: 'auto_8am' | 'manual_admin' | 'startup',
    overrideSources?: SyncSourceDescriptor[]
  ): Promise<SyncedCircularsSnapshot> {
    if (this.syncingPromise) {
      return this.syncingPromise;
    }

    this.syncingPromise = (async () => {
      try {
        const now = new Date();
        this.purgeExpiredCirculars(now);
        const cloudSources =
          overrideSources && overrideSources.length > 0
            ? overrideSources
            : await this.loadSourcesFromFirestore();

        const mergedMap = new Map<string, SyncSourceDescriptor>();
        for (const s of DEFAULT_BUILT_IN_SOURCES) {
          mergedMap.set(s.id, s);
        }
        for (const s of this.customSources) {
          if (s.enabled) mergedMap.set(s.id, s);
          else mergedMap.delete(s.id);
        }
        for (const s of cloudSources) {
          if (s.enabled) {
            mergedMap.set(s.id, s);
          } else {
            mergedMap.delete(s.id);
          }
        }

        const activeSources = Array.from(mergedMap.values()).filter((s) => s.enabled);
        const allCircularsMap = new Map<string, JobCircular>();
        const reports: SourceSyncReport[] = [];

        for (const src of activeSources) {
          const syncedAt = new Date().toISOString();
          try {
            const list = await syncSingleSource(src);
            const nonExpired = list.filter((c) => !isCircularExpiredForAutoDelete(c.deadline, now));
            for (const c of nonExpired) {
              if (!allCircularsMap.has(c.id)) {
                allCircularsMap.set(c.id, c);
              }
            }
            reports.push({
              sourceId: src.id,
              name: src.name,
              url: src.url,
              ok: true,
              count: nonExpired.length,
              syncedAt,
            });
          } catch (err) {
            reports.push({
              sourceId: src.id,
              name: src.name,
              url: src.url,
              ok: false,
              count: 0,
              error: err instanceof Error ? err.message : 'Sync failed',
              syncedAt,
            });
          }
        }

        const circulars = Array.from(allCircularsMap.values()).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );

        const dhaka = getDhakaClock(now);
        const retainedPrevious = this.snapshot.circulars.filter(
          (c) => !isCircularExpiredForAutoDelete(c.deadline, now)
        );
        const nextSnapshot: SyncedCircularsSnapshot = {
          lastSyncedAt: now.toISOString(),
          lastDhakaDate: dhaka.dateStr,
          lastTrigger: trigger,
          scheduleLabelBn: 'প্রতিদিন সকাল ৮:০০ (বাংলাদেশ সময়)',
          autoSyncEnabled: true,
          sourceReports: reports,
          circulars: circulars.length > 0 ? circulars : retainedPrevious,
        };

        this.snapshot = nextSnapshot;
        this.writeSnapshotToDisk(nextSnapshot);
        return this.getSnapshot();
      } finally {
        this.syncingPromise = null;
      }
    })();

    return this.syncingPromise;
  }

  public needsBuiltInBackfill(): boolean {
    if (this.snapshot.circulars.some((c) => c.sourceName === 'Alljobs (Teletalk)')) {
      return true;
    }
    const reportedIds = new Set((this.snapshot.sourceReports || []).map((r) => r.sourceId));
    const disabledOverride = new Set(
      this.customSources.filter((s) => !s.enabled).map((s) => s.id)
    );
    return DEFAULT_BUILT_IN_SOURCES.some(
      (s) => s.enabled && !disabledOverride.has(s.id) && !reportedIds.has(s.id)
    );
  }

  public startDailyDhakaScheduler() {
    if (this.schedulerTimer) return;

    this.purgeExpiredCirculars();

    // Initial catch-up check shortly after boot
    setTimeout(() => {
      this.purgeExpiredCirculars();
      const dhaka = getDhakaClock();
      const needsToday8AmRun = dhaka.hour >= 8 && this.snapshot.lastDhakaDate !== dhaka.dateStr;
      if (this.snapshot.circulars.length === 0 || needsToday8AmRun || this.needsBuiltInBackfill()) {
        this.runSync(needsToday8AmRun ? 'auto_8am' : 'startup').catch((err) => {
          console.warn('Initial job circular sync warning:', err instanceof Error ? err.message : err);
        });
      }
    }, 4000);

    // Check every 60s for expired circular auto-deletion and 08:00 AM Bangladesh Time (Asia/Dhaka) sync
    this.schedulerTimer = setInterval(() => {
      this.purgeExpiredCirculars();
      const dhaka = getDhakaClock();
      if (dhaka.hour >= 8 && this.snapshot.lastDhakaDate !== dhaka.dateStr) {
        this.runSync('auto_8am').catch((err) => {
          console.warn('Scheduled 8AM Dhaka job circular sync warning:', err instanceof Error ? err.message : err);
        });
      }
    }, 60_000);
  }
}

export interface JobCircularRichDetail {
  sourceType: 'alljobs' | 'bdjobs' | 'stored';
  advertisementNo?: string;
  ageLimit?: string;
  jobNature?: string;
  jobLocation?: string;
  salaryRange?: string;
  vacancies?: string;
  publishedDate?: string;
  deadline?: string;
  educationRequirements?: string;
  experience?: string;
  skillsRequired?: string;
  additionalRequirements?: string;
  jobDescription?: string;
  otherBenefits?: string;
  applyInstruction?: string;
  applyEmail?: string;
  hardCopy?: string;
  walkInInterview?: string;
  directApplyUrl?: string;
  noticePdfUrl?: string;
  noticeImageUrl?: string;
  pdfIsScanned?: boolean;
  pdfPageCount?: number;
  applicationFee?: string;
  positions?: JobCircularPosition[];
  orgWebsite?: string;
  companyAddress?: string;
  jobSource?: string;
  organizationDetails?: string;
}

const circularDetailCache = new Map<string, { expiresAt: number; data: JobCircularRichDetail }>();

function setDetailCache(key: string, data: JobCircularRichDetail) {
  if (circularDetailCache.size > 150) {
    const oldestKey = circularDetailCache.keys().next().value;
    if (oldestKey) circularDetailCache.delete(oldestKey);
  }
  circularDetailCache.set(key, {
    expiresAt: Date.now() + 10 * 60_000,
    data,
  });
}

function normalizeMatchText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/[\s\u200c\u200d.,;:()\-_/]+/g, ' ')
    .trim();
}

function looksLikeTitleTranslationOnly(postTitle: string, qual: string): boolean {
  const q = qual.trim();
  if (!q) return true;
  if (normalizeMatchText(q) === normalizeMatchText(postTitle)) return true;
  const hasEduKeywords =
    /(স্নাতক|স্নাতকোত্তর|এইচএসসি|এসএসসি|ডিপ্লোমা|অষ্টম|জেএসসি|পিএইচডি|bachelor|master|hsc|ssc|diploma|degree|honours|honors|graduate|post\s*graduate|class\s*8|b\.?sc|m\.?sc|bba|mba|b\.?a|m\.?a|b\.?com|m\.?com|pass|পাস|উত্তীর্ণ|অভিজ্ঞতা|সমমান|স্বীকৃত|বিশ্ববিদ্যালয়|বোর্ড)/i.test(
      q
    );
  if (!hasEduKeywords && q.length <= 65 && /^[A-Za-z0-9\s(),/&.\-]+$/.test(q)) {
    return true;
  }
  return false;
}

function extractFeeSnippet(text: string): string {
  if (!text) return '';
  const m = text.match(
    /(?:আবেদন\s*ফি|পরীক্ষার\s*ফি|application\s*fee|fee)[^।\n]{0,80}?([০-৯0-9,]+(?:\s*(?:\/-|টাকা|tk|taka|bdt))(?:\s*(?:ও|এবং|and|\/|,)\s*[০-৯0-9,]+\s*(?:\/-|টাকা|tk|taka|bdt))?)/i
  );
  return m ? cleanText(m[0], 160) : '';
}

function isPdfUrl(urlRaw: string): boolean {
  if (!urlRaw) return false;
  try {
    const u = new URL(urlRaw);
    return /\.pdf$/i.test(u.pathname);
  } catch {
    return /\.pdf(\?|$)/i.test(urlRaw);
  }
}

export async function fetchExternalPdfSafe(rawUrl: string): Promise<{
  buffer: Buffer;
  contentType: string;
  filename: string;
}> {
  let currentUrl = rawUrl.trim();
  const maxBytes = 20 * 1024 * 1024;
  for (let hop = 0; hop < 5; hop++) {
    const validated = await validateSafeExternalUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18000);
    let resp: Response;
    try {
      resp = await fetch(validated.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: 'application/pdf,application/octet-stream,*/*;q=0.8',
          'User-Agent': 'Mozilla/5.0 (compatible; JobExamProCircularBot/1.0)',
        },
      });

      if ([301, 302, 303, 307, 308].includes(resp.status)) {
        const location = resp.headers.get('location');
        if (!location) throw new Error('Invalid PDF redirect');
        currentUrl = new URL(location, validated.toString()).toString();
        continue;
      }

      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }

      const contentLength = Number(resp.headers.get('content-length') || 0);
      if (contentLength > maxBytes) {
        throw new Error('PDF ফাইলটি ২০MB সীমার চেয়ে বড়।');
      }

      const arrayBuf = await resp.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      if (buffer.length > maxBytes) {
        throw new Error('PDF ফাইলটি ২০MB সীমার চেয়ে বড়।');
      }

      const contentType = String(resp.headers.get('content-type') || '').toLowerCase();
      const hasPdfMagic =
        buffer.length >= 5 &&
        buffer[0] === 0x25 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x44 &&
        buffer[3] === 0x46 &&
        buffer[4] === 0x2d;

      if (!hasPdfMagic && !contentType.includes('pdf')) {
        throw new Error('লিংকটি বৈধ PDF ফাইল নয়।');
      }

      const pathname = validated.pathname || '';
      const rawName = path.basename(pathname).replace(/[^a-zA-Z0-9._\-]/g, '');
      const filename = rawName && /\.pdf$/i.test(rawName) ? rawName : 'circular.pdf';
      return {
        buffer,
        contentType: 'application/pdf',
        filename,
      };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('অতিরিক্ত রিডাইরেক্টের কারণে PDF লোড করা যায়নি।');
}

async function probePdfMetadata(pdfUrl: string): Promise<{
  pageCount?: number;
  isScanned?: boolean;
  extractedFee?: string;
}> {
  try {
    const { buffer } = await fetchExternalPdfSafe(pdfUrl);
    if (buffer.length > 10 * 1024 * 1024) {
      return {};
    }
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
    });
    const doc = await loadingTask.promise;
    try {
      const pageCount = doc.numPages;
      const samplePages = Math.min(pageCount, 3);
      let combined = '';
      for (let p = 1; p <= samplePages; p++) {
        const page = await doc.getPage(p);
        const tc = await page.getTextContent();
        const txt = (tc.items as Array<{ str?: string }>)
          .map((it) => it.str || '')
          .join(' ')
          .trim();
        combined += ` ${txt}`;
      }
      const trimmed = combined.replace(/\s+/g, ' ').trim();
      const isScanned = trimmed.length < 40;
      return {
        pageCount,
        isScanned,
        extractedFee: isScanned ? undefined : extractFeeSnippet(trimmed) || undefined,
      };
    } finally {
      await loadingTask.destroy().catch(() => undefined);
    }
  } catch {
    return {};
  }
}

function collectSiblingCircularPositions(
  target: {
    id?: string;
    title?: string;
    organization?: string;
    deadline?: string;
    applyUrl?: string;
    circularKind?: JobCircularKind;
    vacancies?: string;
    qualification?: string;
    applicationFee?: string;
    salaryGrade?: string;
    summary?: string;
  },
  pool: JobCircular[],
  fallbackFee: string,
  fallbackEdu: string
): JobCircularPosition[] {
  // 1) Parse structured Bengali "পদসমূহ: ..." list directly from the circular summary (with per-SL fees)
  const summaryPositions = parsePositionsFromSummary(target.summary, {
    fallbackFee: target.applicationFee || fallbackFee,
    fallbackQualification: target.qualification || fallbackEdu,
    fallbackSalary: target.salaryGrade,
    applyUrl: target.applyUrl,
  });
  if (summaryPositions.length >= 2) {
    return summaryPositions;
  }

  // 2) Group sibling synced circulars matching normalized org name OR same specific Teletalk/gov.bd host
  const normOrg = normalizeMatchText(target.organization || '');
  const targetAgencyHost = extractSpecificAgencyHost(target.applyUrl);
  const normApply = sanitizeHttpUrlOrEmpty(target.applyUrl);
  const specificApply =
    normApply && !isGenericPortalRoot(normApply) ? normApply.replace(/\/+$/, '').toLowerCase() : '';
  const targetDeadline = (target.deadline || '').trim();
  const matched: JobCircular[] = [];

  if (normOrg || targetAgencyHost) {
    for (const c of pool) {
      if (target.circularKind && (c.circularKind || 'govt') !== target.circularKind) continue;
      const sameOrg = Boolean(normOrg) && normalizeMatchText(c.organization) === normOrg;
      const cAgencyHost = extractSpecificAgencyHost(c.applyUrl);
      const sameAgencyHost = Boolean(targetAgencyHost) && Boolean(cAgencyHost) && cAgencyHost === targetAgencyHost;
      if (!sameOrg && !sameAgencyHost) continue;

      const cApply = sanitizeHttpUrlOrEmpty(c.applyUrl).replace(/\/+$/, '').toLowerCase();
      const sameSpecificApply =
        Boolean(specificApply) && Boolean(cApply) && cApply === specificApply;
      const sameDeadline = Boolean(targetDeadline) && c.deadline.trim() === targetDeadline;
      if (sameSpecificApply || sameAgencyHost || sameDeadline || (target.id && c.id === target.id)) {
        matched.push(c);
      }
    }
  }

  const seenNames = new Set<string>();
  const positions: JobCircularPosition[] = [];

  const pushEntry = (entry: {
    postName: string;
    vacancies?: string;
    qualification?: string;
    applicationFee?: string;
    salaryGrade?: string;
    applyUrl?: string;
  }) => {
    const cleanName = cleanText(entry.postName, 200);
    if (!cleanName) return;
    const key = normalizeMatchText(cleanName);
    if (!key || seenNames.has(key)) return;
    seenNames.add(key);

    const cleanQual = cleanText(entry.qualification || '', 500);
    const usableQual = looksLikeTitleTranslationOnly(cleanName, cleanQual) ? '' : cleanQual;
    positions.push({
      postName: cleanName,
      vacancies: cleanText(entry.vacancies || '', 80),
      qualification: usableQual || cleanText(fallbackEdu || '', 500),
      applicationFee: cleanText(entry.applicationFee || fallbackFee || '', 160),
      salaryGrade: cleanText(entry.salaryGrade || '', 120) || undefined,
      applyUrl: sanitizeHttpUrlOrEmpty(entry.applyUrl) || undefined,
    });
  };

  // Put selected post first ONLY when it isn't an umbrella title covering multiple matched sibling posts
  const skipUmbrellaTarget = matched.length >= 2 && isUmbrellaCircularTitle(target.title);
  if (target.title && !skipUmbrellaTarget) {
    if (summaryPositions.length === 1) {
      pushEntry(summaryPositions[0]);
    } else {
      pushEntry({
        postName: target.title,
        vacancies: target.vacancies,
        qualification: target.qualification,
        applicationFee: target.applicationFee,
        salaryGrade: target.salaryGrade,
        applyUrl: target.applyUrl,
      });
    }
  }

  for (const c of matched) {
    if (positions.length >= 60) break;
    if (Array.isArray(c.positions) && c.positions.length > 0) {
      for (const p of c.positions) {
        if (positions.length >= 60) break;
        pushEntry(p);
      }
    } else {
      pushEntry({
        postName: c.title,
        vacancies: c.vacancies,
        qualification: c.qualification,
        applicationFee: c.applicationFee,
        salaryGrade: c.salaryGrade,
        applyUrl: c.applyUrl,
      });
    }
  }

  return positions;
}

function extractAlljobsGovtJobId(urlRaw: string): string {
  if (!urlRaw) return '';
  try {
    const u = new URL(urlRaw);
    if (!u.hostname.toLowerCase().endsWith('alljobs.teletalk.com.bd')) return '';
    const qId = u.searchParams.get('jobId') || u.searchParams.get('id') || '';
    if (/^\d{1,12}$/.test(qId)) return qId;
    const pathMatch = u.pathname.match(/\/jobs\/government\/\d+\/(\d+)/i);
    if (pathMatch?.[1]) return pathMatch[1];
  } catch {
    // ignore invalid URL
  }
  return '';
}

function extractBdjobsJobId(urlRaw: string): string {
  if (!urlRaw) return '';
  try {
    const u = new URL(urlRaw);
    if (!u.hostname.toLowerCase().endsWith('bdjobs.com')) return '';
    const pathMatch = u.pathname.match(/\/details\/(\d{1,12})/i);
    if (pathMatch?.[1]) return pathMatch[1];
    const qId = u.searchParams.get('id') || u.searchParams.get('JobId') || '';
    if (/^\d{1,12}$/.test(qId)) return qId;
  } catch {
    // ignore invalid URL
  }
  return '';
}

export async function fetchCircularDetail(input: {
  id?: string;
  title?: string;
  organization?: string;
  deadline?: string;
  vacancies?: string;
  qualification?: string;
  applicationFee?: string;
  salaryGrade?: string;
  summary?: string;
  circularKind?: JobCircularKind;
  applyUrl?: string;
  sourceUrl?: string;
  noticePdfUrl?: string;
  syncSourceId?: string;
  allCirculars?: JobCircular[];
}): Promise<JobCircularRichDetail> {
  const applyUrl = sanitizeHttpUrlOrEmpty(input.applyUrl);
  const sourceUrl = sanitizeHttpUrlOrEmpty(input.sourceUrl);
  const explicitPdfUrl = sanitizeHttpUrlOrEmpty(input.noticePdfUrl);
  const cacheKey = `${String(input.id || '')}|${sourceUrl}|${applyUrl}|${explicitPdfUrl}`;

  const pool = Array.isArray(input.allCirculars) ? input.allCirculars : [];
  const cached = circularDetailCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    const refreshedPositions =
      pool.length > 0 || input.summary
        ? collectSiblingCircularPositions(
            {
              id: input.id,
              title: input.title,
              organization: input.organization,
              deadline: cached.data.deadline || input.deadline,
              applyUrl: cached.data.directApplyUrl || applyUrl,
              circularKind: input.circularKind,
              vacancies: cached.data.vacancies || input.vacancies,
              qualification: cached.data.educationRequirements || input.qualification,
              applicationFee: cached.data.applicationFee || input.applicationFee,
              salaryGrade: cached.data.salaryRange || input.salaryGrade,
              summary: input.summary,
            },
            pool,
            cached.data.applicationFee || input.applicationFee || '',
            cached.data.educationRequirements || ''
          )
        : cached.data.positions;
    return {
      ...cached.data,
      positions:
        refreshedPositions && refreshedPositions.length > (cached.data.positions?.length || 0)
          ? refreshedPositions
          : cached.data.positions,
    };
  }

  // 1) Alljobs Government Job Public Details
  const alljobsId = extractAlljobsGovtJobId(sourceUrl) || extractAlljobsGovtJobId(applyUrl);
  if (alljobsId) {
    try {
      const res = await fetchExternalSafe(
        `https://alljobs.teletalk.com.bd/api/v1/govt-jobs/public-details?id=${encodeURIComponent(alljobsId)}`,
        'application/json'
      );
      const parsed = JSON.parse(res.body) as { details?: Record<string, unknown> };
      const d = parsed?.details;
      if (d && typeof d === 'object') {
        const orgObj = (d.job_utilities_govtorganization || {}) as Record<string, unknown>;
        const minAge = d.min_age != null ? Number(d.min_age) : null;
        const maxAge = d.max_age != null ? Number(d.max_age) : null;
        const ageLimit =
          minAge && maxAge
            ? `${minAge} থেকে ${maxAge} বছর`
            : maxAge
              ? `সর্বোচ্চ ${maxAge} বছর`
              : '';

        const rawNoticeFile =
          d.advertisement_file || d.notice_upload || d.result_upload || d.admit_card_upload || '';
        const noticePdfUrl =
          explicitPdfUrl ||
          (rawNoticeFile
            ? sanitizeHttpUrlOrEmpty(
                `https://alljobs.teletalk.com.bd/media/${String(rawNoticeFile).replace(/^\/+/, '')}`
              )
            : sanitizeHttpUrlOrEmpty(d.notice_download_url || d.download_url)) ||
          (isPdfUrl(sourceUrl) ? sourceUrl : '');

        const noticeText = cleanMultilineText(d.notice_text || d.admit_card_text || '', 2500);
        const extractedNoticeLink = extractSpecificUrlFromHtml(
          d.notice_text || d.admit_card_text || ''
        );
        const appSite = sanitizeHttpUrlOrEmpty(d.application_site);
        const jobSourceUrl = sanitizeHttpUrlOrEmpty(d.job_source);
        const orgWebUrl = sanitizeHttpUrlOrEmpty(orgObj.website);
        const admitDownloadUrl = sanitizeHttpUrlOrEmpty(d.admit_card_download_url);

        const directApplyUrl =
          (appSite && !isGenericPortalRoot(appSite) ? appSite : '') ||
          (jobSourceUrl && !isGenericPortalRoot(jobSourceUrl) ? jobSourceUrl : '') ||
          extractedNoticeLink ||
          admitDownloadUrl ||
          (applyUrl && !isGenericPortalRoot(applyUrl) ? applyUrl : '') ||
          orgWebUrl ||
          noticePdfUrl ||
          sourceUrl;

        const pdfMeta = noticePdfUrl && isPdfUrl(noticePdfUrl) ? await probePdfMetadata(noticePdfUrl) : {};
        const detectedFee =
          input.applicationFee || extractFeeSnippet(noticeText) || pdfMeta.extractedFee || '';

        const vacancies = d.vacancy_not_specific
          ? 'নির্দিষ্ট নয়'
          : d.vacancy
            ? cleanText(`${d.vacancy} টি`, 80)
            : input.vacancies || '';

        const resolvedDeadline = d.deadline_date ? toIsoDate(d.deadline_date, 21) : input.deadline || '';
        const resolvedTitle = cleanText(d.job_title_bn || d.job_title || input.title || '', 220);
        const resolvedOrg = cleanText(orgObj.name_bn || orgObj.name || input.organization || '', 200);

        const positions = collectSiblingCircularPositions(
          {
            id: input.id,
            title: resolvedTitle,
            organization: resolvedOrg,
            deadline: resolvedDeadline,
            applyUrl: directApplyUrl,
            circularKind: input.circularKind || 'govt',
            vacancies,
            qualification: input.qualification,
            applicationFee: detectedFee,
            salaryGrade: input.salaryGrade,
          },
          pool,
          detectedFee,
          ''
        );

        const detail: JobCircularRichDetail = {
          sourceType: 'alljobs',
          advertisementNo: cleanText(d.advertisement_no || '', 120) || undefined,
          ageLimit: ageLimit || undefined,
          vacancies: vacancies || undefined,
          publishedDate: d.advertisement_published_date
            ? toIsoDate(d.advertisement_published_date, 0)
            : d.published_date
              ? toIsoDate(d.published_date, 0)
              : undefined,
          deadline: resolvedDeadline || undefined,
          directApplyUrl: directApplyUrl || undefined,
          noticePdfUrl: noticePdfUrl || undefined,
          pdfPageCount: pdfMeta.pageCount,
          pdfIsScanned: pdfMeta.isScanned,
          applicationFee: detectedFee || undefined,
          positions: positions.length > 0 ? positions : undefined,
          orgWebsite: orgWebUrl || undefined,
          jobDescription: noticeText || undefined,
          organizationDetails: cleanMultilineText(orgObj.details || '', 1600) || undefined,
        };
        setDetailCache(cacheKey, detail);
        return detail;
      }
    } catch (err) {
      console.warn('Alljobs detail fetch warning:', err instanceof Error ? err.message : err);
    }
  }

  // 2) Bdjobs Job Details
  const bdjobsId = extractBdjobsJobId(sourceUrl) || extractBdjobsJobId(applyUrl);
  if (bdjobsId) {
    try {
      const pageUrl = `https://bdjobs.com/h/details/${encodeURIComponent(bdjobsId)}`;
      const pageRes = await fetchExternalSafe(pageUrl, 'text/html');
      const token = extractBdjobsPublicToken(pageRes.body);
      if (token) {
        const apiUrl = `https://api.bdjobs.com/jobs/api/v1/JobSubsystem/JobDetails?JobId=${encodeURIComponent(
          bdjobsId
        )}`;
        const validatedApi = await validateSafeExternalUrl(apiUrl);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        let rawJson = '';
        try {
          const resp = await fetch(validatedApi.toString(), {
            method: 'GET',
            signal: controller.signal,
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: 'application/json',
              'Accept-Language': 'bn-BD,bn;q=0.9,en-US;q=0.8,en;q=0.7',
              'User-Agent': 'Mozilla/5.0 (compatible; JobExamProCircularBot/1.0)',
            },
          });
          if (resp.ok) {
            rawJson = await resp.text();
          }
        } finally {
          clearTimeout(timer);
        }

        if (rawJson) {
          const parsed = JSON.parse(rawJson) as { data?: Array<Record<string, unknown>> };
          const d = Array.isArray(parsed?.data) ? parsed.data[0] : undefined;
          if (d) {
            const rawAge = String(d.Age || '').trim();
            const rawSalary = String(d.JobSalaryRange || '').trim();
            const directExternalApply = sanitizeHttpUrlOrEmpty(d.ApplyURL);
            const instructionApplyLink =
              extractSpecificUrlFromHtml(d.ApplyInstruction) ||
              extractSpecificUrlFromHtml(d.HardCopy) ||
              extractSpecificUrlFromHtml(d.JobDescription);
            const orgWeb = sanitizeHttpUrlOrEmpty(d.CompanyWeb);
            const directApplyUrl =
              directExternalApply ||
              instructionApplyLink ||
              orgWeb ||
              pageUrl;

            const eduReq = cleanMultilineText(d.EducationRequirements || '', 1500);
            const applyInstr = cleanMultilineText(d.ApplyInstruction || '', 1800);
            const jobDesc = cleanMultilineText(d.JobDescription || '', 2500);
            const feeFound =
              input.applicationFee ||
              extractFeeSnippet(applyInstr) ||
              extractFeeSnippet(jobDesc) ||
              '';
            const vacancies =
              d.JobVacancies && Number(d.JobVacancies) > 0
                ? cleanText(`${d.JobVacancies} টি`, 80)
                : input.vacancies || '';
            const salaryRange =
              rawSalary && rawSalary !== '--'
                ? rawSalary.toLowerCase() === 'negotiable'
                  ? 'আলোচনা সাপেক্ষে'
                  : cleanText(rawSalary, 120)
                : input.salaryGrade || '';
            const noticePdfUrl =
              explicitPdfUrl ||
              (isPdfUrl(sourceUrl) ? sourceUrl : '') ||
              (isPdfUrl(directExternalApply) ? directExternalApply : '');
            const pdfMeta = noticePdfUrl && isPdfUrl(noticePdfUrl) ? await probePdfMetadata(noticePdfUrl) : {};

            const positions = collectSiblingCircularPositions(
              {
                id: input.id,
                title: input.title,
                organization: input.organization,
                deadline: d.DeadlineDB ? toIsoDate(d.DeadlineDB, 21) : input.deadline,
                applyUrl: directApplyUrl,
                circularKind: input.circularKind,
                vacancies,
                qualification: eduReq || input.qualification,
                applicationFee: feeFound || pdfMeta.extractedFee || '',
                salaryGrade: salaryRange,
              },
              pool,
              feeFound || pdfMeta.extractedFee || '',
              eduReq
            );

            const detail: JobCircularRichDetail = {
              sourceType: 'bdjobs',
              vacancies: vacancies || undefined,
              publishedDate: d.PostedOn ? cleanText(d.PostedOn, 60) : undefined,
              deadline: d.DeadlineDB ? toIsoDate(d.DeadlineDB, 21) : undefined,
              jobNature: cleanText(d.JobNature || '', 80) || undefined,
              jobLocation: cleanText(d.JobLocation || '', 160) || undefined,
              salaryRange: salaryRange || undefined,
              ageLimit: rawAge && rawAge.toLowerCase() !== 'na' ? cleanText(rawAge, 80) : undefined,
              experience: cleanText(d.experience || '', 200) || undefined,
              educationRequirements: eduReq || undefined,
              skillsRequired: cleanMultilineText(d.SkillsRequired || '', 600) || undefined,
              additionalRequirements:
                cleanMultilineText(d.AdditionJobRequirements || '', 1500) || undefined,
              jobDescription: jobDesc || undefined,
              otherBenefits:
                cleanMultilineText(d.OtherBenefits || d.JobOtherBenifits || '', 1200) || undefined,
              applyInstruction: applyInstr || undefined,
              applyEmail: cleanText(d.ApplyEmail || d.JobAppliedEmail || '', 160) || undefined,
              hardCopy: cleanMultilineText(d.HardCopy || '', 800) || undefined,
              walkInInterview: cleanMultilineText(d.WalkInInterview || '', 800) || undefined,
              directApplyUrl,
              noticePdfUrl: noticePdfUrl || undefined,
              pdfPageCount: pdfMeta.pageCount,
              pdfIsScanned: pdfMeta.isScanned,
              applicationFee: feeFound || pdfMeta.extractedFee || undefined,
              positions: positions.length > 0 ? positions : undefined,
              noticeImageUrl: sanitizeHttpUrlOrEmpty(d.JObIMage) || undefined,
              orgWebsite: orgWeb || undefined,
              companyAddress: cleanText(d.CompanyAddress || '', 240) || undefined,
              jobSource: cleanText(d.JobSource || '', 200) || undefined,
            };
            setDetailCache(cacheKey, detail);
            return detail;
          }
        }
      }
    } catch (err) {
      console.warn('Bdjobs detail fetch warning:', err instanceof Error ? err.message : err);
    }
  }

  const specificApply = applyUrl && !isGenericPortalRoot(applyUrl) ? applyUrl : '';
  const specificSource = sourceUrl && !isGenericPortalRoot(sourceUrl) ? sourceUrl : '';
  const fallbackPdfUrl =
    explicitPdfUrl ||
    (isPdfUrl(sourceUrl) ? sourceUrl : '') ||
    (isPdfUrl(applyUrl) ? applyUrl : '');
  const pdfMeta = fallbackPdfUrl && isPdfUrl(fallbackPdfUrl) ? await probePdfMetadata(fallbackPdfUrl) : {};
  const fallbackPositions = collectSiblingCircularPositions(
    {
      id: input.id,
      title: input.title,
      organization: input.organization,
      deadline: input.deadline,
      applyUrl: specificApply || applyUrl,
      circularKind: input.circularKind,
      vacancies: input.vacancies,
      qualification: input.qualification,
      applicationFee: input.applicationFee || pdfMeta.extractedFee || '',
      salaryGrade: input.salaryGrade,
      summary: input.summary,
    },
    pool,
    input.applicationFee || pdfMeta.extractedFee || '',
    ''
  );

  const fallback: JobCircularRichDetail = {
    sourceType: 'stored',
    directApplyUrl: specificApply || specificSource || applyUrl || sourceUrl || undefined,
    noticePdfUrl: fallbackPdfUrl || undefined,
    pdfPageCount: pdfMeta.pageCount,
    pdfIsScanned: pdfMeta.isScanned,
    applicationFee: input.applicationFee || pdfMeta.extractedFee || undefined,
    positions: fallbackPositions.length > 0 ? fallbackPositions : undefined,
  };
  setDetailCache(cacheKey, fallback);
  return fallback;
}
