import React, { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';

interface ExamCountdownTimerProps {
  durationSeconds: number;
  sessionKey: string;
  active: boolean;
  onExpire: () => void;
  bn: (bnText: string, enText: string) => string;
}

function formatDuration(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const ExamCountdownTimer: React.FC<ExamCountdownTimerProps> = ({
  durationSeconds,
  sessionKey,
  active,
  onExpire,
  bn,
}) => {
  const safeTotal = Math.max(1, Math.floor(durationSeconds));
  const [secondsLeft, setSecondsLeft] = useState<number>(safeTotal);
  const onExpireRef = useRef(onExpire);
  const expiredFiredRef = useRef(false);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    if (!active) return;
    expiredFiredRef.current = false;
    const deadline = Date.now() + safeTotal * 1000;
    setSecondsLeft(safeTotal);

    const tick = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0 && !expiredFiredRef.current) {
        expiredFiredRef.current = true;
        onExpireRef.current();
      }
    };

    const intervalId = window.setInterval(tick, 500);
    return () => window.clearInterval(intervalId);
  }, [active, safeTotal, sessionKey]);

  const pct = Math.max(0, Math.min(100, Math.round((secondsLeft / safeTotal) * 100)));
  const isCritical = secondsLeft <= 60;
  const isWarning = !isCritical && (secondsLeft <= 300 || pct <= 20);

  return (
    <div className="flex flex-col items-end gap-1" aria-live="polite">
      <div
        title={bn('অবশিষ্ট সময় (সময় শেষ হলে অটো-সাবমিট হবে)', 'Time remaining (auto-submits on expiry)')}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-mono text-sm font-extrabold border tabular-nums transition-colors ${
          isCritical
            ? 'bg-rose-500/20 border-rose-500/60 text-rose-300 animate-pulse'
            : isWarning
              ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
              : 'bg-[#091122] border-slate-700 text-emerald-300'
        }`}
      >
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>{formatDuration(secondsLeft)}</span>
      </div>
      <div className="w-full min-w-[84px] h-1 rounded-full bg-slate-800 overflow-hidden">
        <div
          className={`h-full transition-all duration-500 ${
            isCritical ? 'bg-rose-500' : isWarning ? 'bg-amber-400' : 'bg-emerald-500'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};
