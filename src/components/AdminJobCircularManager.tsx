import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getCircularDaysRemainingDhaka } from '../utils/jobCircularExpiry';
import { parsePositionsFromSummary } from '../utils/parseCircularPositions';
import {
  buildAppPath,
  parseAppLocation,
  pushAppUrl,
  type AdminCircularPageKey,
} from '../utils/appRouter';
import { AdminPositionsEditorTable } from './AdminPositionsEditorTable';
import type {
  JobCircular,
  JobCircularCategory,
  JobCircularKind,
  JobCircularPosition,
} from '../types';

const ALLJOBS_PORTAL_URL = 'https://alljobs.teletalk.com.bd';

interface CircularFormState {
  title: string;
  organization: string;
  circularKind: JobCircularKind;
  category: JobCircularCategory;
  vacancies: string;
  qualification: string;
  salaryGrade: string;
  applicationFee: string;
  startDate: string;
  deadline: string;
  applyUrl: string;
  sourceUrl: string;
  noticePdfUrl: string;
  sourceName: string;
  summary: string;
  featured: boolean;
  positions: JobCircularPosition[];
}

const EMPTY_FORM: CircularFormState = {
  title: '',
  organization: '',
  circularKind: 'govt',
  category: 'govt',
  vacancies: '',
  qualification: '',
  salaryGrade: '',
  applicationFee: '',
  startDate: '',
  deadline: '',
  applyUrl: '',
  sourceUrl: '',
  noticePdfUrl: '',
  sourceName: 'Alljobs (Teletalk)',
  summary: '',
  featured: false,
  positions: [],
};

interface SyncSourceFormState {
  name: string;
  url: string;
  defaultKind: JobCircularKind;
  defaultCategory: JobCircularCategory;
}

const EMPTY_SOURCE_FORM: SyncSourceFormState = {
  name: '',
  url: '',
  defaultKind: 'govt',
  defaultCategory: 'govt',
};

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

function parseDateToIso(raw: string): string {
  const clean = bnToEnDigits(raw).trim();
  const iso = clean.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }
  const dmy = clean.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return clean.slice(0, 32);
}

function detectCategoryFromText(text: string): JobCircularCategory {
  const low = text.toLowerCase();
  if (/বিসিএস|bcs|পিএসসি|bpsc/.test(low)) return 'bcs_psc';
  if (/ব্যাংক|bank|sonali|rupali|janata|agrani/.test(low)) return 'bank';
  if (/শিক্ষক|প্রাথমিক|primary|ntrca|স্কুল|কলেজ/.test(low)) return 'teacher';
  if (/পুলিশ|সেনা|নৌ|বিমান|বিজিবি|আনসার|police|army|navy|defence/.test(low)) return 'defence';
  if (/রেলওয়ে|railway/.test(low)) return 'railway';
  return 'govt';
}

function detectKindFromText(text: string): JobCircularKind {
  const low = text.toLowerCase();
  if (/প্রবেশপত্র|অ্যাডমিট|admit|আসন বিন্যাস|seat plan/.test(low)) return 'admit_card';
  if (/ফলাফল|result|সময়সূচি|স্থগিত|সংশোধনী|নোটিশ|notice/.test(low)) return 'notice';
  if (/বেসরকারি|private|ngo|company|ltd/.test(low)) return 'private';
  return 'govt';
}

function formatDhakaTime(isoStr: string, lang: 'bn' | 'en'): string {
  if (!isoStr) return lang === 'bn' ? 'এখনো সিংক হয়নি' : 'Not synced yet';
  try {
    const dt = new Date(isoStr);
    if (Number.isNaN(dt.getTime())) return isoStr;
    return dt.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US', {
      timeZone: 'Asia/Dhaka',
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return isoStr;
  }
}

export const AdminJobCircularManager: React.FC = () => {
  const {
    bn,
    lang,
    allJobCirculars,
    jobSyncSources,
    jobSyncStatus,
    syncingJobCirculars,
    syncJobCircularsNow,
    addJobSyncSource,
    toggleJobSyncSource,
    deleteJobSyncSource,
    createJobCircular,
    updateJobCircular,
    toggleJobCircularActive,
    deleteJobCircular,
    sendNotification,
    showToast,
  } = useApp();

  const [form, setForm] = useState<CircularFormState>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pasteBoxOpen, setPasteBoxOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [notifyUsers, setNotifyUsers] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [sourceForm, setSourceForm] = useState<SyncSourceFormState>(EMPTY_SOURCE_FORM);
  const [addingSource, setAddingSource] = useState(false);
  const [busySourceId, setBusySourceId] = useState<string | null>(null);
  const [saveSyncedToCloud, setSaveSyncedToCloud] = useState(false);
  const [notifyAfterSync, setNotifyAfterSync] = useState(false);
  const [listFilter, setListFilter] = useState<'all' | 'synced' | 'manual'>('all');
  const [adminPage, setAdminPage] = useState<AdminCircularPageKey>(() => {
    if (typeof window === 'undefined') return 'list';
    const parsed = parseAppLocation(window.location.pathname, window.location.search);
    return parsed.route === 'admin' && parsed.adminTab === 'circulars' && parsed.adminCircularPage
      ? parsed.adminCircularPage
      : 'list';
  });
  const [kindTab, setKindTab] = useState<'all' | JobCircularKind>(() => {
    if (typeof window === 'undefined') return 'all';
    const parsed = parseAppLocation(window.location.pathname, window.location.search);
    return parsed.route === 'admin' && parsed.adminTab === 'circulars' && parsed.adminCircularKind
      ? parsed.adminCircularKind
      : 'all';
  });
  const [batchUpdatingRows, setBatchUpdatingRows] = useState(false);

  const selectAdminPage = useCallback(
    (nextPage: AdminCircularPageKey, nextKind?: 'all' | JobCircularKind) => {
      const resolvedKind = nextKind !== undefined ? nextKind : kindTab;
      setAdminPage(nextPage);
      if (nextKind !== undefined) setKindTab(nextKind);
      pushAppUrl(
        buildAppPath('admin', {
          adminTab: 'circulars',
          adminCircularPage: nextPage,
          adminCircularKind: resolvedKind,
        }),
        { route: 'admin', adminTab: 'circulars', adminCircularPage: nextPage, adminCircularKind: resolvedKind }
      );
    },
    [kindTab]
  );

  const selectKindTab = useCallback((nextKind: 'all' | JobCircularKind) => {
    setKindTab(nextKind);
    setAdminPage('list');
    pushAppUrl(
      buildAppPath('admin', {
        adminTab: 'circulars',
        adminCircularPage: 'list',
        adminCircularKind: nextKind,
      }),
      { route: 'admin', adminTab: 'circulars', adminCircularPage: 'list', adminCircularKind: nextKind }
    );
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseAppLocation(window.location.pathname, window.location.search);
      if (parsed.route === 'admin' && parsed.adminTab === 'circulars') {
        setAdminPage(parsed.adminCircularPage || 'list');
        setKindTab(parsed.adminCircularKind || 'all');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const kindLabels: Record<JobCircularKind, string> = {
    govt: bn('সরকারি চাকরি', 'Government'),
    private: bn('বেসরকারি চাকরি', 'Private'),
    admit_card: bn('প্রবেশপত্র', 'Admit Card'),
    notice: bn('সাধারণ নোটিশ ও ফলাফল', 'Notice & Result'),
  };

  const kindTabLabels: Record<'all' | JobCircularKind, string> = {
    all: bn('সবগুলো', 'All'),
    govt: bn('সরকারি', 'Govt'),
    private: bn('বেসরকারি', 'Private'),
    admit_card: bn('প্রবেশপত্র', 'Admit'),
    notice: bn('নোটিশ ও ফল', 'Notice'),
  };

  const triggerLabel =
    jobSyncStatus.lastTrigger === 'auto_8am'
      ? bn('দৈনিক সকাল ৮:০০ অটো-সিংক', 'Daily 8:00 AM Auto-Sync')
      : jobSyncStatus.lastTrigger === 'manual_admin'
        ? bn('অ্যাডমিন ম্যানুয়াল সিংক', 'Manual Admin Sync')
        : bn('সার্ভার স্টার্টআপ সিংক', 'Startup Sync');

  const reportBySourceId = useMemo(() => {
    const map = new Map<string, (typeof jobSyncStatus.sourceReports)[number]>();
    for (const r of jobSyncStatus.sourceReports) {
      map.set(r.sourceId, r);
    }
    return map;
  }, [jobSyncStatus.sourceReports]);

  const kindCounts = useMemo(() => {
    const counts: Record<'all' | JobCircularKind, number> = {
      all: allJobCirculars.length,
      govt: 0,
      private: 0,
      admit_card: 0,
      notice: 0,
    };
    for (const c of allJobCirculars) {
      const k = c.circularKind || 'govt';
      counts[k] = (counts[k] || 0) + 1;
    }
    return counts;
  }, [allJobCirculars]);

  const filteredCirculars = useMemo(() => {
    let items = allJobCirculars;
    if (kindTab !== 'all') {
      items = items.filter((c) => (c.circularKind || 'govt') === kindTab);
    }
    if (listFilter === 'synced') {
      return items.filter((c) => c.id.startsWith('sync_') || Boolean(c.syncSourceId));
    }
    if (listFilter === 'manual') {
      return items.filter((c) => !c.id.startsWith('sync_') && !c.syncSourceId);
    }
    return items;
  }, [allJobCirculars, kindTab, listFilter]);

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addingSource || !sourceForm.name.trim() || !sourceForm.url.trim()) return;
    setAddingSource(true);
    try {
      const created = await addJobSyncSource({
        name: sourceForm.name.trim(),
        url: sourceForm.url.trim(),
        defaultKind: sourceForm.defaultKind,
        defaultCategory: sourceForm.defaultCategory,
        enabled: true,
      });
      if (created) {
        setSourceForm(EMPTY_SOURCE_FORM);
      }
    } finally {
      setAddingSource(false);
    }
  };

  const handleToggleSource = async (sourceId: string, nextEnabled: boolean) => {
    if (busySourceId) return;
    setBusySourceId(sourceId);
    try {
      await toggleJobSyncSource(sourceId, nextEnabled);
    } finally {
      setBusySourceId(null);
    }
  };

  const handleDeleteSource = async (sourceId: string) => {
    if (busySourceId) return;
    setBusySourceId(sourceId);
    try {
      await deleteJobSyncSource(sourceId);
    } finally {
      setBusySourceId(null);
    }
  };

  const handleAutoFillFromText = () => {
    const raw = pasteText.trim();
    if (!raw) return;
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const urls = Array.from(new Set(raw.match(/https?:\/\/[^\s<>)"']+/gi) || []));
    const teletalkUrl = urls.find((u) => /teletalk|alljobs/i.test(u)) || urls[0] || '';
    const pdfUrl = urls.find((u) => /\.pdf(\?|$)/i.test(u) || u !== teletalkUrl) || '';

    const extractByLabels = (labels: string[]): string => {
      for (const line of lines) {
        for (const lbl of labels) {
          const re = new RegExp(`(?:^|\\s)${lbl}\\s*[:\\-–]\\s*(.+)$`, 'i');
          const m = line.match(re);
          if (m?.[1]) return m[1].trim();
        }
      }
      return '';
    };

    const detectedTitle =
      extractByLabels(['পদের নাম', 'বিজ্ঞপ্তি', 'Post', 'Title', 'Circular']) || lines[0] || '';
    const detectedOrg =
      extractByLabels(['প্রতিষ্ঠান', 'মন্ত্রণালয়', 'অধিদপ্তর', 'Organization', 'Ministry', 'Department']) ||
      lines[1] ||
      '';
    const detectedVacancies = extractByLabels(['পদসংখ্যা', 'শূন্যপদ', 'Vacancies', 'Vacancy', 'Posts']);
    const detectedQual = extractByLabels(['শিক্ষাগত যোগ্যতা', 'যোগ্যতা', 'Qualification', 'Education']);
    const detectedSalary = extractByLabels(['বেতন', 'গ্রেড', 'Salary', 'Grade', 'Pay Scale']);
    const detectedFee = extractByLabels(['আবেদন ফি', 'ফি', 'Application Fee', 'Fee']);
    const detectedStart = extractByLabels(['শুরুর তারিখ', 'আবেদন শুরু', 'Start Date', 'Application Start']);
    const detectedEnd = extractByLabels(['শেষ তারিখ', 'আবেদনের শেষ তারিখ', 'Deadline', 'Last Date', 'End Date']);

    let finalDeadline = detectedEnd ? parseDateToIso(detectedEnd) : '';
    if (!finalDeadline) {
      const dateMatches = bnToEnDigits(raw).match(/(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})/g);
      if (dateMatches && dateMatches.length > 0) {
        finalDeadline = parseDateToIso(dateMatches[dateMatches.length - 1]);
      }
    }

    const nextFee = (detectedFee || '').slice(0, 120);
    const nextQual = (detectedQual || '').slice(0, 400);
    const nextSalary = (detectedSalary || '').slice(0, 120);
    const nextApply = (teletalkUrl || '').slice(0, 600);
    const parsedFromPaste = parsePositionsFromSummary(raw, {
      fallbackFee: nextFee,
      fallbackQualification: nextQual,
      fallbackSalary: nextSalary,
      applyUrl: nextApply,
    });

    setForm((prev) => ({
      ...prev,
      title: (detectedTitle || prev.title).slice(0, 220),
      organization: (detectedOrg || prev.organization).slice(0, 200),
      circularKind: detectKindFromText(raw),
      category: detectCategoryFromText(raw),
      vacancies: (detectedVacancies || prev.vacancies).slice(0, 80),
      qualification: nextQual || prev.qualification,
      salaryGrade: nextSalary || prev.salaryGrade,
      applicationFee: nextFee || prev.applicationFee,
      startDate: (detectedStart ? parseDateToIso(detectedStart) : prev.startDate).slice(0, 32),
      deadline: (finalDeadline || prev.deadline).slice(0, 32),
      applyUrl: nextApply || prev.applyUrl,
      sourceUrl: (pdfUrl || prev.sourceUrl).slice(0, 600),
      noticePdfUrl: (/\.pdf(\?|$)/i.test(pdfUrl) ? pdfUrl : prev.noticePdfUrl).slice(0, 600),
      summary: raw.slice(0, 2500),
      positions: parsedFromPaste.length > 0 ? parsedFromPaste : prev.positions,
    }));

    setPasteBoxOpen(false);
    showToast(
      bn('পেস্ট করা টেক্সট থেকে তথ্য অটো-ফিলাপ করা হয়েছে! প্রয়োজন হলে মিলিয়ে নিন।', 'Auto-filled fields from pasted text!'),
      'success'
    );
  };

  const summaryExtractedPositions = useMemo(
    () =>
      parsePositionsFromSummary(form.summary, {
        fallbackFee: form.applicationFee,
        fallbackQualification: form.qualification,
        fallbackSalary: form.salaryGrade,
        applyUrl: form.applyUrl,
      }),
    [form.summary, form.applicationFee, form.qualification, form.salaryGrade, form.applyUrl]
  );

  const handleExtractPositionsFromSummary = () => {
    if (summaryExtractedPositions.length === 0) return;
    setForm((prev) => ({ ...prev, positions: summaryExtractedPositions }));
    showToast(
      bn(
        `সারাংশ থেকে ${summaryExtractedPositions.length} টি পদ টেবিলে বসানো হয়েছে।`,
        `Populated ${summaryExtractedPositions.length} rows from summary.`
      ),
      'success'
    );
  };

  const handleBulkImportPositions = (rawText: string): boolean => {
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) return false;
    const imported: JobCircularPosition[] = [];
    for (const line of lines) {
      const cols = line.includes('|')
        ? line.split('|')
        : line.includes('\t')
          ? line.split('\t')
          : line.split(/[,;]/);
      const postName = (cols[0] || '').trim().slice(0, 200);
      if (!postName) continue;
      if (/^(পদের\s*নাম|post\s*name|sl|ক্র\.?)$/i.test(postName)) continue;
      const rawApply = (cols[5] || '').trim().slice(0, 600);
      imported.push({
        postName,
        vacancies: (cols[1] || '').trim().slice(0, 80),
        qualification: (cols[2] || '').trim().slice(0, 500),
        applicationFee: (cols[3] || '').trim().slice(0, 160),
        salaryGrade: (cols[4] || '').trim().slice(0, 120) || undefined,
        applyUrl: /^https?:\/\/.+/i.test(rawApply) ? rawApply : undefined,
      });
    }
    if (!imported.length) {
      showToast(
        bn(
          'সঠিক ফরম্যাটে পদ পাওয়া যায়নি। প্রতি লাইনে লিখুন: পদের নাম | পদসংখ্যা | যোগ্যতা | আবেদন ফি',
          'No valid rows found. Use format: Post | Vacancies | Eligibility | Fee'
        ),
        'error'
      );
      return false;
    }
    setForm((prev) => ({
      ...prev,
      positions: [...prev.positions, ...imported].slice(0, 60),
    }));
    showToast(
      bn(`${imported.length} টি পদ টেবিলে যুক্ত করা হয়েছে।`, `Imported ${imported.length} rows into table.`),
      'success'
    );
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || !form.title.trim() || !form.organization.trim() || !form.deadline.trim()) return;
    setSaving(true);
    const cleanedPositions = form.positions
      .map((p) => {
        const cleanApply = (p.applyUrl || '').trim().slice(0, 600);
        return {
          postName: p.postName.trim().slice(0, 200),
          vacancies: p.vacancies.trim().slice(0, 80),
          qualification: p.qualification.trim().slice(0, 500),
          applicationFee: p.applicationFee.trim().slice(0, 160),
          ...(p.salaryGrade?.trim() ? { salaryGrade: p.salaryGrade.trim().slice(0, 120) } : {}),
          ...(cleanApply && /^https?:\/\/.+/i.test(cleanApply) ? { applyUrl: cleanApply } : {}),
        };
      })
      .filter((p) => p.postName.length > 0)
      .slice(0, 60);

    try {
      if (editingId) {
        const ok = await updateJobCircular(editingId, {
          ...form,
          positions: cleanedPositions,
          active: true,
        });
        if (ok) {
          setEditingId(null);
          setForm(EMPTY_FORM);
          selectAdminPage('list');
        }
      } else {
        const createdId = await createJobCircular({
          ...form,
          positions: cleanedPositions,
          active: true,
        });
        if (createdId) {
          if (notifyUsers) {
            await sendNotification({
              title: `নতুন জব সার্কুলার: ${form.title.trim().slice(0, 120)}`,
              message: `${form.organization.trim()} — আবেদনের শেষ তারিখ: ${form.deadline.trim()}। বিস্তারিত দেখতে ক্লিক করুন।`.slice(
                0,
                990
              ),
              category: 'announcement',
              targetSegmentId: 'all',
              actionRoute: 'job_circulars',
            });
          }
          setForm(EMPTY_FORM);
          selectAdminPage('list');
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (item: JobCircular) => {
    setEditingId(item.id);
    const storedPositions = Array.isArray(item.positions)
      ? item.positions.map((p) => ({ ...p }))
      : [];
    const autoParsedPositions =
      storedPositions.length === 0
        ? parsePositionsFromSummary(item.summary, {
            fallbackFee: item.applicationFee,
            fallbackQualification: item.qualification,
            fallbackSalary: item.salaryGrade,
            applyUrl: item.applyUrl,
          })
        : [];
    setForm({
      title: item.title,
      organization: item.organization,
      circularKind: item.circularKind || 'govt',
      category: item.category,
      vacancies: item.vacancies,
      qualification: item.qualification,
      salaryGrade: item.salaryGrade,
      applicationFee: item.applicationFee,
      startDate: item.startDate,
      deadline: item.deadline,
      applyUrl: item.applyUrl,
      sourceUrl: item.sourceUrl,
      noticePdfUrl: item.noticePdfUrl || '',
      sourceName: item.sourceName || 'Alljobs (Teletalk)',
      summary: item.summary,
      featured: item.featured,
      positions: storedPositions.length > 0 ? storedPositions : autoParsedPositions,
    });
    selectAdminPage('editor');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggle = async (id: string, nextActive: boolean) => {
    if (busyId) return;
    setBusyId(id);
    try {
      await toggleJobCircularActive(id, nextActive);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (busyId) return;
    setBusyId(id);
    try {
      const ok = await deleteJobCircular(id);
      if (ok) {
        setConfirmDeleteId(null);
        if (editingId === id) {
          setEditingId(null);
          setForm(EMPTY_FORM);
        }
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleBatchUpdateCircularRows = async () => {
    if (batchUpdatingRows) return;
    const targets = allJobCirculars.filter(
      (c) => !c.id.startsWith('sync_') && (kindTab === 'all' || (c.circularKind || 'govt') === kindTab)
    );
    if (targets.length === 0) {
      showToast(
        bn('আপডেট করার মতো ম্যানুয়াল সার্কুলার পাওয়া যায়নি।', 'No stored circulars found to update.'),
        'error'
      );
      return;
    }

    setBatchUpdatingRows(true);
    let updatedCount = 0;
    let skippedCount = 0;

    try {
      for (const item of targets) {
        const currentPositions = Array.isArray(item.positions) ? item.positions : [];
        const parsedSummary = parsePositionsFromSummary(item.summary, {
          fallbackFee: item.applicationFee,
          fallbackQualification: item.qualification,
          fallbackSalary: item.salaryGrade,
          applyUrl: item.applyUrl,
        });

        type FetchedDetailPayload = {
          positions?: JobCircularPosition[];
          applicationFee?: string;
          educationRequirements?: string;
          salaryRange?: string;
          vacancies?: string;
          noticePdfUrl?: string;
        };

        let detail: FetchedDetailPayload | null = null;

        try {
          const resp = await fetch('/api/job-circulars/detail', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: item.id,
              title: item.title,
              organization: item.organization,
              deadline: item.deadline,
              vacancies: item.vacancies,
              qualification: item.qualification,
              applicationFee: item.applicationFee,
              salaryGrade: item.salaryGrade,
              summary: item.summary,
              circularKind: item.circularKind || 'govt',
              applyUrl: item.applyUrl,
              sourceUrl: item.sourceUrl,
              noticePdfUrl: item.noticePdfUrl || '',
            }),
          });
          if (resp.ok) {
            const json = (await resp.json()) as { detail?: FetchedDetailPayload };
            detail = json?.detail ?? null;
          }
        } catch {
          // continue with local summary parsing
        }

        const resolvedDetail = detail as FetchedDetailPayload | null;
        const fetchedPositions = Array.isArray(resolvedDetail?.positions)
          ? resolvedDetail.positions
          : [];
        const bestFee = (item.applicationFee || resolvedDetail?.applicationFee || '').trim();
        const bestQual = (item.qualification || resolvedDetail?.educationRequirements || '').trim();
        const bestSalary = (item.salaryGrade || resolvedDetail?.salaryRange || '').trim();
        const bestVacancies = (item.vacancies || resolvedDetail?.vacancies || '').trim();
        const bestPdf = (item.noticePdfUrl || resolvedDetail?.noticePdfUrl || '').trim();

        let nextPositions = currentPositions;
        if (currentPositions.length < 2 && parsedSummary.length >= 2) {
          nextPositions = parsedSummary;
        } else if (currentPositions.length < 2 && fetchedPositions.length >= 2) {
          nextPositions = fetchedPositions;
        } else if (currentPositions.length === 0 && parsedSummary.length === 1) {
          nextPositions = parsedSummary;
        } else if (currentPositions.length === 0 && fetchedPositions.length >= 1) {
          nextPositions = fetchedPositions;
        }

        // Fill blank per-row fee/qual/salary using real fetched values where present
        const sanitizedNext = nextPositions
          .map((p) => {
            const cleanApply = (p.applyUrl || '').trim().slice(0, 600);
            const fee = (p.applicationFee || bestFee).trim().slice(0, 160);
            const qual = (p.qualification || bestQual).trim().slice(0, 500);
            const sal = (p.salaryGrade || bestSalary).trim().slice(0, 120);
            return {
              postName: p.postName.trim().slice(0, 200),
              vacancies: (p.vacancies || '').trim().slice(0, 80),
              qualification: qual,
              applicationFee: fee,
              ...(sal ? { salaryGrade: sal } : {}),
              ...(cleanApply && /^https?:\/\/.+/i.test(cleanApply) ? { applyUrl: cleanApply } : {}),
            };
          })
          .filter((p) => p.postName.length > 0)
          .slice(0, 60);

        const changed =
          sanitizedNext.length !== currentPositions.length ||
          JSON.stringify(sanitizedNext) !== JSON.stringify(currentPositions) ||
          bestFee !== (item.applicationFee || '').trim() ||
          bestQual !== (item.qualification || '').trim() ||
          bestSalary !== (item.salaryGrade || '').trim() ||
          bestVacancies !== (item.vacancies || '').trim() ||
          bestPdf !== (item.noticePdfUrl || '').trim();

        if (!changed) {
          skippedCount += 1;
          continue;
        }

        const ok = await updateJobCircular(item.id, {
          title: item.title,
          organization: item.organization,
          category: item.category,
          circularKind: item.circularKind || 'govt',
          vacancies: bestVacancies,
          qualification: bestQual,
          salaryGrade: bestSalary,
          applicationFee: bestFee,
          startDate: item.startDate,
          deadline: item.deadline,
          applyUrl: item.applyUrl,
          sourceUrl: item.sourceUrl,
          sourceName: item.sourceName,
          noticePdfUrl: bestPdf,
          summary: item.summary,
          featured: item.featured,
          active: item.active,
          positions: sanitizedNext,
        });
        if (ok) updatedCount += 1;
        else skippedCount += 1;
      }

      showToast(
        bn(
          `${updatedCount} টি সার্কুলারের পদের তথ্য আপডেট হয়েছে${skippedCount ? ` (${skippedCount} টি অপরিবর্তিত)` : ''}।`,
          `Updated ${updatedCount} circulars${skippedCount ? ` (${skippedCount} unchanged)` : ''}.`
        ),
        updatedCount > 0 ? 'success' : 'error'
      );
    } finally {
      setBatchUpdatingRows(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Dedicated Sub-Page Switcher for Admin Job Circular Manager */}
      <nav
        aria-label={bn('সার্কুলার ম্যানেজমেন্ট পেজসমূহ', 'Circular management pages')}
        className="flex flex-wrap items-center gap-2 bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-2"
      >
        <button
          type="button"
          onClick={() => selectAdminPage('list')}
          className={`flex-1 min-w-[110px] min-h-[40px] px-3 py-2 rounded-xl text-xs sm:text-sm font-extrabold border transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
            adminPage === 'list'
              ? 'bg-emerald-600 border-emerald-400 text-white'
              : 'bg-[#062317] border-[#1e5c42]/70 text-slate-300 hover:text-white'
          }`}
        >
          <Briefcase className="w-4 h-4 shrink-0" />
          <span>{bn(`তালিকা (${allJobCirculars.length})`, `List (${allJobCirculars.length})`)}</span>
        </button>

        <button
          type="button"
          onClick={() => selectAdminPage('editor')}
          className={`flex-1 min-w-[120px] min-h-[40px] px-3 py-2 rounded-xl text-xs sm:text-sm font-extrabold border transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
            adminPage === 'editor'
              ? 'bg-purple-600 border-purple-400 text-white'
              : 'bg-[#062317] border-[#1e5c42]/70 text-slate-300 hover:text-white'
          }`}
        >
          {editingId ? <Edit3 className="w-4 h-4 shrink-0" /> : <Plus className="w-4 h-4 shrink-0" />}
          <span>
            {editingId
              ? bn('এডিট মোড', 'Editing')
              : bn('নতুন যোগ / এডিট', 'Add / Edit')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => selectAdminPage('sync')}
          className={`flex-1 min-w-[120px] min-h-[40px] px-3 py-2 rounded-xl text-xs sm:text-sm font-extrabold border transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
            adminPage === 'sync'
              ? 'bg-amber-500 border-amber-300 text-slate-950'
              : 'bg-[#062317] border-[#1e5c42]/70 text-slate-300 hover:text-white'
          }`}
        >
          <RefreshCw className={`w-4 h-4 shrink-0 ${syncingJobCirculars ? 'animate-spin' : ''}`} />
          <span>
            {bn(`অটো-সিংক সাইট (${jobSyncSources.length})`, `Auto-Sync (${jobSyncSources.length})`)}
          </span>
        </button>
      </nav>

      {/* 1. Automated Daily 8:00 AM Sync & External Job Sites Page */}
      {adminPage === 'sync' && (
      <section className="bg-[#0b3624] border border-emerald-500/35 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 flex items-center justify-center shrink-0">
              <RefreshCw className={`w-5 h-5 ${syncingJobCirculars ? 'animate-spin' : ''}`} />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                {bn(
                  'Alljobs, Bdjobs ও অন্যান্য জব সাইট সিংক (প্রতিদিন সকাল ৮:০০ অটো-সিংক)',
                  'Alljobs, Bdjobs & External Job Site Sync (Daily 8:00 AM Auto-Sync)'
                )}
              </h2>
              <p className="text-xs text-slate-300 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="inline-flex items-center gap-1 text-emerald-300 font-bold">
                  <Clock className="w-3.5 h-3.5" />
                  {jobSyncStatus.scheduleLabelBn}
                </span>
                <span className="text-slate-500">·</span>
                <span>
                  {bn('সর্বশেষ সিংক:', 'Last sync:')} {formatDhakaTime(jobSyncStatus.lastSyncedAt, lang)}
                </span>
                <span className="text-slate-500">·</span>
                <span className="text-amber-300 font-semibold">{triggerLabel}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={syncingJobCirculars}
            onClick={() =>
              void syncJobCircularsNow({
                saveToFirestore: saveSyncedToCloud,
                notifyUsers: notifyAfterSync,
              })
            }
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 disabled:opacity-60 whitespace-nowrap shrink-0 transition-colors"
          >
            {syncingJobCirculars ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            <span>
              {syncingJobCirculars
                ? bn('সব সাইট থেকে সিংক হচ্ছে...', 'Syncing all sites...')
                : bn('এখনই সব সাইট সিংক করুন', 'Sync All Sites Now')}
            </span>
          </button>
        </div>

        {/* Sync Options */}
        <div className="flex flex-wrap items-center gap-4 px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#174a35]/80 text-xs">
          <label className="inline-flex items-center gap-2 text-slate-200 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={saveSyncedToCloud}
              onChange={(e) => setSaveSyncedToCloud(e.target.checked)}
              className="rounded border-[#1e5c42] bg-[#0b3624] text-emerald-400"
            />
            <span>
              {bn(
                'নতুন সিংককৃত সার্কুলার Firebase ডাটাবেজেও কপি করুন (ঐচ্ছিক)',
                'Also save newly synced circulars to Firestore (optional)'
              )}
            </span>
          </label>
          <label className="inline-flex items-center gap-2 text-amber-200 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={notifyAfterSync}
              onChange={(e) => setNotifyAfterSync(e.target.checked)}
              className="rounded border-[#1e5c42] bg-[#0b3624] text-amber-400"
            />
            <span>{bn('সিংক শেষে ইউজারদের নোটিফিকেশন পাঠান', 'Notify all users after sync')}</span>
          </label>
        </div>

        {/* Configured External Sources List */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-xs sm:text-sm font-extrabold text-slate-200 flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-emerald-300" />
              <span>
                {bn(
                  `যুক্ত জব সার্কুলার ওয়েবসাইটসমূহ (${jobSyncSources.length})`,
                  `Configured Job Circular Websites (${jobSyncSources.length})`
                )}
              </span>
            </h3>
            <span className="text-[11px] text-slate-400">
              {bn(
                'সক্রিয় সাইটগুলো প্রতিদিন সকাল ৮:০০ টায় একবার স্বয়ংক্রিয়ভাবে সিংক হবে',
                'Enabled sites sync automatically once daily at 8:00 AM Bangladesh Time'
              )}
            </span>
          </div>

          <div className="space-y-2">
            {jobSyncSources.map((src) => {
              const rep = reportBySourceId.get(src.id);
              const syncOk = rep ? rep.ok : src.lastError ? false : null;
              const syncedCount = rep ? rep.count : src.lastSyncedCount;
              const syncErr = rep && !rep.ok ? rep.error : src.lastError;
              const busy = busySourceId === src.id;

              return (
                <div
                  key={src.id}
                  className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    src.enabled
                      ? 'bg-[#062317] border-[#1e5c42]/80'
                      : 'bg-[#062317]/60 border-[#174a35]/50 opacity-75'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-extrabold text-white">{src.name}</span>
                      <span className="text-slate-500">·</span>
                      <span className="text-emerald-300 font-semibold">{kindLabels[src.defaultKind]}</span>
                      {syncOk === true && (
                        <>
                          <span className="text-slate-500">·</span>
                          <span className="text-emerald-300 font-bold tabular-nums">
                            {bn(`সিংক সফল (${syncedCount ?? 0} টি)`, `Synced (${syncedCount ?? 0})`)}
                          </span>
                        </>
                      )}
                      {syncOk === false && (
                        <>
                          <span className="text-slate-500">·</span>
                          <span className="text-rose-300 font-semibold">
                            {syncErr || bn('সিংক ব্যর্থ', 'Sync failed')}
                          </span>
                        </>
                      )}
                    </div>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-indigo-300 hover:text-indigo-200 inline-flex items-center gap-1 break-all"
                    >
                      <Link2 className="w-3 h-3 shrink-0" />
                      <span>{src.url}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleSource(src.id, !src.enabled)}
                      className="px-3 py-1.5 rounded-xl bg-[#0b3624] hover:bg-[#10452f] border border-[#1e5c42]/70 text-xs font-semibold text-slate-200 inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      {src.enabled ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{src.enabled ? bn('বিরতি দিন', 'Pause') : bn('চালু করুন', 'Enable')}</span>
                    </button>

                    {!src.isBuiltIn && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDeleteSource(src.id)}
                        aria-label={bn('সাইট সরান', 'Remove source site')}
                        className="p-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 transition-colors disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Add External Job Site Form */}
        <form
          onSubmit={handleAddSource}
          className="p-4 rounded-xl bg-[#062317] border border-[#1e5c42]/75 space-y-3"
        >
          <div className="text-xs sm:text-sm font-extrabold text-white flex items-center gap-2">
            <Plus className="w-4 h-4 text-emerald-300" />
            <span>
              {bn(
                'নতুন জব সার্কুলার সাইটের লিংক যুক্ত করুন (Alljobs ব্যতীত অন্যান্য সাইট)',
                'Add Another Job Circular Website Link'
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {bn('সাইটের নাম *', 'Website Name *')}
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={sourceForm.name}
                onChange={(e) => setSourceForm({ ...sourceForm, name: e.target.value })}
                placeholder={bn('যেমন: বাংলাদেশ ব্যাংক / BPSC', 'e.g. BPSC / Bangladesh Bank')}
                className="w-full px-3 py-2 rounded-xl bg-[#0b3624] border border-[#1e5c42]/70 text-xs sm:text-sm text-white placeholder-slate-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {bn('সাইট / সার্কুলার পেজ / RSS / JSON লিংক *', 'Website / Circular URL *')}
              </label>
              <input
                type="url"
                required
                maxLength={600}
                value={sourceForm.url}
                onChange={(e) => setSourceForm({ ...sourceForm, url: e.target.value })}
                placeholder="https://erecruitment.bb.org.bd/..."
                className="w-full px-3 py-2 rounded-xl bg-[#0b3624] border border-[#1e5c42]/70 text-xs sm:text-sm text-white placeholder-slate-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {bn('ডিফল্ট বাটন ধরন', 'Default Portal Type')}
              </label>
              <select
                value={sourceForm.defaultKind}
                onChange={(e) =>
                  setSourceForm({ ...sourceForm, defaultKind: e.target.value as JobCircularKind })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#0b3624] border border-[#1e5c42]/70 text-xs sm:text-sm text-white"
              >
                <option value="govt">{bn('সরকারি চাকরি', 'Government Jobs')}</option>
                <option value="private">{bn('বেসরকারি চাকরি', 'Private Jobs')}</option>
                <option value="admit_card">{bn('প্রবেশপত্র (Admit)', 'Admit Card')}</option>
                <option value="notice">{bn('সাধারণ নোটিশ ও ফলাফল', 'Notices & Results')}</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {bn('ডিফল্ট ক্যাটাগরি', 'Default Category')}
              </label>
              <select
                value={sourceForm.defaultCategory}
                onChange={(e) =>
                  setSourceForm({
                    ...sourceForm,
                    defaultCategory: e.target.value as JobCircularCategory,
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#0b3624] border border-[#1e5c42]/70 text-xs sm:text-sm text-white"
              >
                <option value="govt">{bn('সরকারি মন্ত্রণালয়/অধিদপ্তর', 'Govt & Ministries')}</option>
                <option value="bcs_psc">{bn('বিসিএস ও পিএসসি', 'BCS & PSC')}</option>
                <option value="bank">{bn('ব্যাংক নিয়োগ', 'Bank')}</option>
                <option value="teacher">{bn('শিক্ষক নিবন্ধন ও প্রাইমারি', 'Teacher & Primary')}</option>
                <option value="defence">{bn('প্রতিরক্ষা ও পুলিশ', 'Defence & Police')}</option>
                <option value="railway">{bn('রেলওয়ে', 'Railway')}</option>
                <option value="other">{bn('অন্যান্য', 'Other')}</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
            <span className="text-[11px] text-slate-400">
              {bn(
                'নিরাপদ পাবলিক https:// বা http:// ওয়েবসাইট, JSON API, RSS ফিড অথবা সরকারি নোটিশ বোর্ডের লিংক যুক্ত করুন।',
                'Supports public https:// websites, JSON APIs, RSS/Atom feeds, and notice boards.'
              )}
            </span>
            <button
              type="submit"
              disabled={addingSource || !sourceForm.name.trim() || !sourceForm.url.trim()}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              {addingSource ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{bn('ওয়েবসাইট যুক্ত করুন', 'Add Website Source')}</span>
            </button>
          </div>
        </form>
      </section>
      )}

      {/* 2. Create / Edit Manual Job Circular Page */}
      {adminPage === 'editor' && (
      <section className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-500/20 border border-purple-400/40 text-purple-200 flex items-center justify-center shrink-0">
              <Briefcase className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                {editingId
                  ? bn('জব সার্কুলার এডিট করুন', 'Edit Job Circular')
                  : bn('নতুন জব সার্কুলার ম্যানুয়ালি যুক্ত করুন', 'Add & Publish Job Circular Manually')}
              </h2>
              <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                {bn(
                  'ম্যানুয়াল নিয়োগ বিজ্ঞপ্তি, প্রবেশপত্র নোটিশ বা ফলাফল এখানে প্রকাশ করলে জব সার্কুলার পেজের সংশ্লিষ্ট বাটনে দেখা যাবে।',
                  'Manual circulars, admit card links, or result notices published here appear in the Job Circulars portal.'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <a
              href={ALLJOBS_PORTAL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 rounded-xl bg-[#062317] hover:bg-[#10452f] border border-[#1e5c42]/80 text-xs font-bold text-emerald-200 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>{bn('Alljobs পোর্টাল খুলুন', 'Open Alljobs Portal')}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            <button
              type="button"
              onClick={() => setPasteBoxOpen((v) => !v)}
              className="px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-xs font-bold text-amber-200 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>{bn('টেক্সট পেস্ট করে অটো-ফিলাপ', 'Paste & Auto-Fill')}</span>
            </button>
          </div>
        </div>

        {/* Smart Paste Box */}
        {pasteBoxOpen && (
          <div className="p-4 rounded-xl bg-[#062317] border border-amber-400/40 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
              <Sparkles className="w-4 h-4" />
              <span>
                {bn(
                  'Alljobs বা বিজ্ঞপ্তির পুরো লেখা ও লিংক নিচে পেস্ট করে "তথ্য বের করুন" চাপুন:',
                  'Paste the circular text and links from Alljobs below, then extract:'
                )}
              </span>
            </div>
            <textarea
              rows={5}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={bn(
                'যেমন:\nপদের নাম: সহকারী পরিচালক (সাধারণ)\nপ্রতিষ্ঠান: বাংলাদেশ ব্যাংক\nপদসংখ্যা: ১০০ টি\nযোগ্যতা: স্নাতকোত্তর ডিগ্রি\nশেষ তারিখ: 2026-12-31\nhttps://erecruitment.bb.org.bd/...',
                'Paste circular details & links here...'
              )}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0b3624] border border-[#1e5c42]/70 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPasteBoxOpen(false)}
                className="px-3 py-1.5 rounded-xl bg-[#0b3624] text-xs font-semibold text-slate-300"
              >
                {bn('বন্ধ করুন', 'Close')}
              </button>
              <button
                type="button"
                onClick={handleAutoFillFromText}
                disabled={!pasteText.trim()}
                className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold disabled:opacity-50"
              >
                {bn('তথ্য বের করে ফিলাপ করুন', 'Auto-Fill Fields')}
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {bn('সার্কুলার / পদের শিরোনাম *', 'Circular / Post Title *')}
              </label>
              <input
                type="text"
                required
                maxLength={220}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder={bn('যেমন: ৪৮তম বিশেষ বিসিএস / অফিস সহকারী নিয়োগ ২০২৬', 'e.g. Assistant Director Recruitment 2026')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white placeholder-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {bn('প্রতিষ্ঠান / মন্ত্রণালয়ের নাম *', 'Organization / Ministry *')}
              </label>
              <input
                type="text"
                required
                maxLength={200}
                value={form.organization}
                onChange={(e) => setForm({ ...form, organization: e.target.value })}
                placeholder={bn('যেমন: বাংলাদেশ সরকারি কর্ম কমিশন (BPSC)', 'e.g. Bangladesh Public Service Commission')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white placeholder-slate-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {bn('সার্কুলারের ধরন (Alljobs বিভাগ)', 'Portal Section')}
              </label>
              <select
                value={form.circularKind}
                onChange={(e) => setForm({ ...form, circularKind: e.target.value as JobCircularKind })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white"
              >
                <option value="govt">{bn('সরকারি চাকরি', 'Government Jobs')}</option>
                <option value="private">{bn('বেসরকারি চাকরি', 'Private Jobs')}</option>
                <option value="admit_card">{bn('প্রবেশপত্র (Admit Card)', 'Admit Card')}</option>
                <option value="notice">{bn('সাধারণ নোটিশ ও ফলাফল', 'Notices & Results')}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {bn('বিভাগ / ক্যাটাগরি', 'Department Category')}
              </label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as JobCircularCategory })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white"
              >
                <option value="bcs_psc">{bn('বিসিএস ও পিএসসি', 'BCS & PSC')}</option>
                <option value="govt">{bn('সরকারি মন্ত্রণালয়/অধিদপ্তর', 'Govt & Ministries')}</option>
                <option value="bank">{bn('ব্যাংক নিয়োগ', 'Bank')}</option>
                <option value="teacher">{bn('শিক্ষক নিবন্ধন ও প্রাইমারি', 'Teacher & Primary')}</option>
                <option value="defence">{bn('প্রতিরক্ষা ও পুলিশ', 'Defence & Police')}</option>
                <option value="railway">{bn('রেলওয়ে', 'Railway')}</option>
                <option value="other">{bn('অন্যান্য', 'Other')}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {bn('আবেদন শুরু (ঐচ্ছিক)', 'Start Date (Optional)')}
              </label>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {bn('আবেদনের শেষ তারিখ *', 'Application Deadline *')}
              </label>
              <input
                type="date"
                required
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {bn('পদসংখ্যা', 'Vacancies')}
              </label>
              <input
                type="text"
                maxLength={80}
                value={form.vacancies}
                onChange={(e) => setForm({ ...form, vacancies: e.target.value })}
                placeholder={bn('যেমন: ২৫০ টি', 'e.g. 250 Posts')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white placeholder-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {bn('শিক্ষাগত যোগ্যতা', 'Qualification')}
              </label>
              <input
                type="text"
                maxLength={400}
                value={form.qualification}
                onChange={(e) => setForm({ ...form, qualification: e.target.value })}
                placeholder={bn('যেমন: স্নাতক / এইচএসসি', 'e.g. Bachelor / HSC')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white placeholder-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {bn('বেতন / গ্রেড', 'Salary / Grade')}
              </label>
              <input
                type="text"
                maxLength={120}
                value={form.salaryGrade}
                onChange={(e) => setForm({ ...form, salaryGrade: e.target.value })}
                placeholder={bn('যেমন: গ্রেড-৯ (২২,০০০-৫৩,০৬০)', 'e.g. Grade-9')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white placeholder-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {bn('আবেদন ফি', 'Application Fee')}
              </label>
              <input
                type="text"
                maxLength={120}
                value={form.applicationFee}
                onChange={(e) => setForm({ ...form, applicationFee: e.target.value })}
                placeholder={bn('যেমন: ২২৩ টাকা (Teletalk)', 'e.g. 223 BDT')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white placeholder-slate-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {bn('আবেদন লিংক (সংশ্লিষ্ট জবের সরাসরি Apply URL)', 'Direct Apply URL (https://...)')}
              </label>
              <input
                type="url"
                maxLength={600}
                value={form.applyUrl}
                onChange={(e) => setForm({ ...form, applyUrl: e.target.value })}
                placeholder="https://example.teletalk.com.bd/..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white placeholder-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {bn('আসল পিডিএফ লিংক (Original PDF URL)', 'Original Notice PDF URL (https://...)')}
              </label>
              <input
                type="url"
                maxLength={600}
                value={form.noticePdfUrl}
                onChange={(e) => setForm({ ...form, noticePdfUrl: e.target.value })}
                placeholder="https://.../circular.pdf"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white placeholder-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {bn('মূল বিজ্ঞপ্তির পাতা (Source Page URL)', 'Source Page URL (https://...)')}
              </label>
              <input
                type="url"
                maxLength={600}
                value={form.sourceUrl}
                onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white placeholder-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {bn('সূত্রের নাম', 'Source Name')}
              </label>
              <input
                type="text"
                maxLength={160}
                value={form.sourceName}
                onChange={(e) => setForm({ ...form, sourceName: e.target.value })}
                placeholder="Alljobs (Teletalk)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white placeholder-slate-500"
              />
            </div>
          </div>

          {/* Editable Column & Row Positions Spreadsheet Table */}
          <AdminPositionsEditorTable
            positions={form.positions}
            onChange={(next) => setForm((prev) => ({ ...prev, positions: next }))}
            canExtractFromSummary={summaryExtractedPositions.length > 0}
            onExtractFromSummary={handleExtractPositionsFromSummary}
            onBulkImport={handleBulkImportPositions}
            bn={bn}
          />

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              {bn('সংক্ষিপ্ত বিবরণ ও শর্তাবলি', 'Summary & Instructions')}
            </label>
            <textarea
              rows={3}
              maxLength={2500}
              value={form.summary}
              onChange={(e) => setForm({ ...form, summary: e.target.value })}
              placeholder={bn(
                'বয়সসীমা, জেলা কোটা, আবেদন পদ্ধতি বা অতিরিক্ত গুরুত্বপূর্ণ তথ্য লিখুন...',
                'Age limit, district eligibility, application instructions...'
              )}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white placeholder-slate-500"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.featured}
                  onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                  className="rounded border-[#1e5c42] bg-[#062317] text-amber-400"
                />
                <span>{bn('গুরুত্বপূর্ণ হিসেবে উপরে দেখান', 'Pin as Featured Circular')}</span>
              </label>

              {!editingId && (
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifyUsers}
                    onChange={(e) => setNotifyUsers(e.target.checked)}
                    className="rounded border-[#1e5c42] bg-[#062317] text-amber-400"
                  />
                  <span>{bn('প্রকাশের সাথে সাথে সব ইউজারকে নোটিফিকেশন পাঠান', 'Notify all users on publish')}</span>
                </label>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setForm(EMPTY_FORM);
                  selectAdminPage('list');
                }}
                className="px-4 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs font-bold text-slate-300 hover:text-white"
              >
                {editingId ? bn('বাতিল', 'Cancel') : bn('তালিকায় ফিরুন', 'Back to List')}
              </button>
              <button
                type="submit"
                disabled={saving || !form.title.trim() || !form.organization.trim() || !form.deadline.trim()}
                className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-sm font-extrabold inline-flex items-center gap-2 disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                <span>
                  {saving
                    ? bn('সংরক্ষণ হচ্ছে...', 'Saving...')
                    : editingId
                      ? bn('আপডেট করুন', 'Save Changes')
                      : bn('জব সার্কুলার প্রকাশ করুন', 'Publish Job Circular')}
                </span>
              </button>
            </div>
          </div>
        </form>
      </section>
      )}

      {/* 3. Published & Auto-Synced Circulars List Page */}
      {adminPage === 'list' && (
      <section className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h3 className="text-base font-extrabold text-white">
              {bn(
                `${kindTab === 'all' ? 'প্রকাশিত ও সিংককৃত জব সার্কুলার' : kindLabels[kindTab]} (${filteredCirculars.length})`,
                `${kindTab === 'all' ? 'Published & Synced Circulars' : kindLabels[kindTab]} (${filteredCirculars.length})`
              )}
            </h3>
            <span className="text-xs text-slate-400">
              {bn(
                'সক্রিয় বিজ্ঞপ্তিগুলো পাবলিক পেজে দেখায় · আবেদনের শেষ তারিখ পার হওয়ার ১ দিন পর স্বয়ংক্রিয়ভাবে মুছে যায়',
                'Active circulars appear publicly · Auto-deleted 1 day after deadline passes'
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm({
                  ...EMPTY_FORM,
                  circularKind: kindTab === 'all' ? 'govt' : kindTab,
                });
                selectAdminPage('editor');
              }}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[11px] sm:text-xs font-extrabold inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>{bn('নতুন সার্কুলার', 'New Circular')}</span>
            </button>
            <button
              type="button"
              disabled={batchUpdatingRows}
              onClick={() => void handleBatchUpdateCircularRows()}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-amber-200 text-[11px] sm:text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-60"
            >
              {batchUpdatingRows ? (
                <Loader2 className="w-3 h-3 animate-spin shrink-0" />
              ) : (
                <RefreshCw className="w-3 h-3 shrink-0" />
              )}
              <span>
                {batchUpdatingRows
                  ? bn('আপডেট হচ্ছে...', 'Updating...')
                  : bn('সব রো আপডেট', 'Sync All Rows')}
              </span>
            </button>
          </div>
        </div>

        {/* Category Sub-Pages + Source Filter Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1 border-b border-[#174a35]/80">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {(['all', 'govt', 'private', 'admit_card', 'notice'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => selectKindTab(k)}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold border transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  kindTab === k
                    ? 'bg-amber-400 border-amber-300 text-slate-950'
                    : 'bg-[#062317] border-[#1e5c42]/70 text-slate-300 hover:text-white'
                }`}
              >
                {kindTabLabels[k]} ({kindCounts[k]})
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {(
              [
                { id: 'all', label: bn('সবগুলো', 'All') },
                { id: 'synced', label: bn('অটো-সিংক', 'Auto-Synced') },
                { id: 'manual', label: bn('ম্যানুয়াল', 'Manual') },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setListFilter(tab.id)}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold border transition-colors whitespace-nowrap ${
                  listFilter === tab.id
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : 'bg-[#062317] border-[#1e5c42]/70 text-slate-300 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredCirculars.length === 0 ? (
          <div className="p-8 rounded-xl bg-[#062317] border border-[#174a35]/60 text-center space-y-1.5">
            <div className="text-sm font-bold text-slate-300">
              {bn('এখনো কোনো জব সার্কুলার পাওয়া যায়নি', 'No job circulars found')}
            </div>
            <p className="text-xs text-slate-400">
              {bn(
                'উপরের "এখনই সব সাইট সিংক করুন" বাটন চাপুন অথবা ম্যানুয়ালি বিজ্ঞপ্তি যোগ করুন।',
                'Click Sync All Sites Now above or add a circular manually.'
              )}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#1f6246] bg-[#062317]">
            <table className="w-full min-w-[360px] sm:min-w-[660px] text-left border-collapse text-[11px] sm:text-xs">
              <thead>
                <tr className="bg-[#0e422c] text-emerald-100 border-b-2 border-[#23704f]">
                  <th className="w-7 sm:w-10 border-r border-[#1f6246] px-1 py-2 text-center font-extrabold whitespace-nowrap">
                    {bn('ক্র.', 'SL')}
                  </th>
                  <th className="min-w-[130px] sm:min-w-[220px] border-r border-[#1f6246] px-1.5 sm:px-2.5 py-2 font-extrabold whitespace-nowrap">
                    {bn('সার্কুলার ও প্রতিষ্ঠান', 'Circular')}
                  </th>
                  <th className="w-12 sm:w-20 border-r border-[#1f6246] px-1 py-2 text-center font-extrabold whitespace-nowrap">
                    {bn('রো', 'Rows')}
                  </th>
                  <th className="hidden md:table-cell w-24 border-r border-[#1f6246] px-2 py-2 text-center font-extrabold whitespace-nowrap">
                    {bn('ধরন', 'Type')}
                  </th>
                  <th className="w-[74px] sm:w-24 border-r border-[#1f6246] px-1 py-2 text-center font-extrabold whitespace-nowrap">
                    {bn('শেষ', 'Due')}
                  </th>
                  <th className="hidden sm:table-cell w-20 border-r border-[#1f6246] px-1.5 py-2 text-center font-extrabold whitespace-nowrap">
                    {bn('অবস্থা', 'Status')}
                  </th>
                  <th className="w-[96px] sm:w-36 px-1 py-2 text-center font-extrabold whitespace-nowrap">
                    {bn('কাজ', 'Act')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredCirculars.map((item, idx) => {
                  const isBusy = busyId === item.id;
                  const isSynced = item.id.startsWith('sync_') || Boolean(item.syncSourceId);
                  const daysLeft = getCircularDaysRemainingDhaka(item.deadline);
                  const storedCount = Array.isArray(item.positions) ? item.positions.length : 0;
                  const parsedCount =
                    storedCount === 0 ? parsePositionsFromSummary(item.summary).length : 0;
                  const rowCount = storedCount > 0 ? storedCount : parsedCount;
                  const rowBg = idx % 2 === 1 ? 'bg-[#082d1e]' : 'bg-[#062317]';

                  return (
                    <tr
                      key={item.id}
                      className={`${rowBg} hover:bg-[#114c34] border-b border-[#195039] transition-colors align-middle ${
                        item.active ? '' : 'opacity-70'
                      }`}
                    >
                      <td className="border-r border-[#195039] px-1 py-1.5 text-center font-bold tabular-nums text-emerald-300">
                        {idx + 1}
                      </td>
                      <td className="border-r border-[#195039] px-1.5 sm:px-2.5 py-1.5">
                        <div className="font-bold text-white leading-snug break-words">{item.title}</div>
                        <div className="text-[10px] sm:text-[11px] text-emerald-300/90 mt-0.5 flex flex-wrap items-center gap-x-1">
                          <span>{item.organization}</span>
                          <span className="text-slate-500">·</span>
                          <span className={isSynced ? 'text-emerald-200/80' : 'text-indigo-200/80'}>
                            {isSynced ? bn('সিংক', 'Sync') : bn('ম্যানুয়াল', 'Manual')}
                          </span>
                          {item.noticePdfUrl && (
                            <>
                              <span className="text-slate-500">·</span>
                              <span className="text-indigo-300 font-bold">PDF</span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="border-r border-[#195039] px-1 py-1.5 text-center font-extrabold tabular-nums whitespace-nowrap">
                        {rowCount > 0 ? (
                          <span className="text-amber-300">{bn(`${rowCount}`, `${rowCount}`)}</span>
                        ) : (
                          <span className="text-slate-400 font-medium">
                            {item.vacancies || '—'}
                          </span>
                        )}
                      </td>
                      <td className="hidden md:table-cell border-r border-[#195039] px-2 py-1.5 text-center text-purple-200 font-semibold whitespace-nowrap">
                        {kindLabels[item.circularKind || 'govt']}
                      </td>
                      <td className="border-r border-[#195039] px-1 py-1.5 text-center tabular-nums whitespace-nowrap">
                        <span
                          className={
                            daysLeft !== null && daysLeft < 0
                              ? 'text-rose-300 font-bold'
                              : 'text-amber-200 font-semibold'
                          }
                        >
                          {item.deadline}
                        </span>
                      </td>
                      <td className="hidden sm:table-cell border-r border-[#195039] px-1.5 py-1.5 text-center whitespace-nowrap">
                        {item.active ? (
                          <span className="text-emerald-300 font-bold inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            {bn('সক্রিয়', 'Active')}
                          </span>
                        ) : (
                          <span className="text-slate-400 font-bold">
                            {bn('লুকানো', 'Paused')}
                          </span>
                        )}
                      </td>
                      <td className="px-1 py-1 text-center whitespace-nowrap">
                        <div className="inline-flex items-center justify-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => startEdit(item)}
                            aria-label={bn('এডিট', 'Edit')}
                            className="min-h-[30px] px-1.5 sm:px-2 py-1 rounded-md bg-[#0b3624] hover:bg-[#145439] border border-[#1e5c42] text-[11px] font-bold text-indigo-200 inline-flex items-center gap-0.5 whitespace-nowrap"
                          >
                            <Edit3 className="w-3 h-3 shrink-0" />
                            <span className="hidden sm:inline">{bn('এডিট', 'Edit')}</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggle(item.id, !item.active)}
                            aria-label={item.active ? bn('লুকান', 'Pause') : bn('চালু করুন', 'Activate')}
                            className="w-7 h-7 rounded-md bg-[#0b3624] hover:bg-[#145439] border border-[#1e5c42] text-slate-200 inline-flex items-center justify-center disabled:opacity-50"
                          >
                            {item.active ? (
                              <EyeOff className="w-3 h-3" />
                            ) : (
                              <Eye className="w-3 h-3" />
                            )}
                          </button>

                          {confirmDeleteId === item.id ? (
                            <div className="inline-flex items-center gap-0.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDelete(item.id)}
                                className="min-h-[28px] px-1.5 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold disabled:opacity-50 whitespace-nowrap"
                              >
                                {isBusy ? '...' : bn('হ্যাঁ', 'Yes')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[28px] px-1.5 py-0.5 rounded bg-[#0b3624] text-slate-300 text-[10px] font-semibold whitespace-nowrap"
                              >
                                {bn('না', 'No')}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteId(item.id)}
                              aria-label={bn('মুছে ফেলুন', 'Delete circular')}
                              className="w-7 h-7 rounded-md bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 inline-flex items-center justify-center disabled:opacity-50"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-[#0d3e2a] border-t-2 border-[#23704f] text-[11px] sm:text-xs font-extrabold text-emerald-100">
                  <td className="border-r border-[#1f6246] px-1 py-2 text-center text-emerald-300">
                    Σ
                  </td>
                  <td colSpan={6} className="px-2 py-2 text-white tabular-nums">
                    {bn(
                      `মোট: ${filteredCirculars.length} টি সার্কুলার`,
                      `Total: ${filteredCirculars.length} circulars`
                    )}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
      )}
    </div>
  );
};
