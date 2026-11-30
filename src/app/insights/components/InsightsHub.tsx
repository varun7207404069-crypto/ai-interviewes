'use client';

import React, { useMemo, useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  LayoutDashboard,
  BarChart2,
  Trophy,
  Zap,
  Receipt,
  TrendingUp,
  Users,
  Star,
  ClipboardList,
  PieChart,
  Layers,
  FileBarChart,
  ShieldAlert,
  LineChart,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import DaylightLoader from '@/components/ui/DaylightLoader';
import PageMasthead from '@/components/ui/PageMasthead';
import { CandidateDataProvider } from './candidate/CandidateData';
import CandidateHome from './candidate/CandidateHome';

type Role = 'candidate' | 'recruiter' | 'admin';

interface TabDef {
  id: string;
  label: string;
  description: string;
  icon: React.ReactNode;
  Component: React.ComponentType;
}

/** Shared loading state used while a tab's content chunk is fetched/mounted. */
function TabLoader() {
  return <DaylightLoader label="Loading insights…" className="py-24" />;
}

/* ------------------------------------------------------------------ */
/* Candidate content                                                   */
/* ------------------------------------------------------------------ */
const CandidateOverview = dynamic(() => import('@/app/components/CandidateDashboardContent'), { loading: () => <TabLoader />, ssr: false });
const ProgressCenter = dynamic(() => import('@/app/progress-center/components/ProgressCenterContent'), { loading: () => <TabLoader />, ssr: false });
const Leaderboard = dynamic(() => import('@/app/leaderboard/components/LeaderboardContent').then((m) => ({ default: m.LeaderboardContent })), { loading: () => <TabLoader />, ssr: false });
const ActivityFeed = dynamic(() => import('@/app/activity-feed/components/ActivityFeedContent'), { loading: () => <TabLoader />, ssr: false });
const CreditReport = dynamic(() => import('@/app/credit-report/components/CreditReportContent'), { loading: () => <TabLoader />, ssr: false });
const CreditROI = dynamic(() => import('@/app/credit-roi/components/CreditROIContent'), { loading: () => <TabLoader />, ssr: false });

/* ------------------------------------------------------------------ */
/* Recruiter content                                                   */
/* ------------------------------------------------------------------ */
const RecruiterOverview = dynamic(() => import('@/app/recruiter-dashboard/components/RecruiterDashboardContent'), { loading: () => <TabLoader />, ssr: false });
const RecruiterAnalytics = dynamic(() => import('@/app/recruiter-analytics/components/RecruiterAnalyticsDashboard'), { loading: () => <TabLoader />, ssr: false });
const InterviewAnalytics = dynamic(() => import('@/app/analytics/components/AnalyticsDashboardContent'), { loading: () => <TabLoader />, ssr: false });
const InterviewerPerformance = dynamic(() => import('@/app/interviewer-performance/components/InterviewerPerformanceContent'), { loading: () => <TabLoader />, ssr: false });
const AssessmentResults = dynamic(() => import('@/app/assessment-results/components/AssessmentResultsContent'), { loading: () => <TabLoader />, ssr: false });

/* ------------------------------------------------------------------ */
/* Admin content                                                       */
/* ------------------------------------------------------------------ */
const AdminDashboard = dynamic(() => import('@/app/admin-dashboard/components/AdminDashboardContent'), { loading: () => <TabLoader />, ssr: false });
const PlatformAnalytics = dynamic(() => import('@/app/platform-analytics/components/PlatformAnalyticsContent'), { loading: () => <TabLoader />, ssr: false });
const CohortAnalytics = dynamic(() => import('@/app/admin/cohort-analytics/components/CohortAnalyticsContent'), { loading: () => <TabLoader />, ssr: false });
const ReportBuilder = dynamic(() => import('@/app/report-builder/components/ReportBuilderContent'), { loading: () => <TabLoader />, ssr: false });
const SecurityDashboard = dynamic(() => import('@/app/security-dashboard/components/SecurityDashboardContent'), { loading: () => <TabLoader />, ssr: false });

const TABS_BY_ROLE: Record<Role, TabDef[]> = {
  candidate: [
    { id: 'overview', label: 'Overview', description: 'Your readiness and what to do next', icon: <LayoutDashboard size={16} />, Component: CandidateOverview },
    { id: 'progress', label: 'Progress', description: 'How each skill has grown over time.', icon: <BarChart2 size={16} />, Component: ProgressCenter },
    { id: 'leaderboard', label: 'Leaderboard', description: 'Where you rank against other candidates this season.', icon: <Trophy size={16} />, Component: Leaderboard },
    { id: 'activity', label: 'Activity', description: 'Everything you have done recently, newest first.', icon: <Zap size={16} />, Component: ActivityFeed },
    { id: 'credit-report', label: 'Credit usage', description: 'Where your interview credits have gone.', icon: <Receipt size={16} />, Component: CreditReport },
    { id: 'credit-roi', label: 'Credit value', description: 'What each credit has bought you in practice and progress.', icon: <TrendingUp size={16} />, Component: CreditROI },
  ],
  recruiter: [
    { id: 'overview', label: 'Overview', description: 'Open roles, interviews and decisions waiting on you.', icon: <LayoutDashboard size={16} />, Component: RecruiterOverview },
    { id: 'recruiter-analytics', label: 'Pipeline', description: 'How candidates move through your pipeline, and where they end up.', icon: <BarChart2 size={16} />, Component: RecruiterAnalytics },
    { id: 'interview-analytics', label: 'Interview trends', description: 'Volume, completion and scores over time.', icon: <LineChart size={16} />, Component: InterviewAnalytics },
    { id: 'interviewer-performance', label: 'Interviewers', description: 'How each interviewer scores and how consistent they are.', icon: <Star size={16} />, Component: InterviewerPerformance },
    { id: 'assessment-results', label: 'Assessments', description: 'Results from written and coding assessments.', icon: <ClipboardList size={16} />, Component: AssessmentResults },
  ],
  admin: [
    { id: 'admin-dashboard', label: 'Overview', description: 'Users, interviews and system health today.', icon: <LayoutDashboard size={16} />, Component: AdminDashboard },
    { id: 'platform-analytics', label: 'Growth', description: 'Sign-ups, conversion and funnels.', icon: <PieChart size={16} />, Component: PlatformAnalytics },
    { id: 'cohort-analytics', label: 'Cohorts', description: 'Retention by sign-up month.', icon: <Layers size={16} />, Component: CohortAnalytics },
    { id: 'interview-analytics', label: 'Interview trends', description: 'Volume, completion and scores over time.', icon: <LineChart size={16} />, Component: InterviewAnalytics },
    { id: 'report-builder', label: 'Reports', description: 'Build and export your own reports.', icon: <FileBarChart size={16} />, Component: ReportBuilder },
    { id: 'assessment-results', label: 'Assessments', description: 'Results from written and coding assessments.', icon: <ClipboardList size={16} />, Component: AssessmentResults },
    { id: 'security', label: 'Security', description: 'Sign-in threats and access changes.', icon: <ShieldAlert size={16} />, Component: SecurityDashboard },
  ],
};

const ROLE_HEADING: Record<Role, string> = {
  candidate: 'Your insights',
  recruiter: 'Hiring at a glance.',
  admin: 'Platform at a glance.',
};

export default function InsightsHub() {
  const { getSidebarRole, loading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const role: Role = loading ? 'candidate' : getSidebarRole();
  const tabs = useMemo(() => TABS_BY_ROLE[role] ?? TABS_BY_ROLE.candidate, [role]);

  const initialTab = searchParams?.get('tab');
  const [activeId, setActiveId] = useState<string>(
    tabs.some((t) => t.id === initialTab) ? (initialTab as string) : (tabs[0]?.id || 'overview'),
  );

  // Follow ?tab= when it changes through a link (e.g. from the command palette).
  useEffect(() => {
    if (initialTab && tabs.some((t) => t.id === initialTab)) setActiveId(initialTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTab]);

  // Keep the active tab valid whenever the role (and therefore tab set) changes.
  useEffect(() => {
    if (!tabs.some((t) => t.id === activeId) && tabs[0]?.id) {
      setActiveId(tabs[0].id);
    }
  }, [tabs, activeId]);

  const active = tabs.find((t) => t.id === activeId) || tabs[0] || TABS_BY_ROLE.candidate[0];
  const ActiveComponent = active.Component || CandidateOverview;

  const selectTab = (id: string) => {
    setActiveId(id);
    try {
      const params = new URLSearchParams(Array.from(searchParams?.entries() || []));
      params.set('tab', id);
      router.replace(`/insights?${params.toString()}`, { scroll: false });
    } catch {}
  };

  if (role === 'candidate') {
    return (
      <CandidateDataProvider>
        <CandidateHome tabs={tabs} activeId={active.id} onSelect={selectTab}>
          <div key={active.id} className="hub-panel">
            <ActiveComponent />
          </div>
        </CandidateHome>
      </CandidateDataProvider>
    );
  }

  return (
    <div className="space-y-6">
      <PageMasthead plain title={ROLE_HEADING[role]} description={active.description} />
      <nav className="flex gap-2 overflow-x-auto no-scrollbar" aria-label="Insight views">
        {tabs.map((tab) => {
          const isActive = tab.id === activeId;
          return (
            <button
              key={tab.id}
              onClick={() => selectTab(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`inline-flex items-center gap-2 h-11 px-5 rounded-full text-[14px] font-700 whitespace-nowrap transition-colors ${
                isActive ? 'bg-foreground text-background' : 'bg-card text-ink-2 hover:text-foreground'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          );
        })}
      </nav>
      <div key={active.id} className="hub-panel">
        <ActiveComponent />
      </div>
    </div>
  );
}
