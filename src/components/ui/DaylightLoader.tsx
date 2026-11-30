'use client';
import React from 'react';
import { usePathname } from 'next/navigation';

export type LoaderVariant = 'voice' | 'tiles' | 'ring' | 'dots' | 'pill' | 'morph';

const VARIANTS: LoaderVariant[] = ['voice', 'tiles', 'ring', 'dots', 'pill', 'morph'];

/**
 * Which loader suits which module. Matched against the first part of the path;
 * anything not listed gets a stable pick from all six, so every module always
 * shows the same one.
 */
const BY_MODULE: [RegExp, LoaderVariant][] = [
  // talking to the AI interviewer
  [/^(interview-setup|live-interview|recruiter-interview|book-interview|interview-calendar|calendly|practice|lsrw|company-interviews|subject-interviews|invitations|coding-assessment)/, 'voice'],
  // scores, results and analytics
  [/^(insights|interview-results|interview-performance|interview-feedback|interview-history|progress|ats-scoring|certificates|candidate-360|interviewer-performance|report|analytics|credit-roi|credit-report|performance-monitor|realtime-monitor)/, 'ring'],
  // libraries, catalogues and admin boards
  [/^(courses|company-packs|question-bank|admin|jobs|job-offers|assessments|placement|super-admin|org-admin|institution|crm|candidate-segments|users|user-management|skills|resume|recruiter-dashboard)/, 'tiles'],
  // money, credits, exports and background jobs
  [/^(subscription|billing|pricing|b2b-pricing|credit|admin-credit|bulk|recruiter-bulk|job-queue|workflow|automation|dead-letter|payment|admin-payment)/, 'pill'],
  // messages and people
  [/^(inbox|notifications|support|email|referral|help|feedback)/, 'dots'],
  // settings, security and sign-in
  [/^(settings|security|api-key|ip-whitelist|rbac|rls|audit|session|login|register|forgot|reset|mfa|provider|connectivity|alert|ai-provider|pre-launch)/, 'morph'],
];

export function loaderForPath(pathname: string | null | undefined): LoaderVariant {
  const seg = (pathname || '').split('/').filter(Boolean)[0] || 'insights';
  for (const [re, v] of BY_MODULE) if (re.test(seg)) return v;
  let h = 0;
  for (let i = 0; i < seg.length; i++) h = (h * 31 + seg.charCodeAt(i)) >>> 0;
  return VARIANTS[h % VARIANTS.length];
}

const SCALE = { sm: 0.4, md: 0.6, lg: 0.8, xl: 1 } as const;

interface DaylightLoaderProps {
  /** Leave unset to use the loader that belongs to the current module */
  variant?: LoaderVariant;
  size?: keyof typeof SCALE;
  /** Text shown under the loader */
  label?: React.ReactNode;
  /** Single colour (inherits text colour), for use on buttons and coloured tiles */
  mono?: boolean;
  className?: string;
}

export default function DaylightLoader({ variant, size = 'xl', label, mono, className = '' }: DaylightLoaderProps) {
  const pathname = usePathname();
  const v = variant ?? loaderForPath(pathname);
  const s = SCALE[size];
  const box = Math.round(56 * s);

  const mark = (
    <span
      className={`dl dl-${v} ${mono ? 'dl-mono' : ''}`}
      style={{ width: v === 'pill' ? Math.round(120 * s) : box, height: box, ['--dl' as string]: s }}
      role="status"
      aria-label={typeof label === 'string' ? label : 'Loading'}
    >
      {v === 'voice' && [0, 1, 2, 3, 4].map((i) => <i key={i} />)}
      {v === 'tiles' && [0, 1, 2, 3].map((i) => <i key={i} />)}
      {v === 'dots' && [0, 1, 2].map((i) => <i key={i} />)}
      {v === 'pill' && <i />}
      {v === 'morph' && <i />}
      {v === 'ring' && (
        <svg viewBox="0 0 50 50" width={box} height={box} aria-hidden="true">
          <circle className="dl-track" cx="25" cy="25" r="20" fill="none" strokeWidth="6" />
          <g>
            <circle className="dl-arc" cx="25" cy="25" r="20" fill="none" strokeWidth="6" strokeLinecap="round" strokeDasharray="70 126" />
            <circle className="dl-head" cx="45" cy="25" r="5" strokeWidth="2" />
          </g>
        </svg>
      )}
    </span>
  );

  if (!label) return className ? <span className={`inline-flex ${className}`}>{mark}</span> : mark;
  return (
    <div className={`flex flex-col items-center justify-center gap-4 ${className}`}>
      {mark}
      <p className="text-sm font-500 text-muted-foreground">{label}</p>
    </div>
  );
}
