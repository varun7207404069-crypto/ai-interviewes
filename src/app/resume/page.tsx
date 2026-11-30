import Link from 'next/link';
import { PenLine, FileSearch, ArrowUpRight } from 'lucide-react';
import AppLayout from '@/components/AppLayout';
import PageMasthead from '@/components/ui/PageMasthead';

const LINKS = [
  { href: '/resume-builder', icon: PenLine, title: 'Resume builder', body: 'Write and format your resume section by section, with an AI-drafted summary.' },
  { href: '/ats-scoring', icon: FileSearch, title: 'ATS check', body: 'Score your resume against a job description and see what to change.' },
];

export default function ResumePage() {
  return (
    <AppLayout>
      <div className="space-y-6">
        <PageMasthead title="Resume" description="Build your resume and check it against the roles you want." />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-4xl">
          {LINKS.map(({ href, icon: Icon, title, body }) => (
            <Link key={href} href={href} className="surface p-5 flex gap-4 hover:border-border-strong transition-colors group">
              <span className="w-10 h-10 rounded-lg bg-muted text-ink-2 grid place-items-center shrink-0">
                <Icon size={18} />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-[15px] font-600 text-foreground group-hover:text-primary">
                  {title} <ArrowUpRight size={14} className="text-ink-3" />
                </span>
                <span className="mt-1 block text-[14px] text-muted-foreground">{body}</span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </AppLayout>
  );
}
