'use client';
import React from 'react';
import { Clock, Lock } from 'lucide-react';

interface ComingSoonProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  variant?: 'card' | 'page' | 'inline';
  expectedDate?: string;
  adminNote?: string;
}

export function ComingSoon({
  title,
  description,
  icon,
  variant = 'card',
  expectedDate,
  adminNote,
}: ComingSoonProps) {
  if (variant === 'inline') {
    return (
      <div className="flex items-center gap-2 px-3 py-2 bg-muted border border-border rounded-lg">
        <Clock size={13} className="text-ink-3 shrink-0" />
        <span className="text-xs font-600 text-ink-2">{title}: coming soon</span>
      </div>
    );
  }

  if (variant === 'page') {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-6">
        <div className="w-14 h-14 rounded-xl bg-muted text-ink-2 flex items-center justify-center mb-5">
          {icon || <Clock size={24} />}
        </div>
        <span className="chip bg-muted text-muted-foreground mb-3">Coming soon</span>
        <h2 className="text-[22px] font-600 text-foreground mb-2">{title}</h2>
        {description && (
          <p className="text-sm text-muted-foreground max-w-md leading-relaxed mb-4">{description}</p>
        )}
        {adminNote && (
          <p className="text-xs text-muted-foreground max-w-sm leading-relaxed bg-muted border border-border rounded-xl px-4 py-3">
            {adminNote}
          </p>
        )}
        {expectedDate && (
          <p className="text-xs text-muted-foreground mt-3">Expected: {expectedDate}</p>
        )}
      </div>
    );
  }

  // card variant
  return (
    <div className="surface border-dashed bg-muted/40 p-5 flex flex-col">
      <div className="flex items-start justify-between gap-3">
        <div className="w-10 h-10 rounded-lg bg-muted text-ink-3 grid place-items-center">
          {icon || <Lock size={18} />}
        </div>
        <span className="chip bg-muted text-muted-foreground"><Clock size={11} /> Coming soon</span>
      </div>
      <h3 className="mt-3 text-[14px] font-600 text-ink-2">{title}</h3>
      {description && <p className="mt-0.5 text-[13px] text-muted-foreground">{description}</p>}
      {adminNote && <p className="mt-3 text-[12.5px] text-muted-foreground leading-relaxed">{adminNote}</p>}
    </div>
  );
}

interface LockedFeatureProps {
  title: string;
  reason: string;
  ctaLabel?: string;
  ctaHref?: string;
  prerequisites?: string[];
}

export function LockedFeature({ title, reason, ctaLabel, ctaHref, prerequisites }: LockedFeatureProps) {
  return (
    <div className="bg-card rounded-2xl border border-border shadow-sm p-6 text-center">
      <div className="w-14 h-14 rounded-2xl bg-muted border border-border flex items-center justify-center mx-auto mb-4">
        <Lock size={24} className="text-muted-foreground" />
      </div>
      <h3 className="text-base font-800 text-foreground mb-2">{title}</h3>
      <p className="text-sm text-muted-foreground mb-4 leading-relaxed max-w-sm mx-auto">{reason}</p>
      {prerequisites && prerequisites.length > 0 && (
        <div className="bg-muted rounded-xl p-4 mb-4 text-left">
          <p className="text-xs font-700 text-foreground mb-2">Prerequisites:</p>
          <ul className="space-y-1.5">
            {prerequisites.map((p, i) => (
              <li key={i} className="flex items-center gap-2 text-xs text-muted-foreground">
                <div className="w-4 h-4 rounded-full border-2 border-border flex items-center justify-center shrink-0">
                  <div className="w-1.5 h-1.5 rounded-full bg-muted" />
                </div>
                {p}
              </li>
            ))}
          </ul>
        </div>
      )}
      {ctaHref && ctaLabel && (
        <a
          href={ctaHref}
          className="inline-flex items-center gap-2 bg-primary hover:bg-primary-deep text-white text-sm font-700 px-5 py-2.5 rounded-xl transition-colors"
        >
          {ctaLabel}
        </a>
      )}
    </div>
  );
}
