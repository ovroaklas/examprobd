import React from 'react';
import { Bookmark, Check, Lightbulb } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { OptionKey, Question } from '../types';
import { RichText } from './RichText';

interface McqCardProps {
  question: Question;
  index: number;
  expanded: boolean;
  onToggleExpand?: () => void;
  allowBookmark?: boolean;
}

export const McqCard: React.FC<McqCardProps> = ({
  question,
  index,
  expanded,
  onToggleExpand,
  allowBookmark = true,
}) => {
  const { bn, segments, profile, toggleBookmark } = useApp();
  const isSaved = profile.bookmarkedIds.includes(question.id);
  const seg = segments.find((s) => s.id === question.segmentId);
  const sourceLabel = question.sourceName || (seg ? bn(seg.nameBn, seg.nameEn) : '');
  const hasExp = !question.hideExplanation && Boolean((question.explanation || '').trim());

  const optionKeys = (['A', 'B', 'C', 'D'] as OptionKey[]).filter(
    (k) => question.options?.[k] && question.options[k] !== '-'
  );

  return (
    <article className="bg-[#0b3624] border border-[#174a35]/90 hover:border-emerald-500/45 rounded-2xl p-4 sm:p-5 transition-colors">
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="text-xs font-semibold text-indigo-300 flex items-center gap-2 flex-wrap">
          <span>{sourceLabel}</span>
          {question.subject && (
            <>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="text-slate-400 font-normal">{question.subject}</span>
            </>
          )}
        </div>
        {allowBookmark && (
          <button
            type="button"
            onClick={() => toggleBookmark(question.id)}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 border whitespace-nowrap shrink-0 transition-colors ${
              isSaved
                ? 'bg-amber-500/20 border-amber-500/45 text-amber-200'
                : 'bg-[#10452f] border-[#1e5c42]/70 text-slate-300 hover:text-white'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-amber-300 text-amber-300' : ''}`} />
            <span>{isSaved ? bn('সংরক্ষিত', 'Saved') : bn('সংরক্ষণ', 'Save')}</span>
          </button>
        )}
      </div>

      <h3 className="text-base font-bold text-white leading-relaxed whitespace-pre-line">
        <span className="text-indigo-400 mr-1.5 tabular-nums">{index + 1}.</span>
        <RichText text={question.question} />
      </h3>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-3">
        {optionKeys.map((k) => {
          const isRight = expanded && !question.noSingleAnswer && question.correctAnswer === k;
          return (
            <div
              key={k}
              className={`px-3.5 py-2.5 rounded-xl border text-sm flex items-center justify-between gap-2 transition-colors ${
                isRight
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200 font-semibold'
                  : 'border-[#174a35] bg-[#062317] text-slate-200'
              }`}
            >
              <span>
                <strong className="mr-1.5">{k})</strong>
                <RichText text={question.options[k]} compact />
              </span>
              {isRight && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
            </div>
          );
        })}
      </div>

      {hasExp && onToggleExpand && (
        <div className="mt-3">
          <button
            type="button"
            onClick={onToggleExpand}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/35 text-indigo-200 text-xs font-semibold transition-colors"
          >
            <Lightbulb className="w-3.5 h-3.5 text-amber-300" />
            <span>{expanded ? bn('ব্যাখ্যা লুকান', 'Hide Explanation') : bn('ব্যাখ্যা', 'Explanation')}</span>
          </button>

          {expanded && (
            <div className="mt-3 p-3.5 rounded-xl bg-emerald-950/35 border border-emerald-500/30 text-sm text-emerald-100 leading-relaxed whitespace-pre-line">
              <strong className="text-emerald-300">
                {question.noSingleAnswer
                  ? bn('তথ্য হালনাগাদ / বাতিলকৃত প্রশ্ন', 'Updated / Cancelled Question')
                  : `${bn('সঠিক উত্তর:', 'Correct Answer:')} ${question.correctAnswer}`}
              </strong>{' '}
              — <RichText text={question.explanation} />
            </div>
          )}
        </div>
      )}
    </article>
  );
};
