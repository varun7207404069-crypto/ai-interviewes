'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ChevronDown, ChevronsLeft, ChevronsRight, Mic, LifeBuoy, Settings, X } from 'lucide-react';
import NavigationLink from '@/components/ui/NavigationLink';
import { useCreditBalance } from '@/lib/hooks/useCreditBalance';
import BrandMark from './BrandMark';
import { SideGroup, WorkspaceRole, isActiveHref, locate } from './workspaceNav';

const CLOSED_KEY = 'sidebar:closed-groups';

function readClosed(): string[] {
  try { const v = localStorage.getItem(CLOSED_KEY); return v ? JSON.parse(v) : []; } catch { return []; }
}

function Item({
  href, icon, label, active, collapsed, onNavigate,
}: { href: string; icon: React.ReactNode; label: string; active: boolean; collapsed: boolean; onNavigate?: () => void }) {
  return (
    <NavigationLink
      href={href}
      onClick={onNavigate}
      title={collapsed ? label : undefined}
      data-active={active ? 'true' : undefined}
      className={[
        'relative flex items-center gap-3 h-11 rounded-full text-[14px] transition-colors',
        collapsed ? 'justify-center px-0 w-11 mx-auto' : 'px-4',
        active ? 'sb-active text-sb-active-fg font-700' : 'sb-hover text-sb-fg/80 hover:text-sb-fg font-500',
      ].join(' ')}
    >
      <span className={`shrink-0 ${active ? 'text-sb-accent' : 'text-sb-muted'}`}>{icon}</span>
      {!collapsed && <span className="truncate">{label}</span>}
    </NavigationLink>
  );
}

export default function AppSidebar({
  role,
  groups,
  collapsed,
  onToggleCollapsed,
  mobileOpen,
  onCloseMobile,
}: {
  role: WorkspaceRole;
  groups: SideGroup[];
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const pathname = usePathname() || '/';
  const { balance } = useCreditBalance();
  const here = useMemo(() => locate(groups, pathname), [groups, pathname]);

  // Single-item groups (Home / Insights) render as top-level links
  const topLevel = groups.filter((g) => g.items.length === 1);
  const sections = groups.filter((g) => g.items.length > 1);

  // Groups are open unless the person closed them; the current page's group always shows
  const [closed, setClosed] = useState<string[]>([]);
  useEffect(() => { setClosed(readClosed()); }, []);
  useEffect(() => {
    if (here && closed.includes(here.group.id)) setClosed((c) => c.filter((x) => x !== here.group.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [here?.group.id]);

  const toggle = (id: string) => {
    setClosed((c) => {
      const next = c.includes(id) ? c.filter((x) => x !== id) : [...c, id];
      try { localStorage.setItem(CLOSED_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  const isActive = (href: string) => here?.item.href === href;

  // Keep the current page visible in a long menu
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      const el = navRef.current?.querySelector<HTMLElement>('[data-active="true"]');
      el?.scrollIntoView({ block: 'nearest' });
    }, 50);
    return () => clearTimeout(t);
  }, [pathname]);
  const total = balance.total || 0;
  const remaining = balance.remaining ?? 0;
  const pct = total ? Math.max(0, Math.min(100, Math.round((remaining / total) * 100))) : 0;

  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={onCloseMobile} aria-hidden />}
      <aside
        aria-label="Main menu"
        className={[
          'bg-sb text-sb-fg flex flex-col z-50 h-screen lg:h-[calc(100vh-2.5rem)] lg:m-5 lg:rounded-[32px] shrink-0',
          'fixed inset-y-0 left-0 lg:sticky lg:top-5 transition-[width,transform] duration-200 ease-out',
          collapsed ? 'lg:w-[84px]' : 'lg:w-[268px]',
          'w-[280px]',
          mobileOpen ? 'translate-x-0 shadow-xl' : '-translate-x-full lg:translate-x-0',
        ].join(' ')}
      >
        {/* Brand */}
        <div className={`h-[84px] shrink-0 flex items-center ${collapsed ? 'lg:justify-center lg:px-0 px-6' : 'px-6'}`}>
          <NavigationLink href="/insights" className="flex items-center gap-2.5 min-w-0" title="Home">
            <span className="wiggle inline-flex"><BrandMark size={38} /></span>
            <span className={`min-w-0 ${collapsed ? 'lg:hidden' : ''}`}>
              <span className="block font-display text-[19px] font-800 leading-none tracking-[-0.02em] text-sb-fg truncate">Smart Interviewer</span>
              <span className="block mt-1 text-[12px] text-sb-muted leading-tight">{role === 'admin' ? 'Administration' : role === 'recruiter' ? 'Recruiter workspace' : 'Candidate workspace'}</span>
            </span>
          </NavigationLink>
          <button onClick={onCloseMobile} className="lg:hidden ml-auto p-1.5 rounded-md text-sb-muted sb-hover" aria-label="Close menu">
            <X size={18} />
          </button>
        </div>

        {role === 'candidate' && (
          <div className={`px-4 ${collapsed ? 'lg:px-0 lg:flex lg:justify-center' : ''}`}>
            <NavigationLink
              href="/interview-setup"
              onClick={onCloseMobile}
              title="Start a mock interview"
              className={`btn btn-primary w-full ${collapsed ? 'lg:w-11 lg:px-0' : ''}`}
            >
              <Mic size={16} />
              <span className={collapsed ? 'lg:hidden' : ''}>Start mock interview</span>
            </NavigationLink>
          </div>
        )}

        <nav ref={navRef} className="flex-1 overflow-y-auto px-3 py-4 space-y-5" data-tour="deck-sections">
          <div className="space-y-0.5 px-0">
            {topLevel.map((g) => (
              <Item
                key={g.id}
                href={g.items[0].href}
                icon={g.items[0].icon}
                label={g.items[0].label}
                active={isActive(g.items[0].href)}
                collapsed={collapsed}
                onNavigate={onCloseMobile}
              />
            ))}
          </div>

          {sections.map((g) => {
            const isOpen = !closed.includes(g.id) || collapsed;
            return (
              <div key={g.id} data-tour={`sidebar-${g.label.split(' ')[0].toLowerCase()}`}>
                {!collapsed ? (
                  <button
                    onClick={() => toggle(g.id)}
                    className="w-full flex items-center justify-between px-4 h-7 text-[12.5px] font-700 text-sb-muted hover:text-sb-fg transition-colors"
                    aria-expanded={isOpen}
                  >
                    {g.label}
                    <ChevronDown size={14} className={`transition-transform ${isOpen ? '' : '-rotate-90'}`} />
                  </button>
                ) : (
                  <div className="mx-auto w-6 h-px bg-sb-line my-2" />
                )}
                {isOpen && (
                  <div className="mt-1 space-y-0.5">
                    {g.items.map((it) => (
                      <Item
                        key={`${it.href}|${it.label}`}
                        href={it.href}
                        icon={it.icon}
                        label={it.label}
                        active={isActive(it.href)}
                        collapsed={collapsed}
                        onNavigate={onCloseMobile}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="shrink-0 p-3 space-y-1">
          {role === 'candidate' && !collapsed && (
            <NavigationLink href="/subscription" onClick={onCloseMobile} className="block rounded-3xl px-5 py-4 mb-2 bg-[#E0F2FE] border border-[#BAE6FD] text-[#034870] hover:scale-[1.02] transition-transform shadow-sm">
              <span className="block font-display text-[32px] font-800 leading-none tabular-nums text-[#0284C7]">{remaining.toLocaleString('en-IN')}</span>
              <span className="block mt-1 text-[13px] text-[#0369A1] font-medium">credits left{total ? ` of ${total.toLocaleString('en-IN')}` : ''}</span>
              <span className="mt-2.5 block h-1.5 rounded-full bg-white/90 overflow-hidden">
                <span className="block h-full rounded-full bg-[#0284C7]" style={{ width: `${pct}%` }} />
              </span>
            </NavigationLink>
          )}
          {!groups.some((g) => g.items.some((it) => it.href.split('?')[0] === '/support')) && (
            <Item href="/support" icon={<LifeBuoy size={17} strokeWidth={1.8} />} label="Help and support" active={isActiveHref(pathname, '/support')} collapsed={collapsed} onNavigate={onCloseMobile} />
          )}
          {!groups.some((g) => g.items.some((it) => it.href.split('?')[0] === '/settings')) && (
            <Item href="/settings" icon={<Settings size={17} strokeWidth={1.8} />} label="Settings" active={isActiveHref(pathname, '/settings')} collapsed={collapsed} onNavigate={onCloseMobile} />
          )}
          <button
            onClick={onToggleCollapsed}
            className={`hidden lg:flex items-center gap-3 h-11 rounded-full text-[13.5px] text-sb-muted hover:text-sb-fg sb-hover w-full ${collapsed ? 'justify-center' : 'px-4'}`}
            aria-label={collapsed ? 'Expand menu' : 'Collapse menu'}
            title={collapsed ? 'Expand menu' : 'Collapse menu'}
          >
            {collapsed ? <ChevronsRight size={17} /> : <><ChevronsLeft size={17} /> Collapse menu</>}
          </button>
        </div>
      </aside>
    </>
  );
}
