'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Search, ChevronDown, ChevronRight, LogOut, Sun, Moon, Menu, Zap, Inbox, Bell, LifeBuoy, Settings } from 'lucide-react';
import NavigationLink from '@/components/ui/NavigationLink';
import NotificationBell from '@/components/NotificationBell';
import DemoGate from '@/components/DemoGate';
import PageLoadingOverlay from '@/components/ui/PageLoadingOverlay';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useCreditBalance } from '@/lib/hooks/useCreditBalance';
import AppSidebar from './AppSidebar';
import CommandPalette from './CommandPalette';
import { WorkspaceRole, navForRole, accountLinksForRole, paletteGroups, locate } from './workspaceNav';

const COLLAPSE_KEY = 'sidebar:collapsed';
const ROLE_LABEL: Record<WorkspaceRole, string> = { candidate: 'Candidate', recruiter: 'Recruiter', admin: 'Administrator' };

function AccountMenu({ role }: { role: WorkspaceRole }) {
  const [open, setOpen] = useState(false);
  const { user, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { balance } = useCreditBalance();
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  const name: string = user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Your account';
  const initials = name.split(/[\s._-]+/).filter(Boolean).map((n) => n[0]).join('').toUpperCase().slice(0, 2) || 'ME';
  const links = role === 'candidate'
    ? accountLinksForRole(role)
    : [
        { label: 'Inbox', href: '/inbox', icon: <Inbox size={15} /> },
        { label: 'Notifications', href: '/notifications', icon: <Bell size={15} /> },
        { label: 'Support', href: '/support', icon: <LifeBuoy size={15} /> },
        { label: 'Settings', href: '/settings', icon: <Settings size={15} /> },
      ];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const handleSignOut = async () => {
    setOpen(false);
    try { await signOut(); } catch { /* ignore */ }
    router.push('/login');
    router.refresh();
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2.5 h-12 pl-1.5 pr-3 rounded-full bg-card hover:shadow-md transition-shadow"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
      >
        <span className="w-9 h-9 rounded-full bg-[#FF7A59] grid place-items-center text-[12px] font-700 text-white">{initials}</span>
        <span className="hidden md:block text-left leading-tight">
          <span className="block text-[13px] font-600 text-foreground max-w-[140px] truncate">{name}</span>
          <span className="block text-[11.5px] text-muted-foreground">{ROLE_LABEL[role]}</span>
        </span>
        <ChevronDown size={14} className={`text-ink-3 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div role="menu" className="absolute right-0 top-full mt-2 w-[290px] surface shadow-xl overflow-hidden palette-in z-50">
          <div className="px-4 py-3.5 border-b border-border">
            <p className="text-sm font-600 text-foreground truncate">{name}</p>
            {user?.email && <p className="text-[12.5px] text-muted-foreground truncate">{user.email}</p>}
          </div>
          {role === 'candidate' && (
            <NavigationLink
              href="/subscription"
              onClick={() => setOpen(false)}
              className="mx-3 mt-3 flex items-center justify-between rounded-lg bg-muted px-3 py-2 hover:bg-border/60 transition-colors"
            >
              <span className="flex items-center gap-2 text-[13px] font-600 text-foreground">
                <Zap size={14} className="text-gold" /> {(balance.remaining ?? 0).toLocaleString('en-IN')} credits
              </span>
              <span className="text-[12px] font-500 text-primary">Top up</span>
            </NavigationLink>
          )}
          <div className="p-2">
            {links.map((l) => (
              <NavigationLink
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 h-9 px-2.5 rounded-md text-[13.5px] text-ink-2 hover:bg-muted hover:text-foreground transition-colors"
              >
                <span className="text-ink-3">{l.icon}</span>
                {l.label}
              </NavigationLink>
            ))}
          </div>
          <div className="border-t border-border p-2 grid grid-cols-2 gap-1">
            <button onClick={toggleTheme} className="flex items-center gap-2 h-9 px-2.5 rounded-md text-[13.5px] text-ink-2 hover:bg-muted hover:text-foreground">
              {theme === 'dark' ? <Sun size={15} className="text-ink-3" /> : <Moon size={15} className="text-ink-3" />}
              {theme === 'dark' ? 'Light theme' : 'Dark theme'}
            </button>
            <button onClick={handleSignOut} className="flex items-center gap-2 h-9 px-2.5 rounded-md text-[13.5px] text-danger hover:bg-danger-bg">
              <LogOut size={15} /> Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const TONES = ['cobalt', 'ink', 'sun', 'mint'] as const;
/** Each section of the app gets one of the four Daylight tile colours for its page header. */
function toneFor(pathname: string) {
  const seg = pathname.split('/')[1] || '';
  if (!seg || seg === 'insights') return 'cobalt';
  let h = 0;
  for (let i = 0; i < seg.length; i++) h = (h * 31 + seg.charCodeAt(i)) >>> 0;
  return TONES[h % TONES.length];
}

export default function WorkspaceShell({ role, children }: { role: WorkspaceRole; children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const groups = useMemo(() => navForRole(role), [role]);
  const allGroups = useMemo(() => paletteGroups(role), [role]);
  const here = useMemo(() => locate(allGroups, pathname), [allGroups, pathname]);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    try { setCollapsed(localStorage.getItem(COLLAPSE_KEY) === '1'); } catch { /* ignore */ }
  }, []);
  useEffect(() => { setMobileOpen(false); }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      } else if (e.key === '/' && !(e.target as HTMLElement)?.closest('input, textarea, select, [contenteditable="true"]')) {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      try { localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1'); } catch { /* ignore */ }
      return !c;
    });
  };

  const showGroupCrumb = !!here && here.group.items.length > 1 && here.group.label !== here.item.label;

  return (
    <div className="min-h-[100vh] flex bg-background">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[90] btn btn-primary">
        Skip to content
      </a>

      <AppSidebar
        role={role}
        groups={groups}
        collapsed={collapsed}
        onToggleCollapsed={toggleCollapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-[76px] bg-background/85 backdrop-blur">
          <div className="h-full px-4 sm:px-6 lg:pl-2 lg:pr-6 flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden h-9 w-9 grid place-items-center rounded-lg text-ink-2 hover:bg-muted"
              aria-label="Open menu"
            >
              <Menu size={19} />
            </button>

            <nav aria-label="Breadcrumb" className="min-w-0 flex items-center gap-1.5 text-[13.5px]">
              {showGroupCrumb && (
                <>
                  <span className="hidden sm:inline text-muted-foreground truncate">{here!.group.label}</span>
                  <ChevronRight size={14} className="hidden sm:inline text-ink-3 shrink-0" />
                </>
              )}
              <span className="font-600 text-foreground truncate">{here?.item.label ?? ''}</span>
            </nav>

            <div className="flex-1" />

            <button
              onClick={() => setPaletteOpen(true)}
              data-tour="deck-search"
              className="hidden md:flex items-center gap-2.5 h-12 w-[300px] pl-5 pr-3 rounded-full bg-card text-muted-foreground hover:shadow-md transition-shadow"
              aria-label="Search pages and actions"
            >
              <Search size={15} />
              <span className="text-[14px]">Search anything</span>
              <span className="ml-auto kbd">Ctrl K</span>
            </button>
            <button
              onClick={() => setPaletteOpen(true)}
              className="md:hidden h-9 w-9 grid place-items-center rounded-lg text-ink-2 hover:bg-muted"
              aria-label="Search"
            >
              <Search size={18} />
            </button>

            <NotificationBell />
            
            <AccountMenu role={role} />
          </div>
        </header>

        <main id="main" data-tone={toneFor(pathname)} className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:pl-2 lg:pr-6 pt-3 pb-16">
          <DemoGate>{children}</DemoGate>
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} role={role} />
      <PageLoadingOverlay />
    </div>
  );
}
