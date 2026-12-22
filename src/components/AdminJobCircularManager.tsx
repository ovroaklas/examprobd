import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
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

const EMPTY_POSITION: JobCircularPosition = {
  postName: '',
  vacancies: '',
  qualification: '',
  applicationFee: '',
  salaryGrade: '',
};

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
  const [bulkPositionsOpen, setBulkPositionsOpen] = useState(false);
  const [bulkPositionsText, setBulkPositionsText] = useState('');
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

  const kindLabels: Record<JobCircularKind, string> = {
    govt: bn('সরকারি চাকরি', 'Government'),
    private: bn('বেসরকারি চাকরি', 'Private'),
    admit_card: bn('প্রবেশপত্র', 'Admit Card'),
    notice: bn('সাধারণ নোটিশ ও ফলাফল', 'Notice & Result'),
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

  const filteredCirculars = useMemo(() => {
    if (listFilter === 'synced') {
      return allJobCirculars.filter((c) => c.id.startsWith('sync_') || Boolean(c.syncSourceId));
    }
    if (listFilter === 'manual') {
      return allJobCirculars.filter((c) => !c.id.startsWith('sync_') && !c.syncSourceId);
    }
    return allJobCirculars;
  }, [allJobCirculars, listFilter]);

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

    setForm((prev) => ({
      ...prev,
      title: (detectedTitle || prev.title).slice(0, 220),
      organization: (detectedOrg || prev.organization).slice(0, 200),
      circularKind: detectKindFromText(raw),
      category: detectCategoryFromText(raw),
      vacancies: (detectedVacancies || prev.vacancies).slice(0, 80),
      qualification: (detectedQual || prev.qualification).slice(0, 400),
      salaryGrade: (detectedSalary || prev.salaryGrade).slice(0, 120),
      applicationFee: (detectedFee || prev.applicationFee).slice(0, 120),
      startDate: (detectedStart ? parseDateToIso(detectedStart) : prev.startDate).slice(0, 32),
      deadline: (finalDeadline || prev.deadline).slice(0, 32),
      applyUrl: (teletalkUrl || prev.applyUrl).slice(0, 600),
      sourceUrl: (pdfUrl || prev.sourceUrl).slice(0, 600),
      noticePdfUrl: (/\.pdf(\?|$)/i.test(pdfUrl) ? pdfUrl : prev.noticePdfUrl).slice(0, 600),
      summary: raw.slice(0, 2500),
    }));

    setPasteBoxOpen(false);
    showToast(
      bn('পেস্ট করা টেক্সট থেকে তথ্য অটো-ফিলাপ করা হয়েছে! প্রয়োজন হলে মিলিয়ে নিন।', 'Auto-filled fields from pasted text!'),
      'success'
    );
  };

  const addPositionRow = () => {
    setForm((prev) => {
      if (prev.positions.length >= 60) return prev;
      return {
        ...prev,
        positions: [...prev.positions, { ...EMPTY_POSITION }],
      };
    });
  };

  const updatePositionRow = (index: number, field: keyof JobCircularPosition, value: string) => {
    setForm((prev) => ({
      ...prev,
      positions: prev.positions.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    }));
  };

  const removePositionRow = (index: number) => {
    setForm((prev) => ({
      ...prev,
      positions: prev.positions.filter((_, i) => i !== index),
    }));
  };

  const handleBulkImportPositions = () => {
    const lines = bulkPositionsText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) return;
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
      imported.push({
        postName,
        vacancies: (cols[1] || '').trim().slice(0, 80),
        qualification: (cols[2] || '').trim().slice(0, 500),
        applicationFee: (cols[3] || '').trim().slice(0, 160),
        salaryGrade: (cols[4] || '').trim().slice(0, 120) || undefined,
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
      return;
    }
    setForm((prev) => ({
      ...prev,
      positions: [...prev.positions, ...imported].slice(0, 60),
    }));
    setBulkPositionsText('');
    setBulkPositionsOpen(false);
    showToast(
      bn(`${imported.length} টি পদ চার্টে যুক্ত করা হয়েছে।`, `Imported ${imported.length} positions into chart.`),
      'success'
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || !form.title.trim() || !form.organization.trim() || !form.deadline.trim()) return;
    setSaving(true);
    const cleanedPositions = form.positions
      .map((p) => ({
        postName: p.postName.trim().slice(0, 200),
        vacancies: p.vacancies.trim().slice(0, 80),
        qualification: p.qualification.trim().slice(0, 500),
        applicationFee: p.applicationFee.trim().slice(0, 160),
        ...(p.salaryGrade?.trim() ? { salaryGrade: p.salaryGrade.trim().slice(0, 120) } : {}),
      }))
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
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (item: JobCircular) => {
    setEditingId(item.id);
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
      positions: Array.isArray(item.positions) ? item.positions.map((p) => ({ ...p })) : [],
    });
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

  return (
    <div className="space-y-5">
      {/* 1. Automated Daily 8:00 AM Sync & External Job Sites Panel */}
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

      {/* 2. Create / Edit Manual Job Circular */}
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

          {/* Multi-Position Chart Editor */}
          <div className="p-4 rounded-xl bg-[#062317] border border-[#1e5c42]/80 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs sm:text-sm font-extrabold text-amber-300 flex items-center gap-1.5">
                  <FileText className="w-4 h-4" />
                  <span>
                    {bn(
                      `পদসমূহের তালিকা ও চার্ট (${form.positions.length} টি পদ)`,
                      `Multiple Positions Chart (${form.positions.length} posts)`
                    )}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {bn(
                    'একই সার্কুলারে একাধিক পদ থাকলে প্রতিটির নাম, পদসংখ্যা, আবেদন যোগ্যতা ও আবেদন ফি এখানে যুক্ত করুন।',
                    'Add each position’s name, vacancy count, eligibility, and application fee.'
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBulkPositionsOpen((v) => !v)}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#0b3624] hover:bg-[#114c34] border border-[#1e5c42] text-xs font-bold text-indigo-200 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>{bn('একসাথে পেস্ট করুন', 'Bulk Paste Rows')}</span>
                </button>
                <button
                  type="button"
                  onClick={addPositionRow}
                  disabled={form.positions.length >= 60}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{bn('পদ যুক্ত করুন', 'Add Post Row')}</span>
                </button>
              </div>
            </div>

            {bulkPositionsOpen && (
              <div className="p-3 rounded-xl bg-[#0b3624] border border-indigo-400/40 space-y-2.5">
                <p className="text-[11px] text-indigo-200">
                  {bn(
                    'প্রতি লাইনে "|" বা ট্যাব দিয়ে লিখুন: পদের নাম | পদসংখ্যা | আবেদন যোগ্যতা | আবেদন ফি | বেতন/গ্রেড (ঐচ্ছিক)',
                    'One position per line: Post Name | Vacancies | Qualification | Fee | Salary/Grade (optional)'
                  )}
                </p>
                <textarea
                  rows={4}
                  value={bulkPositionsText}
                  onChange={(e) => setBulkPositionsText(e.target.value)}
                  placeholder={bn(
                    'সহকারী পরিচালক | ০৬ টি | স্নাতকোত্তর ডিগ্রি | ২২৩ টাকা | গ্রেড-৯\nমালী | ০২ টি | অষ্টম শ্রেণি পাস | ৫৬ টাকা | গ্রেড-২০',
                    'Assistant Director | 06 | Masters Degree | 223 BDT | Grade-9'
                  )}
                  className="w-full px-3 py-2 rounded-lg bg-[#062317] border border-[#1e5c42] text-xs text-white placeholder-slate-500"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setBulkPositionsOpen(false)}
                    className="px-3 py-1.5 rounded-lg bg-[#062317] text-xs text-slate-300 font-semibold"
                  >
                    {bn('বন্ধ করুন', 'Cancel')}
                  </button>
                  <button
                    type="button"
                    onClick={handleBulkImportPositions}
                    disabled={!bulkPositionsText.trim()}
                    className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs text-white font-extrabold disabled:opacity-50"
                  >
                    {bn('চার্টে যুক্ত করুন', 'Import Rows')}
                  </button>
                </div>
              </div>
            )}

            {form.positions.length > 0 && (
              <div className="space-y-2.5">
                {form.positions.map((pos, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-[#0b3624] border border-[#174a35] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-emerald-300 tabular-nums">
                        {bn(`পদ নং ${idx + 1}`, `Position #${idx + 1}`)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removePositionRow(idx)}
                        aria-label={bn('পদ মুছুন', 'Remove row')}
                        className="text-xs text-rose-300 hover:text-rose-200 inline-flex items-center gap-1 font-semibold"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{bn('সরান', 'Remove')}</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                      <input
                        type="text"
                        maxLength={200}
                        value={pos.postName}
                        onChange={(e) => updatePositionRow(idx, 'postName', e.target.value)}
                        placeholder={bn('পদের নাম *', 'Post Name *')}
                        className="px-3 py-2 rounded-lg bg-[#062317] border border-[#1e5c42] text-xs text-white placeholder-slate-500"
                      />
                      <input
                        type="text"
                        maxLength={80}
                        value={pos.vacancies}
                        onChange={(e) => updatePositionRow(idx, 'vacancies', e.target.value)}
                        placeholder={bn('পদসংখ্যা (যেমন: ০৬ টি)', 'Vacancies')}
                        className="px-3 py-2 rounded-lg bg-[#062317] border border-[#1e5c42] text-xs text-white placeholder-slate-500"
                      />
                      <input
                        type="text"
                        maxLength={500}
                        value={pos.qualification}
                        onChange={(e) => updatePositionRow(idx, 'qualification', e.target.value)}
                        placeholder={bn('আবেদন যোগ্যতা', 'Eligibility / Qualification')}
                        className="px-3 py-2 rounded-lg bg-[#062317] border border-[#1e5c42] text-xs text-white placeholder-slate-500"
                      />
                      <input
                        type="text"
                        maxLength={160}
                        value={pos.applicationFee}
                        onChange={(e) => updatePositionRow(idx, 'applicationFee', e.target.value)}
                        placeholder={bn('আবেদন ফি (যেমন: ২২৩ টাকা)', 'Application Fee')}
                        className="px-3 py-2 rounded-lg bg-[#062317] border border-[#1e5c42] text-xs text-white placeholder-slate-500"
                      />
                      <input
                        type="text"
                        maxLength={120}
                        value={pos.salaryGrade || ''}
                        onChange={(e) => updatePositionRow(idx, 'salaryGrade', e.target.value)}
                        placeholder={bn('বেতন/গ্রেড (ঐচ্ছিক)', 'Salary/Grade (optional)')}
                        className="px-3 py-2 rounded-lg bg-[#062317] border border-[#1e5c42] text-xs text-white placeholder-slate-500"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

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
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setForm(EMPTY_FORM);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs font-bold text-slate-300"
                >
                  {bn('বাতিল', 'Cancel')}
                </button>
              )}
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

      {/* 3. Published & Auto-Synced Circulars List */}
      <section className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h3 className="text-base font-extrabold text-white">
              {bn(
                `প্রকাশিত ও সিংককৃত জব সার্কুলার (${allJobCirculars.length})`,
                `Published & Synced Circulars (${allJobCirculars.length})`
              )}
            </h3>
            <span className="text-xs text-slate-400">
              {bn(
                'সক্রিয় বিজ্ঞপ্তিগুলো পাবলিক পেজে দেখায় · আবেদনের শেষ তারিখ পার হওয়ার ১ দিন পর স্বয়ংক্রিয়ভাবে মুছে যায়',
                'Active circulars appear publicly · Auto-deleted 1 day after deadline passes'
              )}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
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
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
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
          <div className="space-y-3">
            {filteredCirculars.map((item) => {
              const isBusy = busyId === item.id;
              const isSynced = item.id.startsWith('sync_') || Boolean(item.syncSourceId);
              const daysLeft = getCircularDaysRemainingDhaka(item.deadline);
              return (
                <div
                  key={item.id}
                  className={`p-4 rounded-xl border transition-colors ${
                    item.active
                      ? 'bg-[#062317] border-[#1e5c42]/80'
                      : 'bg-[#062317]/60 border-[#174a35]/50 opacity-75'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="text-xs font-semibold text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className={item.active ? 'text-emerald-300 font-bold' : 'text-slate-400 font-bold'}>
                          {item.active ? (
                            <span className="inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {bn('সক্রিয়', 'Active')}
                            </span>
                          ) : (
                            bn('লুকানো', 'Paused')
                          )}
                        </span>
                        <span className="text-slate-500">·</span>
                        <span className="text-purple-300 font-bold">
                          {kindLabels[item.circularKind || 'govt']}
                        </span>
                        <span className="text-slate-500">·</span>
                        <span className={daysLeft !== null && daysLeft < 0 ? 'text-rose-300 font-bold' : 'text-amber-300'}>
                          {bn('শেষ তারিখ:', 'Deadline:')} {item.deadline}
                          {daysLeft === -1
                            ? ` (${bn('সময় শেষ · আগামীকাল অটো-ডিলিট হবে', 'Ended · Auto-deletes tomorrow')})`
                            : ''}
                        </span>
                        <span className="text-slate-500">·</span>
                        <span className={isSynced ? 'text-emerald-200' : 'text-indigo-200'}>
                          {isSynced
                            ? `${bn('অটো-সিংক', 'Auto-Sync')} (${item.sourceName || 'Web'})`
                            : bn('ম্যানুয়াল', 'Manual')}
                        </span>
                        {Array.isArray(item.positions) && item.positions.length > 0 && (
                          <>
                            <span className="text-slate-500">·</span>
                            <span className="text-amber-200 font-bold tabular-nums">
                              {bn(`${item.positions.length} টি পদ`, `${item.positions.length} Posts`)}
                            </span>
                          </>
                        )}
                        {item.noticePdfUrl && (
                          <>
                            <span className="text-slate-500">·</span>
                            <span className="text-indigo-300 font-bold">PDF</span>
                          </>
                        )}
                      </div>
                      <div className="text-sm font-extrabold text-white">{item.title}</div>
                      <div className="text-xs text-emerald-300 font-semibold">{item.organization}</div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => startEdit(item)}
                        className="px-3 py-1.5 rounded-xl bg-[#0b3624] hover:bg-[#10452f] border border-[#1e5c42]/70 text-xs font-semibold text-indigo-200 inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{bn('এডিট', 'Edit')}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggle(item.id, !item.active)}
                        className="px-3 py-1.5 rounded-xl bg-[#0b3624] hover:bg-[#10452f] border border-[#1e5c42]/70 text-xs font-semibold text-slate-200 inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        {item.active ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{item.active ? bn('লুকান', 'Pause') : bn('চালু করুন', 'Activate')}</span>
                      </button>

                      {confirmDeleteId === item.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDelete(item.id)}
                            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-50"
                          >
                            {isBusy ? '...' : bn('নিশ্চিত মুছুন', 'Confirm')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 rounded-xl bg-[#0b3624] text-slate-300 text-xs font-semibold"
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
                          className="p-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 transition-colors disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
