'use client';
import React from 'react';
import dynamic from 'next/dynamic';

const RecruiterInterviewClient = dynamic(
  () => import('./components/RecruiterInterviewClient'),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-screen bg-stage flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-primary animate-pulse" />
          <p className="text-[13px] text-ink-2">Loading interview room...</p>
        </div>
      </div>
    ),
  }
);

export default function RecruiterInterviewPage() {
  return <RecruiterInterviewClient />;
}
