import { Suspense } from 'react';
import QuestionBankAuditContent from './components/QuestionBankAuditContent';
import DaylightLoader from '@/components/ui/DaylightLoader';

export default function QuestionBankAuditPage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center min-h-screen"><DaylightLoader size="lg" /></div>}>
      <QuestionBankAuditContent />
    </Suspense>
  );
}
