import React from 'react';
import { CANDIDATE_SPACES, HIDDEN_LINKS } from './candidateNav';
import { navByRole } from '../Sidebar';

export type WorkspaceRole = 'candidate' | 'recruiter' | 'admin';

export interface SideItem {
  label: string;
  href: string;
  icon: React.ReactNode;
  hint?: string;
  keywords?: string;
}

export interface SideGroup {
  id: string;
  label: string;
  items: SideItem[];
}

const sentence = (s: string) => {
  const t = s.toLowerCase().replace(/\b(ai|ats|lsrw|crm|rbac|rls|ip|api|qb|roi|sso|mfa|csv|b2b)\b/g, (m) => m.toUpperCase());
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** Navigation groups shown in the side menu for each role. */
export function navForRole(role: WorkspaceRole): SideGroup[] {
  if (role === 'candidate') {
    return CANDIDATE_SPACES.filter((s) => s.id !== 'account').map((s) => ({
      id: s.id,
      label: s.label,
      items: s.links.map((l) => ({
        label: l.label,
        href: l.href,
        icon: React.createElement(l.icon, { size: 17, strokeWidth: 1.8 }),
        hint: l.hint,
        keywords: l.keywords,
      })),
    }));
  }
  const seen = new Set<string>();
  return navByRole[role].map((g, i) => ({
    id: `${role}-${i}`,
    label: g.group,
    items: g.items
      .filter((it) => {
        const key = `${it.href}|${it.label}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((it) => ({
        label: sentence(it.label),
        href: it.href,
        icon: React.isValidElement(it.icon)
          ? React.cloneElement(it.icon as React.ReactElement<{ size?: number; strokeWidth?: number }>, { size: 17, strokeWidth: 1.8 })
          : it.icon,
      })),
  }));
}

/** Account destinations shown in the avatar menu. */
export function accountLinksForRole(role: WorkspaceRole): SideItem[] {
  if (role === 'candidate') {
    const acc = CANDIDATE_SPACES.find((s) => s.id === 'account');
    return acc?.links?.map((l) => ({ label: l.label, href: l.href, icon: React.createElement(l.icon, { size: 15 }) })) || [];
  }
  return [];
}

/** Everything the command palette can jump to. */
export function paletteGroups(role: WorkspaceRole): SideGroup[] {
  const groups = navForRole(role).map((g) => ({ ...g, items: [...g.items] }));
  if (role === 'candidate') {
    const acc = CANDIDATE_SPACES.find((s) => s.id === 'account');
    if (acc) {
      groups.push({
        id: 'account',
        label: 'Account',
        items: acc.links.map((l) => ({ label: l.label, href: l.href, icon: React.createElement(l.icon, { size: 16 }), hint: l.hint, keywords: l.keywords })),
      });
    }
    if (groups[0]?.items) {
      groups[0].items.push(
        ...HIDDEN_LINKS.map((l) => ({ label: l.label, href: l.href, icon: React.createElement(l.icon, { size: 16 }), hint: l.hint })),
      );
    }
  }
  return groups;
}

export function isActiveHref(pathname: string, href: string) {
  const path = href.split('?')[0];
  if (path === '/insights') return pathname === '/insights' || pathname === '/';
  return pathname === path || pathname.startsWith(`${path}/`);
}

export function locate(groups: SideGroup[], pathname: string) {
  let best: { group: SideGroup; item: SideItem } | null = null;
  for (const g of groups) {
    for (const it of g.items) {
      if (isActiveHref(pathname, it.href)) {
        const len = it.href.split('?')[0].length;
        if (!best || len > best.item.href.split('?')[0].length) best = { group: g, item: it };
      }
    }
  }
  return best;
}
