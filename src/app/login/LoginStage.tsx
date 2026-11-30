import React from 'react';
import { Wordmark } from '@/components/shell/BrandMark';

const RUBRIC = [
  { label: 'Technical depth', value: 84 },
  { label: 'Communication', value: 79 },
  { label: 'Role fit', value: 88 },
];
const BAR_TINTS = ['#FFD23F', '#FFFFFF', '#FF7A59', '#C8F3DC'];

/** Left half of the sign-in screen: a bold statement with a sample interview and score. */
export default function LoginStage() {
  return (
    <div className="hidden lg:flex lg:w-[48%] xl:w-[50%] h-screen max-h-screen p-3 sm:p-4 lg:p-5 shrink-0">
      <div className="tile-cobalt relative flex-1 rounded-[32px] overflow-hidden p-7 xl:p-9 flex flex-col justify-between h-full">
        <div aria-hidden className="slow-spin absolute -right-24 -top-24 w-[300px] h-[300px] rounded-full border-[36px] border-white/15 border-t-[#FFD23F]" />
        <div className="relative shrink-0 [&_svg_path:first-child]:fill-white [&_svg_path:last-child]:stroke-[#2B4BFF]">
          <Wordmark />
        </div>

        <div className="relative my-auto py-3">
          <h2 className="font-display text-[32px] xl:text-[42px] leading-[1.04] font-800 tracking-[-0.03em] text-white max-w-[480px]">
            Practise the interview before it counts.
          </h2>
          <p className="mt-3 text-[13.5px] xl:text-[15px] leading-relaxed text-white/90 max-w-[420px]">
            AI-led voice interviews, scored against the same rubric every time, with feedback the moment you finish.
          </p>
        </div>

        <div className="relative grid grid-cols-5 gap-3 shrink-0">
          <div className="tile tile-ink col-span-3 !rounded-[22px] p-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-[12px] font-700">
              <span>AI interviewer</span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#C8F3DC] text-[#0B3D25] text-[11px] font-bold">Listening</span>
            </div>
            <div aria-hidden className="h-8 flex items-center gap-1.5">
              {Array.from({ length: 18 }, (_, i) => (
                <span key={i} className="voice-bar flex-1 h-full rounded-full" style={{ background: BAR_TINTS[i % 4], animationDelay: `${i * 70}ms` }} />
              ))}
            </div>
            <p className="font-display text-[14px] xl:text-[15px] leading-snug font-500 line-clamp-2">Walk me through how you would debounce a search box in React.</p>
          </div>
          <div className="tile tile-sun col-span-2 !rounded-[22px] p-4 flex flex-col justify-between" style={{ animationDelay: '120ms' }}>
            <p className="text-[12px] font-700">Sample score</p>
            <p className="font-display text-[44px] xl:text-[52px] leading-none font-800 tracking-[-0.05em] my-1">84</p>
            <ul className="mt-auto space-y-1">
              {RUBRIC.map((r) => (
                <li key={r.label} className="flex justify-between text-[11.5px] font-600">
                  <span className="truncate pr-1">{r.label}</span>
                  <span className="tabular-nums font-bold">{r.value}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
