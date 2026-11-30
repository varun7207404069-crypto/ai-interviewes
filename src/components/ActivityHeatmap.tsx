'use client';
import React, { useState, useEffect, useMemo } from 'react';

interface HeatmapCell {
  date: string;
  value: number;
  label?: string;
}

interface ActivityHeatmapProps {
  title?: string;
  subtitle?: string;
  data?: HeatmapCell[];
  colorScheme?: 'teal' | 'blue' | 'violet' | 'amber';
  mode?: 'weekly' | 'monthly' | 'hourly';
  'data-tour'?: string;
}

const COLOR_SCHEMES = {
  teal: ['bg-primary-soft', 'bg-primary-soft', 'bg-primary/45', 'bg-primary', 'bg-primary-deep'],
  blue: ['bg-primary-soft', 'bg-primary-soft', 'bg-primary/45', 'bg-primary', 'bg-primary-deep'],
  violet: ['bg-primary-soft', 'bg-primary-soft', 'bg-primary/45', 'bg-primary', 'bg-primary-deep'],
  amber: ['bg-amber-50', 'bg-amber-100', 'bg-amber-300', 'bg-amber-500', 'bg-amber-700'],
};

const LEGEND_COLORS = {
  teal: ['#F0FDFB', '#D9DEFA', '#8C9DFF', '#2B4BFF', '#1E36C9'],
  blue: ['#EFF6FF', '#D9DEFA', '#8C9DFF', '#3B82F6', '#1D4ED8'],
  violet: ['#F5F3FF', '#DDD6FE', '#A78BFA', '#7C3AED', '#5B21B6'],
  amber: ['#FFFBEB', '#FDE68A', '#FCD34D', '#F59E0B', '#B45309'],
};

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HOUR_LABELS = ['12a', '3a', '6a', '9a', '12p', '3p', '6p', '9p'];

function getEmptyWeeklyCells(): HeatmapCell[] {
  const cells: HeatmapCell[] = [];
  const now = new Date();
  for (let w = 11; w >= 0; w--) {
    for (let d = 0; d < 7; d++) {
      const date = new Date(now);
      date.setDate(date.getDate() - w * 7 - (6 - d));
      const key = date.toISOString().split('T')[0];
      cells.push({
        date: key,
        value: 0,
        label: `${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}: 0 sessions`,
      });
    }
  }
  return cells;
}

function getEmptyHourlyCells(): HeatmapCell[] {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const cells: HeatmapCell[] = [];
  for (let d = 0; d < 7; d++) {
    for (let h = 0; h < 24; h++) {
      cells.push({
        date: `${days[d]}-${h}`,
        value: 0,
        label: `${days[d]} ${h}:00 — 0 interviews`,
      });
    }
  }
  return cells;
}

export default function ActivityHeatmap({
  title = 'Activity Heatmap',
  subtitle,
  data,
  colorScheme = 'teal',
  mode = 'weekly',
  'data-tour': dataTour,
}: ActivityHeatmapProps) {
  const fallback = useMemo(
    () => (mode === 'hourly' ? getEmptyHourlyCells() : getEmptyWeeklyCells()),
    [mode]
  );

  const [cells, setCells] = useState<HeatmapCell[]>(() => data ?? fallback);

  useEffect(() => {
    setCells(data && data.length > 0 ? data : fallback);
  }, [data, fallback]);

  const colors = COLOR_SCHEMES[colorScheme];
  const legendColors = LEGEND_COLORS[colorScheme];
  const hasActivity = cells.some((c) => c.value > 0);

  const [tooltip, setTooltip] = React.useState<{ label: string; x: number; y: number } | null>(null);

  if (mode === 'hourly') {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return (
      <div className="bg-card rounded-2xl border border-border shadow-sm p-5" data-tour={dataTour}>
        <div className="flex items-start justify-between mb-4">
          <div>
            <h3 className="text-sm font-800 text-foreground">{title}</h3>
            {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
            {!hasActivity && (
              <p className="text-xs text-muted-foreground mt-1">No interview activity in this window yet.</p>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
            <span>Less</span>
            {legendColors.map((c, i) => (
              <div key={i} className="w-3 h-3 rounded-sm" style={{ backgroundColor: c }} />
            ))}
            <span>More</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[560px]">
            <div className="flex mb-1 ml-8">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="flex-1 text-[9px] text-muted-foreground text-center">{HOUR_LABELS[i]}</div>
              ))}
            </div>
            {days.map((day, d) => (
              <div key={day} className="flex items-center gap-1 mb-0.5">
                <span className="text-[10px] text-muted-foreground w-7 shrink-0">{day}</span>
                <div className="flex flex-1 gap-0.5">
                  {Array.from({ length: 24 }).map((_, h) => {
                    const cell = cells[d * 24 + h];
                    return (
                      <div
                        key={h}
                        className={`flex-1 h-4 rounded-sm cursor-pointer transition-transform hover:scale-110 ${colors[cell?.value ?? 0]}`}
                        onMouseEnter={(e) => {
                          const rect = (e.target as HTMLElement).getBoundingClientRect();
                          setTooltip({ label: cell?.label || '', x: rect.left, y: rect.top });
                        }}
                        onMouseLeave={() => setTooltip(null)}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {tooltip && (
          <div className="fixed z-50 bg-ink text-white text-[11px] px-2.5 py-1.5 rounded-lg shadow-lg pointer-events-none"
            style={{ top: tooltip.y - 36, left: tooltip.x }}>
            {tooltip.label}
          </div>
        )}
      </div>
    );
  }

  const weeks = Math.ceil(cells.length / 7);
  return (
    <div className="bg-card rounded-2xl border border-border shadow-sm p-5" data-tour={dataTour}>
      <div className="flex items-start justify-between mb-4">
        <div>
          <h3 className="text-sm font-800 text-foreground">{title}</h3>
          {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
          {!hasActivity && (
            <p className="text-xs text-muted-foreground mt-1">No interview activity in this window yet.</p>
          )}
        </div>
        <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
          <span>Less</span>
          {legendColors.map((c, i) => (
            <div key={i} className="w-3 h-3 rounded-sm" style={{ backgroundColor: c }} />
          ))}
          <span>More</span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[400px]">
          <div className="flex gap-1">
            <div className="flex flex-col gap-0.5 mr-1 justify-around">
              {DAY_LABELS.map(d => (
                <span key={d} className="text-[9px] text-muted-foreground h-4 flex items-center">{d}</span>
              ))}
            </div>
            <div className="flex gap-0.5 flex-1">
              {Array.from({ length: weeks }).map((_, w) => (
                <div key={w} className="flex flex-col gap-0.5 flex-1">
                  {Array.from({ length: 7 }).map((_, d) => {
                    const cell = cells[w * 7 + d];
                    if (!cell) return <div key={d} className="h-4 rounded-sm" />;
                    return (
                      <div
                        key={d}
                        className={`h-4 rounded-sm cursor-pointer transition-transform hover:scale-110 ${colors[cell.value]}`}
                        onMouseEnter={(e) => {
                          const rect = (e.target as HTMLElement).getBoundingClientRect();
                          setTooltip({ label: cell.label || '', x: rect.left, y: rect.top });
                        }}
                        onMouseLeave={() => setTooltip(null)}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
          <div className="flex mt-1.5 ml-6">
            {['12 weeks ago', '9 weeks ago', '6 weeks ago', '3 weeks ago', 'This week'].map((label, i) => (
              <div key={i} className="flex-1 text-[9px] text-muted-foreground text-center">{label}</div>
            ))}
          </div>
        </div>
      </div>

      {tooltip && (
        <div className="fixed z-50 bg-ink text-white text-[11px] px-2.5 py-1.5 rounded-lg shadow-lg pointer-events-none"
          style={{ top: tooltip.y - 36, left: tooltip.x }}>
          {tooltip.label}
        </div>
      )}
    </div>
  );
}
