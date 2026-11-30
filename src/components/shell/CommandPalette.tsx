'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, CornerDownLeft, Mic, FileSearch, Moon, Sun, LogOut } from 'lucide-react';
import { paletteGroups, WorkspaceRole } from './workspaceNav';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';

interface Item {
  id: string;
  label: string;
  hint?: string;
  group: string;
  icon: React.ReactNode;
  keywords: string;
  run: () => void;
}

function score(item: Item, q: string) {
  if (!q) return 1;
  const hay = `${item.label} ${item.hint ?? ''} ${item.group} ${item.keywords}`.toLowerCase();
  const label = item.label.toLowerCase();
  if (label.startsWith(q)) return 4;
  if (label.includes(q)) return 3;
  if (q.split(/\s+/).every((w) => hay.includes(w))) return 2;
  // loose subsequence match on the label
  let i = 0;
  for (const ch of label) if (ch === q[i]) i++;
  return i === q.length ? 1 : 0;
}

export default function CommandPalette({ open, onClose, role = 'candidate' }: { open: boolean; onClose: () => void; role?: WorkspaceRole }) {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { signOut } = useAuth();
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const go = (href: string) => () => {
    onClose();
    router.push(href);
  };

  const items = useMemo<Item[]>(() => {
    const actions: Item[] = [
      ...(role === 'candidate'
        ? [
            { id: 'a-interview', label: 'Start a mock interview', hint: 'Choose a role and begin', group: 'Actions', icon: <Mic size={16} />, keywords: 'new practice voice', run: go('/interview-setup') },
            { id: 'a-ats', label: 'Check my resume against a job', hint: 'ATS score', group: 'Actions', icon: <FileSearch size={16} />, keywords: 'ats cv', run: go('/ats-scoring') },
          ]
        : []),
      {
        id: 'a-theme',
        label: theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
        group: 'Actions',
        icon: theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />,
        keywords: 'appearance mode dark light',
        run: () => { toggleTheme(); onClose(); },
      },
      {
        id: 'a-signout',
        label: 'Sign out',
        group: 'Actions',
        icon: <LogOut size={16} />,
        keywords: 'logout exit',
        run: async () => { onClose(); try { await signOut(); } catch { /* ignore */ } router.push('/login'); router.refresh(); },
      },
    ];
    const pages: Item[] = [];
    for (const g of paletteGroups(role)) {
      for (const l of g.items) {
        pages.push({ id: `${g.id}:${l.href}:${l.label}`, label: l.label, hint: l.hint, group: g.label, icon: l.icon, keywords: l.keywords ?? '', run: go(l.href) });
      }
    }
    return [...actions, ...pages];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, role]);

  const q = query.trim().toLowerCase();
  const results = useMemo(
    () =>
      items
        .map((it) => ({ it, s: score(it, q) }))
        .filter((r) => r.s > 0)
        .sort((a, b) => (q ? b.s - a.s : 0))
        .map((r) => r.it),
    [items, q],
  );

  // Group while keeping the ranked order inside each group
  const grouped = useMemo(() => {
    const order: string[] = [];
    const map: Record<string, Item[]> = {};
    for (const r of results) {
      if (!map[r.group]) { map[r.group] = []; order.push(r.group); }
      map[r.group].push(r);
    }
    return order.map((g) => ({ group: g, items: map[g] }));
  }, [results]);
  const flat = grouped.flatMap((g) => g.items);

  useEffect(() => {
    if (open) {
      setQuery('');
      setCursor(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => setCursor(0), [q]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${cursor}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);

  if (!open) return null;

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(flat.length - 1, c + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); flat[cursor]?.run(); }
    else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
  };

  let idx = -1;
  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Go to">
      <div className="absolute inset-0 bg-stage/40 backdrop-blur-[2px] fade-in" onClick={onClose} />
      <div className="relative w-full max-w-[620px] surface shadow-xl overflow-hidden palette-in" onKeyDown={onKey}>
        <div className="flex items-center gap-3 px-4 h-14 border-b border-border">
          <Search size={18} className="text-ink-3 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages and actions"
            className="flex-1 bg-transparent text-[15px] text-foreground placeholder:text-ink-3 outline-none"
            aria-label="Search pages and actions"
          />
          <span className="kbd">Esc</span>
        </div>
        <div ref={listRef} className="max-h-[min(60vh,440px)] overflow-y-auto p-2">
          {flat.length === 0 && (
            <p className="px-3 py-10 text-center text-sm text-muted-foreground">
              Nothing matches “{query}”. Try a page name like “results” or “resume”.
            </p>
          )}
          {grouped.map((g) => (
            <div key={g.group} className="mb-1">
              <p className="px-3 pt-2 pb-1 text-[11.5px] font-600 text-ink-3">{g.group}</p>
              {g.items.map((it) => {
                idx += 1;
                const i = idx;
                const active = i === cursor;
                return (
                  <button
                    key={it.id}
                    data-idx={i}
                    onMouseMove={() => setCursor(i)}
                    onClick={it.run}
                    className={`w-full flex items-center gap-3 px-3 h-11 rounded-lg text-left transition-colors ${
                      active ? 'bg-primary text-white' : 'text-foreground'
                    }`}
                  >
                    <span className={`shrink-0 ${active ? 'text-white' : 'text-ink-3'}`}>{it.icon}</span>
                    <span className="text-sm font-500">{it.label}</span>
                    {it.hint && (
                      <span className={`text-[13px] truncate ${active ? 'text-white/75' : 'text-muted-foreground'}`}>{it.hint}</span>
                    )}
                    {active && <CornerDownLeft size={14} className="ml-auto text-white/80 shrink-0" />}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="flex items-center gap-4 px-4 h-10 border-t border-border bg-muted/50 text-[12px] text-muted-foreground">
          <span className="flex items-center gap-1.5"><span className="kbd">↑</span><span className="kbd">↓</span> move</span>
          <span className="flex items-center gap-1.5"><span className="kbd">↵</span> open</span>
          <span className="ml-auto">Press <span className="kbd">Ctrl</span> <span className="kbd">K</span> from anywhere</span>
        </div>
      </div>
    </div>
  );
}
