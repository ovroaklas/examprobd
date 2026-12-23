import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ExternalLink,
  Search,
  X,
} from 'lucide-react';
import type { JobCircularPosition } from '../types';

type SortKey = 'index' | 'postName' | 'vacancies';
type SortDir = 'asc' | 'desc';

interface CircularPositionsTableProps {
  positions: JobCircularPosition[];
  defaultFee: string;
  defaultSalary: string;
  hasPdf: boolean;
  onJumpToPdf: () => void;
  bn: (bnText: string, enText: string) => string;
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

function parseNumericVacancy(raw?: string): number | null {
  if (!raw) return null;
  const cleaned = bnToEnDigits(raw).replace(/,/g, '');
  const m = cleaned.match(/\d+/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) && n > 0 && n < 1000000 ? n : null;
}

function isTitleTranslationOnly(title: string, qual: string): boolean {
  const q = (qual || '').trim();
  if (!q) return true;
  if (q.toLowerCase() === (title || '').trim().toLowerCase()) return true;
  const hasEdu =
    /(স্নাতক|স্নাতকোত্তর|এইচএসসি|এসএসসি|ডিপ্লোমা|অষ্টম|জেএসসি|পিএইচডি|bachelor|master|hsc|ssc|diploma|degree|honours|honors|graduate|post\s*graduate|class\s*8|b\.?sc|m\.?sc|bba|mba|pass|পাস|উত্তীর্ণ|অভিজ্ঞতা|সমমান|স্বীকৃত|বিশ্ববিদ্যালয়|বিশ্ববিদ্যালয়|বোর্ড)/i.test(
      q
    );
  return !hasEdu && q.length <= 65 && /^[A-Za-z0-9\s(),/&.\-]+$/.test(q);
}

function safeHttpUrl(raw?: string | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // ignore invalid URL
  }
  return '';
}

export const CircularPositionsTable: React.FC<CircularPositionsTableProps> = ({
  positions,
  defaultFee,
  defaultSalary,
  hasPdf,
  onJumpToPdf,
  bn,
}) => {
  const [filterText, setFilterText] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('index');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [isDragging, setIsDragging] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{ active: boolean; startX: number; startScrollLeft: number }>({
    active: false,
    startX: 0,
    startScrollLeft: 0,
  });

  const indexedRows = useMemo(
    () =>
      positions.map((pos, originalIndex) => {
        const cleanQual = isTitleTranslationOnly(pos.postName, pos.qualification)
          ? ''
          : (pos.qualification || '').trim();
        const rowSalary = (pos.salaryGrade || defaultSalary || '').trim();
        const rowFee = (pos.applicationFee || defaultFee || '').trim();
        const rowApplyUrl = safeHttpUrl(pos.applyUrl);
        const numericVacancies = parseNumericVacancy(pos.vacancies);

        return {
          ...pos,
          originalIndex,
          cleanQual,
          rowSalary,
          rowFee,
          rowApplyUrl,
          numericVacancies,
        };
      }),
    [positions, defaultFee, defaultSalary]
  );

  const showSalaryColumn = useMemo(
    () => indexedRows.some((r) => r.rowSalary.length > 0),
    [indexedRows]
  );

  const showApplyColumn = useMemo(() => {
    if (indexedRows.length <= 1) return false;
    const distinctUrls = new Set(indexedRows.map((r) => r.rowApplyUrl).filter(Boolean));
    return distinctUrls.size > 1;
  }, [indexedRows]);

  const filteredAndSorted = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const list = q
      ? indexedRows.filter((r) =>
          [r.postName, r.vacancies, r.cleanQual, r.rowSalary, r.rowFee]
            .join(' ')
            .toLowerCase()
            .includes(q)
        )
      : [...indexedRows];

    list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'index') {
        cmp = a.originalIndex - b.originalIndex;
      } else if (sortKey === 'postName') {
        cmp = a.postName.localeCompare(b.postName, 'bn');
      } else if (sortKey === 'vacancies') {
        cmp = (a.numericVacancies ?? -1) - (b.numericVacancies ?? -1);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [indexedRows, filterText, sortKey, sortDir]);

  const filteredVacancyTotal = useMemo(
    () => filteredAndSorted.reduce((sum, r) => sum + (r.numericVacancies || 0), 0),
    [filteredAndSorted]
  );

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'vacancies' ? 'desc' : 'asc');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown className="w-3.5 h-3.5 text-emerald-300/60 shrink-0" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-amber-300 shrink-0" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
    );
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input')) return;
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

  const totalColumns = 5 + (showSalaryColumn ? 1 : 0) + (showApplyColumn ? 1 : 0);

  return (
    <section id="circular-positions-chart" className="space-y-3">
      {indexedRows.length >= 6 && (
        <div className="flex justify-end">
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder={bn('পদ খুঁজুন...', 'Search post...')}
              aria-label={bn('পদের তালিকা ফিল্টার করুন', 'Filter positions table')}
              className="w-full min-h-[44px] sm:min-h-[40px] pl-9 pr-9 py-1.5 rounded-xl bg-[#062317] border border-[#1e5c42] text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-400"
            />
            {filterText && (
              <button
                type="button"
                onClick={() => setFilterText('')}
                aria-label={bn('সার্চ মুছুন', 'Clear search')}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-white absolute right-1.5 top-1/2 -translate-y-1/2"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Unified Draggable Column & Row Table — Entire Table Slides Left/Right Together */}
      <div
        ref={scrollRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onPointerLeave={handlePointerEnd}
        className={`overflow-x-auto rounded-2xl border border-[#1f6246] bg-[#062317] shadow-inner select-none sm:select-text ${
          isDragging ? 'cursor-grabbing select-none' : 'cursor-grab'
        }`}
      >
        <table className="w-full min-w-[680px] text-left border-collapse text-xs sm:text-[13px]">
          <thead>
            <tr className="bg-[#0e422c] text-emerald-100 border-b-2 border-[#23704f]">
              <th
                scope="col"
                className="w-14 border-r border-[#1f6246] p-0 text-center whitespace-nowrap"
              >
                <button
                  type="button"
                  onClick={() => toggleSort('index')}
                  className="w-full min-h-[46px] px-2.5 py-2.5 font-extrabold inline-flex items-center justify-center gap-1 hover:bg-[#145439] transition-colors whitespace-nowrap"
                >
                  <span>{bn('ক্র.', 'SL')}</span>
                  {renderSortIcon('index')}
                </button>
              </th>
              <th
                scope="col"
                className="min-w-[210px] border-r border-[#1f6246] p-0"
              >
                <button
                  type="button"
                  onClick={() => toggleSort('postName')}
                  className="w-full min-h-[46px] px-3.5 py-2.5 font-extrabold inline-flex items-center justify-between gap-1.5 text-left hover:bg-[#145439] transition-colors whitespace-nowrap"
                >
                  <span>{bn('পদের নাম', 'Post Name')}</span>
                  {renderSortIcon('postName')}
                </button>
              </th>
              <th
                scope="col"
                className="min-w-[105px] border-r border-[#1f6246] p-0 text-center whitespace-nowrap"
              >
                <button
                  type="button"
                  onClick={() => toggleSort('vacancies')}
                  className="w-full min-h-[46px] px-3 py-2.5 font-extrabold inline-flex items-center justify-center gap-1 hover:bg-[#145439] transition-colors whitespace-nowrap"
                >
                  <span>{bn('পদসংখ্যা', 'Vacancies')}</span>
                  {renderSortIcon('vacancies')}
                </button>
              </th>
              <th
                scope="col"
                className="min-w-[200px] border-r border-[#1f6246] px-3.5 py-3 font-extrabold whitespace-nowrap"
              >
                {bn('আবেদন যোগ্যতা', 'Eligibility')}
              </th>
              {showSalaryColumn && (
                <th
                  scope="col"
                  className="min-w-[140px] border-r border-[#1f6246] px-3.5 py-3 font-extrabold whitespace-nowrap"
                >
                  {bn('বেতন / গ্রেড', 'Salary / Grade')}
                </th>
              )}
              <th
                scope="col"
                className={`min-w-[120px] px-3.5 py-3 font-extrabold whitespace-nowrap ${
                  showApplyColumn ? 'border-r border-[#1f6246]' : ''
                }`}
              >
                {bn('আবেদন ফি', 'Fee')}
              </th>
              {showApplyColumn && (
                <th
                  scope="col"
                  className="min-w-[96px] px-3 py-3 font-extrabold text-center whitespace-nowrap"
                >
                  {bn('আবেদন', 'Apply')}
                </th>
              )}
            </tr>
          </thead>

          <tbody>
            {filteredAndSorted.length === 0 ? (
              <tr>
                <td
                  colSpan={totalColumns}
                  className="py-8 px-4 text-center text-slate-300 text-xs sm:text-sm"
                >
                  {bn('কোনো পদ পাওয়া যায়নি।', 'No matching positions found.')}
                </td>
              </tr>
            ) : (
              filteredAndSorted.map((row, displayIdx) => {
                const isEven = displayIdx % 2 === 1;
                const rowBg = isEven ? 'bg-[#082d1e]' : 'bg-[#062317]';

                return (
                  <tr
                    key={`${row.postName}-${row.originalIndex}`}
                    className={`${rowBg} hover:bg-[#114c34] border-b border-[#195039] transition-colors align-top`}
                  >
                    <td className="border-r border-[#195039] px-2.5 py-3 text-center font-bold tabular-nums text-emerald-300">
                      {row.originalIndex + 1}
                    </td>

                    <td className="border-r border-[#195039] px-3.5 py-3 font-bold text-white leading-snug">
                      {row.postName}
                    </td>

                    <td className="border-r border-[#195039] px-3 py-3 text-center font-extrabold text-amber-300 tabular-nums whitespace-nowrap">
                      {row.vacancies || <span className="text-slate-400 font-medium">—</span>}
                    </td>

                    <td className="border-r border-[#195039] px-3.5 py-3 text-slate-100 leading-relaxed">
                      {row.cleanQual ? (
                        <span className="whitespace-pre-wrap">{row.cleanQual}</span>
                      ) : hasPdf ? (
                        <button
                          type="button"
                          onClick={onJumpToPdf}
                          className="text-indigo-300 hover:text-indigo-200 underline underline-offset-2 text-xs font-semibold"
                        >
                          PDF
                        </button>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>

                    {showSalaryColumn && (
                      <td className="border-r border-[#195039] px-3.5 py-3 text-emerald-100 tabular-nums leading-snug">
                        {row.rowSalary ? (
                          <span>{row.rowSalary}</span>
                        ) : hasPdf ? (
                          <button
                            type="button"
                            onClick={onJumpToPdf}
                            className="text-indigo-300 hover:text-indigo-200 underline underline-offset-2 text-xs font-semibold"
                          >
                            PDF
                          </button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    )}

                    <td
                      className={`px-3.5 py-3 tabular-nums leading-snug ${
                        showApplyColumn ? 'border-r border-[#195039]' : ''
                      }`}
                    >
                      {row.rowFee ? (
                        <span className="font-semibold text-white">{row.rowFee}</span>
                      ) : hasPdf ? (
                        <button
                          type="button"
                          onClick={onJumpToPdf}
                          className="text-indigo-300 hover:text-indigo-200 underline underline-offset-2 text-xs font-semibold"
                        >
                          PDF
                        </button>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>

                    {showApplyColumn && (
                      <td className="px-2.5 py-2.5 text-center align-middle">
                        {row.rowApplyUrl ? (
                          <a
                            href={row.rowApplyUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-red-600/90 hover:bg-red-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors"
                          >
                            <span>{bn('আবেদন', 'Apply')}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="text-slate-500 text-xs">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>

          <tfoot>
            <tr className="bg-[#0d3e2a] border-t-2 border-[#23704f] text-xs font-extrabold text-emerald-100">
              <td className="border-r border-[#1f6246] px-2.5 py-3 text-center text-emerald-300">
                Σ
              </td>
              <td className="border-r border-[#1f6246] px-3.5 py-3 text-white whitespace-nowrap tabular-nums">
                {bn(`মোট: ${filteredAndSorted.length} টি পদ`, `Total: ${filteredAndSorted.length}`)}
              </td>
              <td className="border-r border-[#1f6246] px-3 py-3 text-center text-amber-300 tabular-nums whitespace-nowrap">
                {filteredVacancyTotal > 0
                  ? bn(`${filteredVacancyTotal} টি`, `${filteredVacancyTotal}`)
                  : '—'}
              </td>
              <td colSpan={totalColumns - 3} className="px-3.5 py-3" />
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
};
