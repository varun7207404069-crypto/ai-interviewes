import {
  Home, BookOpen, Mic, Briefcase, CalendarCheck, Library, Building2, FlaskConical, Languages, Code2,
  Target, PenLine, Map, FileSearch, Mail, Gift, CalendarDays, FileCheck, BarChart2, Star, History,
  Award, Inbox, Bell, LifeBuoy, Share2, CreditCard, Receipt, Sparkles, PauseCircle, Settings, Trophy,
  Activity, TrendingUp, LucideIcon,
} from 'lucide-react';

export interface NavLink {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Short plain-language line shown in the command palette */
  hint?: string;
  /** Extra words the command palette should match */
  keywords?: string;
}

export interface Space {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Shown in the deck switcher; account lives in the avatar menu instead */
  inDeck: boolean;
  links: NavLink[];
}

export const CANDIDATE_SPACES: Space[] = [
  {
    id: 'home',
    label: 'Home',
    icon: Home,
    inDeck: true,
    links: [{ label: 'Home', href: '/insights', icon: Home, hint: 'Readiness, streak and what to do next', keywords: 'dashboard insights overview' }],
  },
  {
    id: 'learn',
    label: 'Learn',
    icon: BookOpen,
    inDeck: true,
    links: [
      { label: 'Course library', href: '/courses', icon: Library, hint: 'Guided courses with lessons', keywords: 'courses lessons' },
      { label: 'Company packs', href: '/company-packs', icon: Building2, hint: 'Prep kits for specific employers', keywords: 'tcs infosys google amazon' },
      { label: 'Practice hub', href: '/practice', icon: FlaskConical, hint: 'Subject-wise MCQ practice', keywords: 'mcq quiz test' },
      { label: 'LSRW skills', href: '/lsrw', icon: Languages, hint: 'Listening, speaking, reading, writing', keywords: 'english communication' },
      { label: 'Coding arena', href: '/coding-assessment', icon: Code2, hint: 'Solve problems in the browser', keywords: 'code dsa programming' },
    ],
  },
  {
    id: 'mock',
    label: 'Mock interviews',
    icon: Mic,
    inDeck: true,
    links: [
      { label: 'Start an interview', href: '/interview-setup', icon: Mic, hint: 'Set up and begin an AI interview', keywords: 'mock voice new' },
      { label: 'Company interviews', href: '/company-interviews', icon: Building2, hint: 'Rounds modelled on real employers' },
      { label: 'Subject interviews', href: '/subject-interviews', icon: Target, hint: 'Focus on one subject at a time' },
    ],
  },
  {
    id: 'career',
    label: 'Career',
    icon: Briefcase,
    inDeck: true,
    links: [
      { label: 'Resume builder', href: '/resume-builder', icon: PenLine, hint: 'Write a resume with AI help', keywords: 'cv' },
      { label: 'Resume roadmap', href: '/resume-roadmap', icon: Map, hint: 'Steps to a stronger profile' },
      { label: 'ATS check', href: '/ats-scoring', icon: FileSearch, hint: 'Score your resume against a job', keywords: 'ats score' },
      { label: 'Opportunities', href: '/jobs', icon: Briefcase, hint: 'Open roles you can apply to', keywords: 'jobs roles apply' },
    ],
  },
  {
    id: 'interviews',
    label: 'Interviews & offers',
    icon: CalendarCheck,
    inDeck: true,
    links: [
      { label: 'Invitations', href: '/invitations', icon: Mail, hint: 'Interviews employers invited you to' },
      { label: 'Book a slot', href: '/book-interview', icon: CalendarCheck, hint: 'Pick a time for an interview', keywords: 'schedule booking' },
      { label: 'Calendar', href: '/interview-calendar', icon: CalendarDays, hint: 'Everything you have scheduled' },
      { label: 'Offers', href: '/job-offers', icon: Gift, hint: 'Review and respond to offers' },
      { label: 'Results', href: '/interview-results', icon: FileCheck, hint: 'Scores and reports', keywords: 'score report' },
      { label: 'Performance', href: '/interview-performance', icon: BarChart2, hint: 'Trends across interviews' },
      { label: 'Feedback', href: '/interview-feedback', icon: Star, hint: 'What interviewers said' },
      { label: 'History', href: '/interview-history', icon: History, hint: 'Every interview you have taken' },
      { label: 'Certificates', href: '/certificates', icon: Award, hint: 'Credentials you have earned' },
    ],
  },
  {
    id: 'account',
    label: 'Account',
    icon: Settings,
    inDeck: false,
    links: [
      { label: 'Inbox', href: '/inbox', icon: Inbox, hint: 'Messages from recruiters and the platform' },
      { label: 'Notifications', href: '/notifications', icon: Bell },
      { label: 'Subscription', href: '/subscription', icon: CreditCard, hint: 'Your plan and credits', keywords: 'credits plan' },
      { label: 'Billing', href: '/billing', icon: Receipt, hint: 'Invoices and payments', keywords: 'invoice payment' },
      { label: 'Plans', href: '/pricing', icon: Sparkles, hint: 'Compare plans', keywords: 'pricing upgrade' },
      { label: 'Pause plan', href: '/subscription-pause', icon: PauseCircle },
      { label: 'Refer a friend', href: '/referral', icon: Share2, hint: 'Earn credits for referrals', keywords: 'referral' },
      { label: 'Support', href: '/support', icon: LifeBuoy, hint: 'Get help from the team', keywords: 'help ticket' },
      { label: 'Settings', href: '/settings', icon: Settings, keywords: 'profile password preferences' },
    ],
  },
];

/** Extra destinations reachable from the palette but not listed in the deck */
export const HIDDEN_LINKS: NavLink[] = [
  { label: 'Progress', href: '/insights?tab=progress', icon: TrendingUp, hint: 'Skill growth over time' },
  { label: 'Leaderboard', href: '/insights?tab=leaderboard', icon: Trophy, hint: 'See where you rank' },
  { label: 'Activity', href: '/insights?tab=activity', icon: Activity, hint: 'Your recent activity' },
];

export function isLinkActive(pathname: string, href: string) {
  const path = href.split('?')[0];
  if (path === '/insights') return pathname === '/insights' || pathname === '/';
  return pathname === path || pathname.startsWith(`${path}/`);
}

export function spaceForPath(pathname: string): Space | undefined {
  return CANDIDATE_SPACES.find((s) => s.links.some((l) => isLinkActive(pathname, l.href)));
}

export function linkForPath(pathname: string): NavLink | undefined {
  for (const s of CANDIDATE_SPACES) {
    const l = s.links.find((x) => isLinkActive(pathname, x.href));
    if (l) return l;
  }
  return undefined;
}
