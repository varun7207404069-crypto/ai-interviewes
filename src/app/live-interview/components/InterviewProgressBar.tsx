import React from 'react';

interface InterviewProgressBarProps {
  current: number;
  total: number;
  answered: number;
}

export default function InterviewProgressBar({ current, total, answered }: InterviewProgressBarProps) {
  const safeTotal = Math.max(1, total || 1);
  const segments = Math.min(safeTotal, 12);

  return (
    <div className="tile tile-sun rounded-[28px] px-6 py-5 shrink-0">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[12.5px] font-700">Question</p>
          <p className="font-display text-[44px] leading-[0.95] font-800 tabular-nums tracking-[-0.03em] mt-1">
            {current}<span className="text-[22px] opacity-60"> / {total}</span>
          </p>
        </div>
        <p className="text-[12.5px] font-700 tabular-nums pb-1">{answered} answered</p>
      </div>
      <div className="mt-4 flex gap-1.5" aria-hidden="true">
        {Array.from({ length: segments }).map((_, i) => {
          const done = i < Math.round((answered / safeTotal) * segments);
          const active = !done && i === Math.round((answered / safeTotal) * segments) && current > 0;
          return (
            <span
              key={i}
              className={`h-2.5 flex-1 rounded-full transition-colors duration-500 ${
                done ? 'bg-[#12131A]' : active ? 'bg-[#12131A]/45 animate-pulse' : 'bg-[#12131A]/15'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}
