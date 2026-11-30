import React from 'react';
import Link from 'next/link';
import { Check, Mic } from 'lucide-react';

/** Right-hand companion column used on list pages: one rehearsal prompt and one checklist. */
export function RehearseCard({ title, body }: { title: string; body: string }) {
  return (
    <section className="surface p-5 border-l-[3px] border-l-primary">
      <div className="flex items-center gap-2 text-primary">
        <Mic size={16} />
        <p className="text-[12.5px] font-500">Practice</p>
      </div>
      <h2 className="mt-2 text-[15px] font-600 text-foreground">{title}</h2>
      <p className="mt-1.5 text-[14px] leading-relaxed text-ink-2">{body}</p>
      <Link href="/interview-setup" className="btn btn-sm btn-primary mt-4">
        Start a mock interview
      </Link>
    </section>
  );
}

export function Checklist({ title, items }: { title: string; items: string[] }) {
  return (
    <section className="surface p-5">
      <h2 className="text-[15px] font-600 text-foreground">{title}</h2>
      <ul className="mt-4 space-y-3">
        {items.map((it) => (
          <li key={it} className="flex gap-3 text-[14px] leading-snug text-ink-2">
            <span className="mt-0.5 w-5 h-5 rounded-full bg-primary-soft text-primary grid place-items-center shrink-0">
              <Check size={12} strokeWidth={3} />
            </span>
            {it}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function SideNote({ children }: { children: React.ReactNode }) {
  return <aside className="space-y-4 xl:sticky xl:top-24">{children}</aside>;
}
