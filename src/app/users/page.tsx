import AppLayout from '@/components/AppLayout';

export default function UsersPage() {
  return (
    <AppLayout role="admin">
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-700 text-foreground">Users</h1>
          <p className="text-sm text-muted-foreground mt-1">Manage all platform users.</p>
        </div>
        <div className="bg-card border border-border rounded-xl p-8 text-center">
          <p className="text-sm text-muted-foreground">User management is available in <a href="/admin-dashboard" className="text-primary font-600 hover:underline">Admin Control</a>.</p>
        </div>
      </div>
    </AppLayout>
  );
}
