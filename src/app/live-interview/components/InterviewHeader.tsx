import React from 'react';

import AppLogo from '@/components/ui/AppLogo';
import { Wifi, Clock, X } from 'lucide-react';

interface InterviewHeaderProps {
  company: string;
  role: string;
  elapsed: string;
  totalDuration: number;
  elapsedSeconds: number;
  onEndInterview: () => void;
}

export default function InterviewHeader({
  company, role, elapsed, totalDuration, elapsedSeconds, onEndInterview
}: InterviewHeaderProps) {
  const totalSeconds = totalDuration * 60;
  const remaining = totalSeconds - elapsedSeconds;
  const remainingMin = Math.floor(remaining / 60);
  const isWarning = remaining < 600; // < 10 min
  const usedPct = totalSeconds > 0 ? Math.min(100, Math.max(0, (elapsedSeconds / totalSeconds) * 100)) : 0;

  const formatRemaining = () => {
    if (remaining <= 0) return '0:00 left';
    return `${remainingMin}m left`;
  };

  return (
    <header className="shrink-0 flex items-center gap-3 lg:gap-4">
      <div className="flex-1 min-w-0 h-[68px] bg-card rounded-[28px] flex items-center gap-3 px-5">
        <AppLogo size={30} />
        <div className="min-w-0">
          <p className="font-display text-[17px] font-800 tracking-[-0.02em] text-foreground leading-tight truncate">{company}</p>
          <p className="text-[12.5px] text-ink-2 leading-tight truncate">{role}</p>
        </div>
        <div className="flex-1" />
        <div className="hidden sm:flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#C8F3DC] text-[#0B3D25] text-[12.5px] font-700">
          <span className="w-2 h-2 rounded-full bg-[#12B76A] pulse-dot" />
          <Wifi size={14} />
          Connected
        </div>
      </div>

      {/* Timer tile */}
      <div
        className={`h-[68px] rounded-[28px] px-5 flex items-center gap-3 shrink-0 transition-colors ${
          isWarning ? 'bg-[#FF7A59] text-[#12131A]' : 'bg-[#FFD23F] text-[#12131A]'
        }`}
      >
        <Clock size={18} className="hidden sm:block" />
        <div>
          <p className="font-display text-[24px] leading-none font-800 tabular-nums tracking-[-0.02em]">{elapsed}</p>
          <div className="mt-1.5 flex items-center gap-2">
            <span className="hidden sm:block w-16 h-1.5 rounded-full bg-[#12131A]/15 overflow-hidden">
              <span className="block h-full rounded-full bg-[#12131A] transition-all duration-700" style={{ width: `${usedPct}%` }} />
            </span>
            <span className="text-[11px] font-600 leading-none">{formatRemaining()}</span>
          </div>
        </div>
      </div>

      {/* End interview */}
      <button
        onClick={onEndInterview}
        className="h-[68px] rounded-[28px] px-5 shrink-0 bg-[#12131A] text-white flex items-center gap-2 text-[13.5px] font-700 transition-transform duration-200 hover:-translate-y-0.5 active:scale-95"
      >
        <span className="w-7 h-7 rounded-full bg-[#FF5A4E] flex items-center justify-center"><X size={15} strokeWidth={3} /></span>
        <span className="hidden sm:inline">End interview</span>
      </button>
    </header>
  );
}
