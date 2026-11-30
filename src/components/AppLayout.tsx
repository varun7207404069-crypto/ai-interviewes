'use client';
import React from 'react';
import WorkspaceShell from './shell/WorkspaceShell';
import { useAuth } from '@/contexts/AuthContext';

interface AppLayoutProps {
  children: React.ReactNode;
  role?: 'candidate' | 'recruiter' | 'admin';
}

/** Every signed-in screen uses the same shell: side menu, header, and content area. */
export default function AppLayout({ children, role }: AppLayoutProps) {
  const { getSidebarRole, loading } = useAuth();
  const effectiveRole: 'candidate' | 'recruiter' | 'admin' = role ?? (loading ? 'candidate' : getSidebarRole());
  return <WorkspaceShell role={effectiveRole}>{children}</WorkspaceShell>;
}
