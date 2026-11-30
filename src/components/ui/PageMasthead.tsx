import React from 'react';

export interface MastheadStat {
  label: string;
  value: React.ReactNode;
  tone?: 'default' | 'good' | 'warn';
}

interface PageMastheadProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Buttons or links aligned with the title */
  actions?: React.ReactNode;
  /** Small set of headline figures shown beside the title */
  stats?: MastheadStat[];
  /** Plain text header, for hubs that already lead with a colour tile */
  plain?: boolean;
  className?: string;
}

/**
 * Standard page header. By default it is a Daylight colour tile (the tone is
 * set per section by the shell) with the key figures as smaller tiles beside
 * it. `plain` keeps it as text on the canvas.
 */
export default function PageMasthead({ title, description, actions, stats, plain, className = '' }: PageMastheadProps) {
  if (plain) {
    return (
      <header className={`plain-head flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between pb-2 ${className}`}>
        <div className="min-w-0 max-w-2xl">
          <h1 className="font-display text-[34px] sm:text-[42px] leading-[1.02] font-800 tracking-[-0.03em] text-foreground">{title}</h1>
          {description && <p className="mt-2.5 text-[15px] leading-relaxed text-ink-2">{description}</p>}
        </div>
        {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
      </header>
    );
  }

  return (
    <header className={`flex flex-col lg:flex-row gap-4 ${className}`}>
      <div className="page-hero flex-1 min-w-0 flex flex-col justify-between gap-6">
        <div className="min-w-0 max-w-2xl">
          <h1 className="font-display">{title}</h1>
          {description && <p className="mt-3 text-[15.5px] leading-relaxed">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>

      {stats?.length ? (
        <dl className={`hero-stats grid gap-4 shrink-0 ${stats.length > 2 ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-1'} ${stats.length > 2 ? 'lg:w-[360px]' : 'lg:w-[190px]'}`}>
          {stats.map((s) => (
            <div key={s.label} className="hero-stat flex flex-col justify-between gap-3 px-5 py-4 min-h-[92px]">
              <dt className="text-[12.5px] font-600 leading-tight">{s.label}</dt>
              <dd className="font-display text-[30px] leading-none font-800 tabular-nums tracking-[-0.02em]">{s.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </header>
  );
}
