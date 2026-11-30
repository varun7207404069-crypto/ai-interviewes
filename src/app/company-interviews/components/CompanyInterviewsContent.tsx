'use client';
import React, { useState } from 'react';
import { Building2, Clock, Briefcase, Search, Filter, Zap, ArrowRight } from 'lucide-react';
import { ComingSoon } from '@/components/ui/ComingSoon';
import CompanyLogo from '@/components/ui/CompanyLogo';
import { useCreditBalance, INTERVIEW_DURATION_OPERATIONS } from '@/lib/hooks/useCreditBalance';
import CreditCheckModal from '@/components/CreditCheckModal';
import { useRouter } from 'next/navigation';
import {
  saveInterviewSessionConfig,
  questionTargetForDuration,
} from '@/lib/interview/sessionConfig';
import PageMasthead from '@/components/ui/PageMasthead';

interface CompanyPreset {
  id: string;
  name: string;
  initials: string;
  color: string;
  industry: string;
  roles: string[];
  difficulty: 'Easy' | 'Medium' | 'Hard';
  available: boolean;
  popular?: boolean;
  phases: string[];
}

/** Style presets — not a live question inventory. Available = can start a real interview session. */
const COMPANY_PRESETS: CompanyPreset[] = [
  {
    id: 'google',
    name: 'Google',
    initials: 'G',
    color: 'from-primary to-primary',
    industry: 'Technology',
    roles: ['Software Engineer', 'Product Manager', 'Data Scientist'],
    difficulty: 'Hard',
    available: true,
    popular: true,
    phases: ['Technical Screen', 'System Design', 'Behavioral', 'Coding'],
  },
  {
    id: 'amazon',
    name: 'Amazon',
    initials: 'A',
    color: 'from-orange-500 to-amber-600',
    industry: 'E-commerce / Cloud',
    roles: ['SDE', 'TPM', 'Solutions Architect'],
    difficulty: 'Hard',
    available: true,
    popular: true,
    phases: ['Leadership Principles', 'Technical', 'System Design', 'Behavioral'],
  },
  {
    id: 'microsoft',
    name: 'Microsoft',
    initials: 'M',
    color: 'from-primary to-cyan-600',
    industry: 'Technology',
    roles: ['Software Engineer', 'PM', 'Cloud Architect'],
    difficulty: 'Medium',
    available: true,
    phases: ['Coding', 'System Design', 'Behavioral'],
  },
  {
    id: 'meta',
    name: 'Meta',
    initials: 'M',
    color: 'from-primary to-primary',
    industry: 'Social Media / AI',
    roles: ['Software Engineer', 'ML Engineer', 'Product Manager'],
    difficulty: 'Hard',
    available: false,
    phases: [],
  },
  {
    id: 'apple',
    name: 'Apple',
    initials: 'A',
    color: 'from-slate-600 to-slate-800',
    industry: 'Consumer Technology',
    roles: ['iOS Engineer', 'Software Engineer', 'Hardware Engineer'],
    difficulty: 'Hard',
    available: false,
    phases: [],
  },
  {
    id: 'netflix',
    name: 'Netflix',
    initials: 'N',
    color: 'from-red-600 to-rose-700',
    industry: 'Streaming / Entertainment',
    roles: ['Software Engineer', 'Data Engineer', 'ML Engineer'],
    difficulty: 'Hard',
    available: false,
    phases: [],
  },
  {
    id: 'infosys',
    name: 'Infosys',
    initials: 'I',
    color: 'from-primary to-primary',
    industry: 'IT Services',
    roles: ['Software Engineer', 'Systems Engineer', 'Analyst'],
    difficulty: 'Easy',
    available: true,
    phases: ['Aptitude', 'Technical', 'HR'],
  },
  {
    id: 'tcs',
    name: 'TCS',
    initials: 'T',
    color: 'from-primary to-primary',
    industry: 'IT Services',
    roles: ['Software Engineer', 'Business Analyst', 'QA Engineer'],
    difficulty: 'Easy',
    available: true,
    phases: ['Aptitude', 'Technical', 'Managerial', 'HR'],
  },
];

const DIFFICULTY_COLORS = {
  Easy: 'bg-green-100 text-green-700 border-green-200',
  Medium: 'bg-amber-100 text-amber-700 border-amber-200',
  Hard: 'bg-red-100 text-red-700 border-red-200',
};

export default function CompanyInterviewsContent() {
  const [search, setSearch] = useState('');
  const [diffFilter, setDiffFilter] = useState<'All' | 'Easy' | 'Medium' | 'Hard'>('All');
  const [selectedCompany, setSelectedCompany] = useState<CompanyPreset | null>(null);
  const [selectedDuration, setSelectedDuration] = useState<20 | 30 | 45 | 60>(20);
  const [showCreditModal, setShowCreditModal] = useState(false);
  const { balance, getCost } = useCreditBalance();
  const router = useRouter();

  const availableCount = COMPANY_PRESETS.filter((c) => c.available).length;
  const comingSoonCount = COMPANY_PRESETS.filter((c) => !c.available).length;
  const questionTarget = questionTargetForDuration(selectedDuration);

  const filtered = COMPANY_PRESETS.filter((c) => {
    const matchSearch =
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.industry.toLowerCase().includes(search.toLowerCase());
    const matchDiff = diffFilter === 'All' || c.difficulty === diffFilter;
    return matchSearch && matchDiff;
  });

  const handleStartInterview = (company: CompanyPreset) => {
    if (!company.available) return;
    setSelectedCompany(company);
    setShowCreditModal(true);
  };

  const handleCreditConfirm = () => {
    if (!selectedCompany) return;
    saveInterviewSessionConfig({
      durationMinutes: selectedDuration,
      company: selectedCompany.name,
      role: selectedCompany.roles[0] || 'Software Engineer',
      subjectName: `${selectedCompany.name} style interview`,
      questionTarget,
    });
    setShowCreditModal(false);
    router.push('/interview-setup');
  };

  return (
    <div className="fade-in">
      {showCreditModal && selectedCompany && (
        <CreditCheckModal
          operation={INTERVIEW_DURATION_OPERATIONS[selectedDuration]}
          balance={balance}
          onConfirm={handleCreditConfirm}
          onCancel={() => setShowCreditModal(false)}
        />
      )}

      <PageMasthead
        className="mb-8"
        title="Company interviews"
        description="AI interviews modelled on the rounds well-known employers run. Pick a company, choose a length, and begin."
        stats={[
          { label: 'Companies ready', value: availableCount },
          { label: 'Session length', value: `${selectedDuration} min` },
          { label: 'Questions, roughly', value: questionTarget },
        ]}
      />

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search companies or industries..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-card border border-border rounded-xl text-sm text-foreground placeholder-muted-foreground focus:outline-none focus:border-primary transition-colors"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter size={14} className="text-muted-foreground" />
          {(['All', 'Easy', 'Medium', 'Hard'] as const).map((d) => (
            <button
              key={d}
              onClick={() => setDiffFilter(d)}
              className={[
                'px-3 py-2 rounded-xl text-xs font-600 border transition-all',
                diffFilter === d ? 'bg-ink text-white border-foreground' : 'bg-card text-muted-foreground border-border hover:border-primary',
              ].join(' ')}
            >
              {d}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-card rounded-2xl border border-border shadow-sm p-4 mb-6">
        <p className="text-xs font-700 text-muted-foreground uppercase tracking-wide mb-3">Session Duration</p>
        <div className="grid grid-cols-4 gap-2">
          {([20, 30, 45, 60] as const).map((d) => {
            const op = INTERVIEW_DURATION_OPERATIONS[d];
            const cost = getCost(op);
            return (
              <button
                key={d}
                onClick={() => setSelectedDuration(d)}
                className={[
                  'flex flex-col items-center gap-1 p-3 rounded-xl border-2 transition-all',
                  selectedDuration === d ? 'border-primary bg-primary-soft' : 'border-border hover:border-primary/40',
                ].join(' ')}
              >
                <span className={`text-sm font-800 ${selectedDuration === d ? 'text-primary' : 'text-foreground'}`}>{d} min</span>
                <div className="flex items-center gap-0.5">
                  <Zap size={10} className="text-amber-500" />
                  <span className="text-[10px] font-600 text-muted-foreground">{cost} cr</span>
                </div>
                {d === 20 && <span className="text-[9px] font-700 text-primary bg-primary-soft px-1.5 rounded-full">DEFAULT</span>}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {filtered.map((company) => (
          <div key={company.id}>
            {company.available ? (
              <div className="bg-card rounded-2xl border border-border shadow-sm hover:shadow-md hover:border-primary/30 transition-all duration-200 overflow-hidden group">
                <div className="p-5">
                  <div className="flex items-start justify-between mb-3">
                    <CompanyLogo company={company.name} size="lg" />
                    <div className="flex flex-col items-end gap-1">
                      {company.popular && (
                        <span className="chip bg-muted text-ink-2">Popular</span>
                      )}
                      <span className={`text-[10px] font-700 px-2 py-0.5 rounded-full border ${DIFFICULTY_COLORS[company.difficulty]}`}>
                        {company.difficulty}
                      </span>
                    </div>
                  </div>

                  <h3 className="text-base font-800 text-foreground mb-0.5">{company.name}</h3>
                  <p className="text-xs text-muted-foreground mb-3">{company.industry}</p>

                  <div className="flex items-center gap-3 mb-3 text-[11px] text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Briefcase size={10} /> ~{questionTarget} questions
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock size={10} /> {selectedDuration} min
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1 mb-4">
                    {company.phases.slice(0, 3).map((p) => (
                      <span key={p} className="text-[10px] font-600 bg-muted text-muted-foreground px-2 py-0.5 rounded-full">{p}</span>
                    ))}
                    {company.phases.length > 3 && (
                      <span className="text-[10px] font-600 bg-muted text-muted-foreground px-2 py-0.5 rounded-full">+{company.phases.length - 3}</span>
                    )}
                  </div>

                  <p className="text-[10px] text-ink-3 mb-3 line-clamp-1">
                    Roles: {company.roles.join(', ')}
                  </p>

                  <button
                    onClick={() => handleStartInterview(company)}
                    className="w-full flex items-center justify-center gap-2 bg-primary hover:bg-primary-deep text-white text-xs font-700 py-2.5 rounded-xl transition-colors"
                  >
                    Start {selectedDuration}-min Interview
                    <ArrowRight size={12} />
                  </button>
                </div>
              </div>
            ) : (
              <ComingSoon
                title={company.name}
                description={`${company.industry} interview preparation`}
                adminNote="Content will become available after the administrator publishes this module."
                variant="card"
              />
            )}
          </div>
        ))}
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-16">
          <Building2 size={40} className="text-ink-3 mx-auto mb-3" />
          <p className="text-sm font-600 text-muted-foreground">No companies match your search</p>
          <button
            onClick={() => {
              setSearch('');
              setDiffFilter('All');
            }}
            className="mt-3 text-xs text-primary hover:underline"
          >
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
}
