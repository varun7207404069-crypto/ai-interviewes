import React, { Suspense } from 'react';
import AppLayout from '@/components/AppLayout';
import CalendlySchedulingContent from './components/CalendlySchedulingContent';
import DaylightLoader from '@/components/ui/DaylightLoader';

export default function CalendlySchedulingPage() {
  return (
    <AppLayout>
      <Suspense fallback={<div className="flex items-center justify-center h-64"><DaylightLoader size="lg" /></div>}>
        <CalendlySchedulingContent />
      </Suspense>
    </AppLayout>
  );
}
