'use client';
import React from 'react';
import Link from 'next/link';
import { useCandidateData, CandidateStats } from './CandidateData';
import PageMasthead from '@/components/ui/PageMasthead';
import WalkthroughTrigger from '@/components/WalkthroughTrigger';

export interface HomeTab { id: string; label: string; description: string }

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function summary(s: CandidateStats): string {
  if (!s || s.recentAvg == null) {
    return 'You have no scored interviews yet. Complete a mock interview to set your baseline.';
  }
  const signalLen = Array.isArray(s.signal) ? s.signal.length : 0;
  const parts = [`Your last ${Math.min(3, signalLen)} scored interviews average ${s.recentAvg}.`];
  if (s.latest != null && s.previous != null) {
    const d = s.latest - s.previous;
    parts.push(d === 0 ? `Latest score ${s.latest}, level with the one before.` : `Latest score ${s.latest}, ${d > 0 ? 'up' : 'down'} ${Math.abs(d)} on the one before.`);
  }
  return parts.join(' ');
}

export default function CandidateHome({
  tabs,
  activeId,
  onSelect,
  children,
}: {
  tabs: HomeTab[];
  activeId: string;
  onSelect: (id: string) => void;
  children: React.ReactNode;
}) {
  const { stats, firstName, loading } = useCandidateData();
  const active = tabs?.find((t) => t.id === activeId) || tabs?.[0] || { id: 'overview', label: 'Overview', description: 'Your insights' };
  const overview = active.id === tabs?.[0]?.id;

  return (
    <div>
      <PageMasthead plain
        className="!border-b-0 !pb-5"
        title={`Hello, ${firstName}.`}
        description={overview ? (loading ? ' ' : summary(stats)) : active.description}
        actions={
          <>
            <span className="hidden sm:inline-flex">
              <WalkthroughTrigger role="candidate" autoStart={true} />
            </span>
            <Link href="/interview-results" className="btn btn-quiet">
              View results
            </Link>
          </>
        }
      />

      <nav className="flex gap-2 overflow-x-auto no-scrollbar pt-3" data-tour="candidate-tabs" aria-label="Home views">
        {tabs.map((t) => {
          const on = t.id === activeId;
          return (
            <button
              key={t.id}
              onClick={() => onSelect(t.id)}
              aria-current={on ? 'page' : undefined}
              className={`h-11 px-5 rounded-full text-[14px] font-700 whitespace-nowrap transition-colors ${
                on ? 'bg-foreground text-background' : 'bg-card text-ink-2 hover:text-foreground'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </nav>

      <div className="pt-6">{children}</div>
    </div>
  );
}
