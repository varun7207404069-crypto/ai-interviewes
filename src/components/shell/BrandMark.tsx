import React from 'react';

/** Vector take on the product logo: a speech bubble carrying a pulse line. */
export default function BrandMark({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <path
        d="M7 3h18a5 5 0 0 1 5 5v11a5 5 0 0 1-5 5H15.5l-6.2 5.1c-.7.6-1.8.1-1.8-.8V24H7a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5Z"
        fill="rgb(var(--primary-c))"
      />
      <path
        d="M6 13.6h6.2l1.7-4.2 2.6 8.6 2.1-6 1.3 1.6H26"
        stroke="#fff"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Wordmark({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  return (
    <span className="flex items-center gap-2.5">
      <BrandMark size={30} />
      <span
        className={`font-display text-[18px] font-800 tracking-[-0.02em] leading-none whitespace-nowrap ${
          tone === 'light' ? 'text-white' : 'text-foreground'
        }`}
      >
        Smart Interviewer
      </span>
    </span>
  );
}
