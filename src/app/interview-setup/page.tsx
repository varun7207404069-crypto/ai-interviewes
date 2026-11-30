'use client';
import React, { Suspense } from 'react';
import PreInterviewStepper from './components/PreInterviewStepper';
import DaylightLoader from '@/components/ui/DaylightLoader';

export default function InterviewSetupPage() {
  return (
    <Suspense fallback={<DaylightLoader />}>
      <PreInterviewStepper />
    </Suspense>
  );
}
