import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ClipboardPaste,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { JobCircularPosition } from '../types';

interface AdminPositionsEditorTableProps {
  positions: JobCircularPosition[];
  onChange: (next: JobCircularPosition[]) => void;
  canExtractFromSummary: boolean;
  onExtractFromSummary: () => void;
  onBulkImport: (rawText: string) => boolean;
  bn: (bnText: string, enText: string) => string;
}

const MAX_POSITIONS = 60;

const EMPTY_ROW: JobCircularPosition = {
  postName: '',
  vacancies: '',
  qualification: '',
  applicationFee: '',
  salaryGrade: '',
  applyUrl: '',
};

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

function parseNumericVacancy(raw?: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[০-৯]/g, (ch) => BN_TO_EN_DIGIT[ch] || ch).replace(/,/g, '');
  const m = cleaned.match(/\d+/);
  if (!m) return 0;
  const n = Number(m[0]);
  return Number.isFinite(n) && n > 0 && n < 1000000 ? n : 0;
}

export const AdminPositionsEditorTable: React.FC<AdminPositionsEditorTableProps> = ({
  positions,
  onChange,
  canExtractFromSummary,
  onExtractFromSummary,
  onBulkImport,
  bn,
}) => {
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{ active: boolean; startX: number; startScrollLeft: number }>({
    active: false,
    startX: 0,
    startScrollLeft: 0,
  });

  const totalVacancies = useMemo(
    () => positions.reduce((sum, row) => sum + parseNumericVacancy(row.vacancies), 0),
    [positions]
  );

  const addRow = () => {
    if (positions.length >= MAX_POSITIONS) return;
    onChange([...positions, { ...EMPTY_ROW }]);
  };

  const updateCell = (index: number, field: keyof JobCircularPosition, value: string) => {
    onChange(positions.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  };

  const removeRow = (index: number) => {
    onChange(positions.filter((_, i) => i !== index));
  };

  const moveRow = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= positions.length) return;
    const next = [...positions];
    const tmp = next[index];
    next[index] = next[target];
    next[target] = tmp;
    onChange(next);
  };

  const handleBulkSubmit = () => {
    const ok = onBulkImport(bulkText);
    if (ok) {
      setBulkText('');
      setBulkOpen(false);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, textarea, select')) return;
    const el = scrollRef.current;
    if (!el) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
    };
    setIsDragging(true);
    el.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active) return;
    const el = scrollRef.current;
    if (!el) return;
    const dx = e.clientX - dragStateRef.current.startX;
    el.scrollLeft = dragStateRef.current.startScrollLeft - dx;
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active) return;
    dragStateRef.current.active = false;
    setIsDragging(false);
    scrollRef.current?.releasePointerCapture?.(e.pointerId);
  };

  const cellInputClass =
    'w-full min-h-[42px] px-2.5 py-2 bg-transparent text-xs text-white placeholder-slate-500/80 focus:outline-none focus:bg-[#0f442e] focus:ring-1 focus:ring-inset focus:ring-emerald-400 transition-colors';

  return (
    <div className="space-y-2.5">
      {/* Compact Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs sm:text-sm font-extrabold text-amber-300 tabular-nums">
          {bn(`পদসমূহের চার্ট (${positions.length} টি রো)`, `Positions Table (${positions.length} rows)`)}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canExtractFromSummary && (
            <button
              type="button"
              onClick={onExtractFromSummary}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-xs font-bold text-amber-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{bn('সারাংশ থেকে আনুন', 'Fill from Summary')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setBulkOpen((v) => !v)}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#062317] hover:bg-[#114c34] border border-[#1e5c42] text-xs font-bold text-indigo-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
            <span>{bn('একসাথে পেস্ট', 'Bulk Paste')}</span>
          </button>
          <button
            type="button"
            onClick={addRow}
            disabled={positions.length >= MAX_POSITIONS}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50 transition-colors"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>{bn('রো যুক্ত করুন', 'Add Row')}</span>
          </button>
        </div>
      </div>

      {/* Bulk Paste Drawer */}
      {bulkOpen && (
        <div className="p-3.5 rounded-xl bg-[#062317] border border-indigo-400/40 space-y-2.5">
          <div className="text-[11px] text-indigo-200 font-medium">
            {bn(
              'প্রতি লাইনে "|" বা ট্যাব (Excel/Sheets) দিয়ে লিখুন: পদের নাম | পদসংখ্যা | যোগ্যতা | আবেদন ফি | বেতন/গ্রেড | আবেদন লিংক',
              'One row per line (| or Tab): Post Name | Vacancies | Eligibility | Fee | Salary/Grade | Apply URL'
            )}
          </div>
          <textarea
            rows={4}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={bn(
              'সহকারী পরিচালক | ০৬ টি | স্নাতকোত্তর ডিগ্রি | ২২৩ টাকা | গ্রেড-৯\nমালী | ০২ টি | অষ্টম শ্রেণি পাস | ৫৬ টাকা | গ্রেড-২০',
              'Assistant Director | 06 | Masters Degree | 223 BDT | Grade-9'
            )}
            className="w-full px-3 py-2 rounded-lg bg-[#0b3624] border border-[#1e5c42] text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-400"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setBulkOpen(false)}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#0b3624] text-xs text-slate-300 font-semibold whitespace-nowrap"
            >
              {bn('বাতিল', 'Cancel')}
            </button>
            <button
              type="button"
              onClick={handleBulkSubmit}
              disabled={!bulkText.trim()}
              className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs text-white font-extrabold disabled:opacity-50 whitespace-nowrap"
            >
              {bn('টেবিলে যুক্ত করুন', 'Import Rows')}
            </button>
          </div>
        </div>
      )}

      {/* Unified Draggable Column & Row Spreadsheet Editor — Entire Table Slides Left/Right Together */}
      <div
        ref={scrollRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onPointerLeave={handlePointerEnd}
        className={`overflow-x-auto rounded-2xl border border-[#1f6246] bg-[#062317] shadow-inner ${
          isDragging ? 'cursor-grabbing select-none' : 'cursor-grab'
        }`}
      >
        <table className="w-full min-w-[980px] text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#0e422c] text-emerald-100 border-b-2 border-[#23704f]">
              <th
                scope="col"
                className="w-14 border-r border-[#1f6246] px-2.5 py-3 text-center font-extrabold whitespace-nowrap"
              >
                {bn('ক্র.', 'SL')}
              </th>
              <th
                scope="col"
                className="min-w-[210px] border-r border-[#1f6246] px-3 py-3 font-extrabold whitespace-nowrap"
              >
                {bn('পদের নাম *', 'Post Name *')}
              </th>
              <th
                scope="col"
                className="w-28 min-w-[104px] border-r border-[#1f6246] px-2.5 py-3 text-center font-extrabold whitespace-nowrap"
              >
                {bn('পদসংখ্যা', 'Vacancies')}
              </th>
              <th
                scope="col"
                className="min-w-[210px] border-r border-[#1f6246] px-3 py-3 font-extrabold whitespace-nowrap"
              >
                {bn('আবেদন যোগ্যতা', 'Eligibility')}
              </th>
              <th
                scope="col"
                className="min-w-[130px] border-r border-[#1f6246] px-3 py-3 font-extrabold whitespace-nowrap"
              >
                {bn('বেতন / গ্রেড', 'Salary / Grade')}
              </th>
              <th
                scope="col"
                className="min-w-[125px] border-r border-[#1f6246] px-3 py-3 font-extrabold whitespace-nowrap"
              >
                {bn('আবেদন ফি', 'Fee')}
              </th>
              <th
                scope="col"
                className="min-w-[165px] border-r border-[#1f6246] px-3 py-3 font-extrabold whitespace-nowrap"
              >
                {bn('আবেদন লিংক', 'Apply URL')}
              </th>
              <th
                scope="col"
                className="w-28 px-2 py-3 text-center font-extrabold whitespace-nowrap"
              >
                {bn('সাজানো / মুছুন', 'Order')}
              </th>
            </tr>
          </thead>

          <tbody>
            {positions.length === 0 ? (
              <tr className="bg-[#062317]">
                <td colSpan={8} className="py-7 px-4 text-center space-y-2.5">
                  <div className="text-xs text-slate-300">
                    {bn(
                      'এখনো কোনো পদ যুক্ত করা হয়নি। প্রতিটি আলাদা পদের জন্য একটি করে রো যুক্ত করুন।',
                      'No position rows yet. Add one row per distinct post.'
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={addRow}
                    className="min-h-[38px] px-4 py-1.5 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{bn('প্রথম পদ যুক্ত করুন', 'Add First Post')}</span>
                  </button>
                </td>
              </tr>
            ) : (
              positions.map((pos, idx) => {
                const rowBg = idx % 2 === 1 ? 'bg-[#082d1e]' : 'bg-[#062317]';
                return (
                  <tr
                    key={idx}
                    className={`${rowBg} hover:bg-[#0d3b27] border-b border-[#195039] transition-colors align-middle`}
                  >
                    <td className="border-r border-[#195039] px-2 py-1 text-center font-bold tabular-nums text-emerald-300 select-none">
                      {idx + 1}
                    </td>

                    <td className="border-r border-[#195039] p-0">
                      <input
                        type="text"
                        maxLength={200}
                        value={pos.postName}
                        onChange={(e) => updateCell(idx, 'postName', e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && idx === positions.length - 1) {
                            e.preventDefault();
                            addRow();
                          }
                        }}
                        placeholder={bn('পদের নাম লিখুন', 'Post name')}
                        aria-label={bn(`পদ ${idx + 1} এর নাম`, `Post ${idx + 1} name`)}
                        className={`${cellInputClass} font-bold`}
                      />
                    </td>

                    <td className="border-r border-[#195039] p-0">
                      <input
                        type="text"
                        maxLength={80}
                        value={pos.vacancies}
                        onChange={(e) => updateCell(idx, 'vacancies', e.target.value)}
                        placeholder={bn('যেমন: ৫টি', 'e.g. 5')}
                        aria-label={bn(`পদ ${idx + 1} এর পদসংখ্যা`, `Post ${idx + 1} vacancies`)}
                        className={`${cellInputClass} text-center font-extrabold text-amber-300 tabular-nums`}
                      />
                    </td>

                    <td className="border-r border-[#195039] p-0">
                      <input
                        type="text"
                        maxLength={500}
                        value={pos.qualification}
                        onChange={(e) => updateCell(idx, 'qualification', e.target.value)}
                        placeholder={bn('শিক্ষাগত যোগ্যতা', 'Eligibility')}
                        aria-label={bn(`পদ ${idx + 1} এর যোগ্যতা`, `Post ${idx + 1} eligibility`)}
                        className={`${cellInputClass} text-slate-100`}
                      />
                    </td>

                    <td className="border-r border-[#195039] p-0">
                      <input
                        type="text"
                        maxLength={120}
                        value={pos.salaryGrade || ''}
                        onChange={(e) => updateCell(idx, 'salaryGrade', e.target.value)}
                        placeholder={bn('গ্রেড-১৩', 'Grade-13')}
                        aria-label={bn(`পদ ${idx + 1} এর বেতন`, `Post ${idx + 1} salary`)}
                        className={`${cellInputClass} text-emerald-100 tabular-nums`}
                      />
                    </td>

                    <td className="border-r border-[#195039] p-0">
                      <input
                        type="text"
                        maxLength={160}
                        value={pos.applicationFee}
                        onChange={(e) => updateCell(idx, 'applicationFee', e.target.value)}
                        placeholder={bn('১১২ টাকা', '112 BDT')}
                        aria-label={bn(`পদ ${idx + 1} এর ফি`, `Post ${idx + 1} fee`)}
                        className={`${cellInputClass} font-semibold tabular-nums`}
                      />
                    </td>

                    <td className="border-r border-[#195039] p-0">
                      <input
                        type="url"
                        maxLength={600}
                        value={pos.applyUrl || ''}
                        onChange={(e) => updateCell(idx, 'applyUrl', e.target.value)}
                        placeholder="https://..."
                        aria-label={bn(`পদ ${idx + 1} এর আবেদন লিংক`, `Post ${idx + 1} apply URL`)}
                        className={`${cellInputClass} text-indigo-200`}
                      />
                    </td>

                    <td className="px-1.5 py-1 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => moveRow(idx, -1)}
                          disabled={idx === 0}
                          aria-label={bn('উপরে নিন', 'Move row up')}
                          className="w-8 h-8 rounded-lg hover:bg-[#145439] text-emerald-200 disabled:opacity-30 inline-flex items-center justify-center transition-colors"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveRow(idx, 1)}
                          disabled={idx === positions.length - 1}
                          aria-label={bn('নিচে নিন', 'Move row down')}
                          className="w-8 h-8 rounded-lg hover:bg-[#145439] text-emerald-200 disabled:opacity-30 inline-flex items-center justify-center transition-colors"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeRow(idx)}
                          aria-label={bn('রো মুছুন', 'Delete row')}
                          className="w-8 h-8 rounded-lg hover:bg-rose-500/25 text-rose-300 inline-flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>

          <tfoot>
            <tr className="bg-[#0d3e2a] border-t-2 border-[#23704f] text-xs font-extrabold text-emerald-100">
              <td className="border-r border-[#1f6246] px-2 py-2.5 text-center text-emerald-300">
                Σ
              </td>
              <td className="border-r border-[#1f6246] px-3 py-2.5 text-white whitespace-nowrap tabular-nums">
                {bn(`মোট: ${positions.length} টি পদ`, `Total: ${positions.length}`)}
              </td>
              <td className="border-r border-[#1f6246] px-2.5 py-2.5 text-center text-amber-300 tabular-nums whitespace-nowrap">
                {totalVacancies > 0 ? bn(`${totalVacancies} টি`, `${totalVacancies}`) : '—'}
              </td>
              <td colSpan={5} className="px-3 py-2.5 text-right">
                <button
                  type="button"
                  onClick={addRow}
                  disabled={positions.length >= MAX_POSITIONS}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-[#145439] hover:bg-[#1a6948] text-emerald-100 text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 whitespace-nowrap transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{bn('নতুন রো', 'New Row')}</span>
                </button>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};
