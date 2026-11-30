'use client';
import dynamic from 'next/dynamic';

export default dynamic(
  () => import('./RecruiterInterviewScreen'),
  {
    loading: () => (
      <div className="min-h-screen bg-stage flex items-center justify-center">
        <div className="text-center space-y-4">
          <div className="w-12 h-12 border-2 border-glow border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-stage-muted text-sm font-500">Loading Interview Room…</p>
        </div>
      </div>
    ),
    ssr: false,
  }
);
