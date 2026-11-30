import AppLayout from '@/components/AppLayout';

export default function InterviewsPage() {
  return (
    <AppLayout role="recruiter">
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-700 text-foreground">Interviews</h1>
          <p className="text-sm text-muted-foreground mt-1">Manage all scheduled and completed interviews.</p>
        </div>
        <div className="bg-card border border-border rounded-xl p-8 text-center">
          <p className="text-sm text-muted-foreground">View your <a href="/recruiter-calendar" className="text-primary font-600 hover:underline">Interview Calendar</a> for scheduling.</p>
        </div>
      </div>
    </AppLayout>
  );
}
