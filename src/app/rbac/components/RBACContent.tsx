'use client';
import React, { useState, useEffect, useCallback } from 'react';
import { Shield, Users, Building2, Briefcase, GraduationCap, UserCheck, ClipboardList, Cpu, Save, Check, ChevronDown, ChevronRight, Search, Globe, Lock, Eye, Download, Settings, Info, Loader2, RefreshCw } from 'lucide-react';
import { csrfHeaders } from '@/lib/api/apiClient';

type RoleId = 'super_admin' | 'institution_admin' | 'recruiter' | 'candidate' | 'placement_officer' | 'evaluator' | 'faculty' | 'org_admin';
type Tab = 'roles' | 'permissions' | 'tenants';

interface Role {
  id: RoleId;
  name: string;
  description: string;
  icon: React.ReactNode;
  color: string;
  userCount: number;
  isSystem: boolean;
}

interface Permission {
  id: string;
  label: string;
  module: string;
}

interface PermissionModule {
  module: string;
  icon: React.ReactNode;
  permissions: Permission[];
}

interface Tenant {
  id: string;
  name: string;
  type: 'institution' | 'organization';
  plan: string;
  assignedRoles: RoleId[];
  users: number;
  status: 'active' | 'inactive';
}

const ROLES_BASE: Omit<Role, 'userCount'>[] = [
  { id: 'super_admin', name: 'Super Admin', description: 'Full platform-wide access and control', icon: <Shield size={18} />, color: 'bg-red-50 text-red-600 border-red-200', isSystem: true },
  { id: 'institution_admin', name: 'Institution Admin', description: 'Manages an educational institution', icon: <GraduationCap size={18} />, color: 'bg-primary-soft text-primary border-primary/25', isSystem: true },
  { id: 'org_admin', name: 'Organization Admin', description: "Manages an organization's recruitment", icon: <Building2 size={18} />, color: 'bg-primary-soft text-primary border-primary/20', isSystem: true },
  { id: 'recruiter', name: 'Recruiter', description: 'Conducts recruitment and evaluates candidates', icon: <Briefcase size={18} />, color: 'bg-primary-soft text-primary border-primary/25', isSystem: true },
  { id: 'placement_officer', name: 'Placement Officer', description: 'Manages institutional placements and drives', icon: <UserCheck size={18} />, color: 'bg-amber-50 text-amber-600 border-amber-200', isSystem: true },
  { id: 'evaluator', name: 'Evaluator', description: 'Conducts or reviews assessments and interviews', icon: <ClipboardList size={18} />, color: 'bg-orange-50 text-orange-600 border-orange-200', isSystem: true },
  { id: 'faculty', name: 'Faculty', description: 'Manages students, learning and placement prep', icon: <Cpu size={18} />, color: 'bg-primary-soft text-primary border-primary/25', isSystem: true },
  { id: 'candidate', name: 'Candidate', description: 'Takes assessments, interviews and applies for jobs', icon: <Users size={18} />, color: 'bg-green-50 text-green-600 border-green-200', isSystem: true },
];

const PERMISSION_MODULES: PermissionModule[] = [
  {
    module: 'Candidates',
    icon: <Users size={15} />,
    permissions: [
      { id: 'candidate.read', label: 'View Candidates', module: 'Candidates' },
      { id: 'candidate.create', label: 'Create Candidates', module: 'Candidates' },
      { id: 'candidate.update', label: 'Edit Candidates', module: 'Candidates' },
      { id: 'candidate.delete', label: 'Delete Candidates', module: 'Candidates' },
      { id: 'candidate.export', label: 'Export Candidates', module: 'Candidates' },
    ],
  },
  {
    module: 'Jobs',
    icon: <Briefcase size={15} />,
    permissions: [
      { id: 'job.read', label: 'View Jobs', module: 'Jobs' },
      { id: 'job.create', label: 'Create Jobs', module: 'Jobs' },
      { id: 'job.update', label: 'Edit Jobs', module: 'Jobs' },
      { id: 'job.publish', label: 'Publish Jobs', module: 'Jobs' },
      { id: 'job.delete', label: 'Delete Jobs', module: 'Jobs' },
    ],
  },
  {
    module: 'Interviews',
    icon: <ClipboardList size={15} />,
    permissions: [
      { id: 'interview.read', label: 'View Interviews', module: 'Interviews' },
      { id: 'interview.schedule', label: 'Schedule Interviews', module: 'Interviews' },
      { id: 'interview.conduct', label: 'Conduct Interviews', module: 'Interviews' },
      { id: 'interview.evaluate', label: 'Evaluate Interviews', module: 'Interviews' },
      { id: 'interview.delete', label: 'Delete Interviews', module: 'Interviews' },
    ],
  },
  {
    module: 'Assessments',
    icon: <Shield size={15} />,
    permissions: [
      { id: 'assessment.read', label: 'View Assessments', module: 'Assessments' },
      { id: 'assessment.create', label: 'Create Assessments', module: 'Assessments' },
      { id: 'assessment.assign', label: 'Assign Assessments', module: 'Assessments' },
      { id: 'assessment.evaluate', label: 'Evaluate Assessments', module: 'Assessments' },
      { id: 'assessment.delete', label: 'Delete Assessments', module: 'Assessments' },
    ],
  },
  {
    module: 'CRM',
    icon: <Globe size={15} />,
    permissions: [
      { id: 'crm.lead.read', label: 'View Leads', module: 'CRM' },
      { id: 'crm.lead.create', label: 'Create Leads', module: 'CRM' },
      { id: 'crm.deal.read', label: 'View Deals', module: 'CRM' },
      { id: 'crm.deal.create', label: 'Create Deals', module: 'CRM' },
      { id: 'crm.export', label: 'Export CRM Data', module: 'CRM' },
    ],
  },
  {
    module: 'Users & RBAC',
    icon: <Lock size={15} />,
    permissions: [
      { id: 'user.read', label: 'View Users', module: 'Users & RBAC' },
      { id: 'user.create', label: 'Create Users', module: 'Users & RBAC' },
      { id: 'user.update', label: 'Edit Users', module: 'Users & RBAC' },
      { id: 'user.delete', label: 'Delete Users', module: 'Users & RBAC' },
      { id: 'rbac.manage', label: 'Manage RBAC', module: 'Users & RBAC' },
    ],
  },
  {
    module: 'Billing',
    icon: <Download size={15} />,
    permissions: [
      { id: 'billing.read', label: 'View Billing', module: 'Billing' },
      { id: 'billing.manage', label: 'Manage Billing', module: 'Billing' },
      { id: 'billing.export', label: 'Export Invoices', module: 'Billing' },
    ],
  },
  {
    module: 'Analytics',
    icon: <Eye size={15} />,
    permissions: [
      { id: 'analytics.read', label: 'View Analytics', module: 'Analytics' },
      { id: 'analytics.export', label: 'Export Reports', module: 'Analytics' },
      { id: 'analytics.platform', label: 'Platform Analytics', module: 'Analytics' },
    ],
  },
  {
    module: 'Placements',
    icon: <UserCheck size={15} />,
    permissions: [
      { id: 'placement.read', label: 'View Placements', module: 'Placements' },
      { id: 'placement.manage', label: 'Manage Placements', module: 'Placements' },
      { id: 'placement.drive.create', label: 'Create Drives', module: 'Placements' },
    ],
  },
  {
    module: 'System',
    icon: <Settings size={15} />,
    permissions: [
      { id: 'system.audit', label: 'View Audit Logs', module: 'System' },
      { id: 'system.config', label: 'System Configuration', module: 'System' },
      { id: 'system.ai', label: 'AI Management', module: 'System' },
      { id: 'system.tenant', label: 'Tenant Management', module: 'System' },
    ],
  },
];

// Default permission sets per role
const DEFAULT_PERMISSIONS: Record<RoleId, string[]> = {
  super_admin: PERMISSION_MODULES.flatMap(m => m.permissions.map(p => p.id)),
  institution_admin: [
    'candidate.read', 'candidate.create', 'candidate.update', 'candidate.export',
    'job.read', 'interview.read', 'interview.schedule',
    'assessment.read', 'assessment.create', 'assessment.assign',
    'user.read', 'user.create', 'user.update',
    'analytics.read', 'analytics.export',
    'placement.read', 'placement.manage', 'placement.drive.create',
    'billing.read', 'system.audit',
  ],
  org_admin: [
    'candidate.read', 'candidate.create', 'candidate.update', 'candidate.export',
    'job.read', 'job.create', 'job.update', 'job.publish', 'job.delete',
    'interview.read', 'interview.schedule', 'interview.conduct', 'interview.evaluate',
    'assessment.read', 'assessment.create', 'assessment.assign', 'assessment.evaluate',
    'crm.lead.read', 'crm.lead.create', 'crm.deal.read', 'crm.deal.create', 'crm.export',
    'user.read', 'user.create', 'user.update',
    'analytics.read', 'analytics.export',
    'billing.read', 'billing.manage',
    'placement.read',
    'system.audit',
  ],
  recruiter: [
    'candidate.read', 'candidate.create', 'candidate.update', 'candidate.export',
    'job.read', 'job.create', 'job.update', 'job.publish',
    'interview.read', 'interview.schedule', 'interview.conduct', 'interview.evaluate',
    'assessment.read', 'assessment.create', 'assessment.assign', 'assessment.evaluate',
    'crm.lead.read', 'crm.lead.create', 'crm.deal.read', 'crm.deal.create',
    'analytics.read',
    'placement.read',
  ],
  placement_officer: [
    'candidate.read', 'candidate.update',
    'job.read',
    'interview.read', 'interview.schedule',
    'assessment.read', 'assessment.assign',
    'analytics.read',
    'placement.read', 'placement.manage', 'placement.drive.create',
    'system.audit',
  ],
  evaluator: [
    'candidate.read',
    'interview.read', 'interview.conduct', 'interview.evaluate',
    'assessment.read', 'assessment.evaluate',
    'analytics.read',
  ],
  faculty: [
    'candidate.read', 'candidate.create', 'candidate.update',
    'assessment.read', 'assessment.create', 'assessment.assign',
    'analytics.read',
    'placement.read',
  ],
  candidate: [],
};

export default function RBACContent() {
  const [activeTab, setActiveTab] = useState<Tab>('roles');
  const [selectedRole, setSelectedRole] = useState<RoleId>('recruiter');
  const [permissions, setPermissions] = useState<Record<RoleId, string[]>>(DEFAULT_PERMISSIONS);
  const [expandedModules, setExpandedModules] = useState<string[]>(['Candidates', 'Jobs', 'Interviews', 'Assessments']);
  const [searchPerm, setSearchPerm] = useState('');
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [users, setUsers] = useState<{ id: string; full_name: string | null; email: string; role: string }[]>([]);
  const [roleCounts, setRoleCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tenantSearch, setTenantSearch] = useState('');
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  const ROLES: Role[] = ROLES_BASE.map(r => ({
    ...r,
    userCount: roleCounts[r.id] || 0,
  }));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/rbac');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load RBAC data');
      setUsers(json.data || []);
      setRoleCounts(json.roleCounts || {});
      setTenants(
        (json.tenants || []).map((t: Tenant & { assignedRoles?: string[] }) => ({
          ...t,
          assignedRoles: (t.assignedRoles || []).filter((r): r is RoleId =>
            ROLES_BASE.some(rb => rb.id === r),
          ) as RoleId[],
        })),
      );
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load');
      setUsers([]);
      setRoleCounts({});
      setTenants([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const changeUserRole = async (userId: string, newRole: string) => {
    setUpdatingUserId(userId);
    try {
      const res = await fetch('/api/rbac', {
        method: 'PATCH',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ userId, newRole }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update role');
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to update role');
    } finally {
      setUpdatingUserId(null);
    }
  };

  const selectedRoleData = ROLES.find(r => r.id === selectedRole)!;
  const rolePerms = permissions[selectedRole] || [];

  const togglePermission = (permId: string) => {
    if (selectedRole === 'super_admin') return;
    setPermissions(prev => {
      const current = prev[selectedRole] || [];
      const updated = current.includes(permId)
        ? current.filter(p => p !== permId)
        : [...current, permId];
      return { ...prev, [selectedRole]: updated };
    });
  };

  const toggleModule = (module: string) => {
    setExpandedModules(prev =>
      prev.includes(module) ? prev.filter(m => m !== module) : [...prev, module]
    );
  };

  const toggleAllInModule = (module: PermissionModule) => {
    if (selectedRole === 'super_admin') return;
    const modulePerms = module.permissions.map(p => p.id);
    const allEnabled = modulePerms.every(p => rolePerms.includes(p));
    setPermissions(prev => {
      const current = prev[selectedRole] || [];
      const updated = allEnabled
        ? current.filter(p => !modulePerms.includes(p))
        : [...new Set([...current, ...modulePerms])];
      return { ...prev, [selectedRole]: updated };
    });
  };

  const filteredModules = PERMISSION_MODULES.map(m => ({
    ...m,
    permissions: m.permissions.filter(p =>
      !searchPerm || p.label.toLowerCase().includes(searchPerm.toLowerCase())
    ),
  })).filter(m => m.permissions.length > 0 || !searchPerm);

  const filteredTenants = tenants.filter(t =>
    !tenantSearch || t.name.toLowerCase().includes(tenantSearch.toLowerCase())
  );

  const TABS_CONFIG: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'roles', label: 'Roles', icon: <Shield size={15} /> },
    { id: 'permissions', label: 'Permission Matrix', icon: <Lock size={15} /> },
    { id: 'tenants', label: 'Tenants & Users', icon: <Globe size={15} /> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-ink flex items-center justify-center">
            <Shield size={20} className="text-white" />
          </div>
          <div>
            <h1 className="text-xl font-700 text-foreground">RBAC Management</h1>
            <p className="text-sm text-muted-foreground">Live roles from user_profiles — permission matrix is reference (not DB-backed)</p>
          </div>
        </div>
        <button onClick={load} className="flex items-center gap-2 px-4 py-2 border border-border rounded-lg text-sm font-600 text-muted-foreground hover:text-foreground">
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {error && (
        <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-2">{error}</div>
      )}

      <div className="flex gap-1 bg-card border border-border rounded-xl p-1 w-fit">
        {TABS_CONFIG.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={[
              'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-500 transition-all',
              activeTab === tab.id
                ? 'bg-ink text-white shadow-sm'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted',
            ].join(' ')}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {loading && (
        <div className="flex items-center justify-center py-16 text-muted-foreground gap-2 text-sm">
          <Loader2 size={18} className="animate-spin" /> Loading RBAC data…
        </div>
      )}

      {!loading && activeTab === 'roles' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {ROLES.map(role => (
            <div
              key={role.id}
              onClick={() => { setSelectedRole(role.id); setActiveTab('permissions'); }}
              className="bg-card border border-border rounded-xl p-5 cursor-pointer hover:border-primary hover:shadow-md transition-all group"
            >
              <div className="flex items-start justify-between mb-3">
                <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${role.color}`}>
                  {role.icon}
                </div>
                {role.isSystem && (
                  <span className="text-[10px] font-600 text-muted-foreground bg-muted border border-border px-2 py-0.5 rounded-full">System</span>
                )}
              </div>
              <h3 className="font-700 text-foreground text-sm mb-1">{role.name}</h3>
              <p className="text-xs text-muted-foreground mb-4 leading-relaxed">{role.description}</p>
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">
                  <span className="font-700 text-foreground">{role.userCount.toLocaleString()}</span> users
                </span>
                <span className="text-xs font-600 text-primary opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
                  Configure <ChevronRight size={12} />
                </span>
              </div>
              <div className="mt-3 pt-3 border-t border-border">
                <div className="flex items-center gap-1.5">
                  <div className="h-1.5 rounded-full bg-primary flex-1" style={{ width: `${Math.min(100, (DEFAULT_PERMISSIONS[role.id].length / 40) * 100)}%` }} />
                  <span className="text-[10px] text-muted-foreground">{DEFAULT_PERMISSIONS[role.id].length} permissions</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && activeTab === 'permissions' && (
        <div className="grid grid-cols-1 xl:grid-cols-[280px_1fr] gap-5">
          <div className="bg-card border border-border rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-border">
              <p className="text-xs font-700 text-muted-foreground uppercase tracking-wider">Select Role</p>
            </div>
            <div className="p-2 space-y-1">
              {ROLES.map(role => (
                <button
                  key={role.id}
                  onClick={() => setSelectedRole(role.id)}
                  className={[
                    'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all text-left',
                    selectedRole === role.id
                      ? 'bg-ink text-white'
                      : 'text-ink-2 hover:bg-muted',
                  ].join(' ')}
                >
                  <span className={selectedRole === role.id ? 'text-white' : ''}>{role.icon}</span>
                  <span className="font-500 flex-1">{role.name}</span>
                  <span className={`text-[10px] font-600 px-1.5 py-0.5 rounded-full ${selectedRole === role.id ? 'bg-white/20 text-white' : 'bg-muted text-muted-foreground'}`}>
                    {(permissions[role.id] || []).length}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="bg-card border border-border rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-4 flex-wrap">
              <div className="flex items-center gap-3">
                <div className={`w-8 h-8 rounded-lg border flex items-center justify-center ${selectedRoleData.color}`}>
                  {selectedRoleData.icon}
                </div>
                <div>
                  <h3 className="font-700 text-foreground text-sm">{selectedRoleData.name}</h3>
                  <p className="text-xs text-muted-foreground">{rolePerms.length} reference permissions · {selectedRoleData.userCount} live users</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {selectedRole === 'super_admin' && (
                  <span className="flex items-center gap-1.5 text-xs text-amber-600 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg">
                    <Info size={12} /> All permissions locked for Super Admin
                  </span>
                )}
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder="Search permissions..."
                    value={searchPerm}
                    onChange={e => setSearchPerm(e.target.value)}
                    className="pl-8 pr-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:border-primary w-48"
                  />
                </div>
                <button
                  type="button"
                  disabled
                  title="Role permissions are reference-only; assign roles on users below"
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#E8EDF5] text-muted-foreground text-xs font-600 rounded-lg cursor-not-allowed"
                >
                  <Save size={12} /> Save Changes
                </button>
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground px-4 pt-2">
              Role permissions are reference-only; assign roles on users below.
            </p>

            <div className="divide-y divide-border max-h-[600px] overflow-y-auto">
              {filteredModules.map(module => {
                const isExpanded = expandedModules.includes(module.module);
                const modulePerms = module.permissions.map(p => p.id);
                const enabledCount = modulePerms.filter(p => rolePerms.includes(p)).length;
                const allEnabled = enabledCount === modulePerms.length;
                const someEnabled = enabledCount > 0 && !allEnabled;

                return (
                  <div key={module.module}>
                    <div
                      className="flex items-center gap-3 px-5 py-3 cursor-pointer hover:bg-muted transition-colors"
                      onClick={() => toggleModule(module.module)}
                    >
                      <button
                        onClick={e => { e.stopPropagation(); toggleAllInModule(module); }}
                        className={[
                          'w-5 h-5 rounded border-2 flex items-center justify-center transition-colors shrink-0',
                          allEnabled ? 'bg-primary border-primary': someEnabled ?'bg-primary/30 border-primary': 'border-border bg-card',
                          selectedRole === 'super_admin' ? 'cursor-not-allowed' : 'cursor-pointer',
                        ].join(' ')}
                      >
                        {(allEnabled || someEnabled) && <Check size={11} className="text-white" />}
                      </button>
                      <span className="text-muted-foreground">{module.icon}</span>
                      <span className="font-600 text-sm text-foreground flex-1">{module.module}</span>
                      <span className="text-xs text-muted-foreground">{enabledCount}/{modulePerms.length}</span>
                      {isExpanded ? <ChevronDown size={14} className="text-muted-foreground" /> : <ChevronRight size={14} className="text-muted-foreground" />}
                    </div>

                    {isExpanded && (
                      <div className="bg-muted border-t border-border">
                        {module.permissions.map(perm => {
                          const enabled = rolePerms.includes(perm.id);
                          return (
                            <div
                              key={perm.id}
                              onClick={() => togglePermission(perm.id)}
                              className={[
                                'flex items-center gap-3 px-5 py-2.5 cursor-pointer transition-colors',
                                selectedRole === 'super_admin' ? 'cursor-not-allowed' : 'hover:bg-muted',
                              ].join(' ')}
                            >
                              <div className="w-5 h-5 shrink-0" />
                              <div
                                className={[
                                  'w-4 h-4 rounded border-2 flex items-center justify-center transition-colors shrink-0',
                                  enabled ? 'bg-primary border-primary' : 'border-border bg-card',
                                ].join(' ')}
                              >
                                {enabled && <Check size={10} className="text-white" />}
                              </div>
                              <span className="text-sm text-ink-2 flex-1">{perm.label}</span>
                              <code className="text-[10px] text-muted-foreground bg-muted px-2 py-0.5 rounded font-mono">{perm.id}</code>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {!loading && activeTab === 'tenants' && (
        <div className="space-y-6">
          <div>
            <h3 className="text-sm font-700 text-foreground mb-3">Users ({users.length})</h3>
            {users.length === 0 ? (
              <div className="text-center py-10 text-sm text-muted-foreground border border-dashed border-border rounded-xl">No users found</div>
            ) : (
              <div className="bg-card border border-border rounded-xl overflow-hidden">
                <div className="overflow-x-auto max-h-[320px]">
                  <table className="w-full">
                    <thead className="sticky top-0 bg-muted">
                      <tr className="border-b border-border">
                        <th className="text-left px-4 py-3 text-xs font-700 text-muted-foreground uppercase">User</th>
                        <th className="text-left px-4 py-3 text-xs font-700 text-muted-foreground uppercase">Role</th>
                        <th className="text-left px-4 py-3 text-xs font-700 text-muted-foreground uppercase">Change</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {users.slice(0, 100).map(u => (
                        <tr key={u.id} className="hover:bg-muted">
                          <td className="px-4 py-3">
                            <div className="text-sm font-600 text-foreground">{u.full_name || '—'}</div>
                            <div className="text-xs text-muted-foreground">{u.email}</div>
                          </td>
                          <td className="px-4 py-3 text-xs font-mono text-ink-2">{u.role}</td>
                          <td className="px-4 py-3">
                            <select
                              value={u.role}
                              disabled={updatingUserId === u.id}
                              onChange={e => changeUserRole(u.id, e.target.value)}
                              className="text-xs border border-border rounded-lg px-2 py-1.5 bg-card"
                            >
                              {ROLES_BASE.map(r => (
                                <option key={r.id} value={r.id}>{r.name}</option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-sm font-700 text-foreground">Tenants ({tenants.length})</h3>
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search tenants..."
                  value={tenantSearch}
                  onChange={e => setTenantSearch(e.target.value)}
                  className="pl-8 pr-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:border-primary w-64 bg-card"
                />
              </div>
            </div>

            {filteredTenants.length === 0 ? (
              <div className="text-center py-10 text-sm text-muted-foreground border border-dashed border-border rounded-xl">
                No institutions/tenants found
              </div>
            ) : (
              <div className="bg-card border border-border rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-border bg-muted">
                        <th className="text-left px-5 py-3 text-xs font-700 text-muted-foreground uppercase tracking-wider">Tenant</th>
                        <th className="text-left px-4 py-3 text-xs font-700 text-muted-foreground uppercase tracking-wider">Type</th>
                        <th className="text-left px-4 py-3 text-xs font-700 text-muted-foreground uppercase tracking-wider">Plan</th>
                        <th className="text-left px-4 py-3 text-xs font-700 text-muted-foreground uppercase tracking-wider">Users</th>
                        <th className="text-left px-4 py-3 text-xs font-700 text-muted-foreground uppercase tracking-wider">Roles Present</th>
                        <th className="text-left px-4 py-3 text-xs font-700 text-muted-foreground uppercase tracking-wider">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredTenants.map(tenant => (
                        <tr key={tenant.id} className="hover:bg-muted transition-colors">
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3">
                              <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-700 ${tenant.type === 'institution' ? 'bg-primary-soft text-primary' : 'bg-primary-soft text-primary'}`}>
                                {tenant.name.slice(0, 2).toUpperCase()}
                              </div>
                              <span className="font-600 text-sm text-foreground">{tenant.name}</span>
                            </div>
                          </td>
                          <td className="px-4 py-4">
                            <span className={`text-xs font-600 px-2 py-1 rounded-full border ${tenant.type === 'institution' ? 'bg-primary-soft text-primary-deep border-primary/25' : 'bg-primary-soft text-primary-deep border-primary/20'}`}>
                              {tenant.type === 'institution' ? 'Institution' : 'Organization'}
                            </span>
                          </td>
                          <td className="px-4 py-4 text-sm text-ink-2">{tenant.plan}</td>
                          <td className="px-4 py-4 text-sm text-ink-2 font-500">{tenant.users.toLocaleString()}</td>
                          <td className="px-4 py-4">
                            <div className="flex flex-wrap gap-1.5">
                              {tenant.assignedRoles.length === 0 ? (
                                <span className="text-xs text-muted-foreground">—</span>
                              ) : (
                                tenant.assignedRoles.map(roleId => (
                                  <span key={roleId} className="text-[10px] font-600 px-2 py-1 rounded-full border bg-primary/10 text-primary border-primary/30">
                                    {roleId}
                                  </span>
                                ))
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-4">
                            <span className={`text-xs font-600 px-2 py-1 rounded-full border ${tenant.status === 'active' ? 'bg-green-50 text-green-700 border-green-200' : 'bg-muted text-ink-2 border-border'}`}>
                              {tenant.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

