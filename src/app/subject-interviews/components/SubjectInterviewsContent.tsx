'use client';
import React, { useState } from 'react';
import { Code2, Database, Globe, Cpu, Cloud, GitBranch, Search, Zap, Clock, ArrowRight, BookOpen, Target, Filter } from 'lucide-react';
import { ComingSoon } from '@/components/ui/ComingSoon';
import { useCreditBalance, INTERVIEW_DURATION_OPERATIONS } from '@/lib/hooks/useCreditBalance';
import CreditCheckModal from '@/components/CreditCheckModal';
import { useRouter } from 'next/navigation';
import {
  saveInterviewSessionConfig,
  questionTargetForDuration,
} from '@/lib/interview/sessionConfig';
import PageMasthead from '@/components/ui/PageMasthead';

interface SubjectPreset {
  id: string;
  name: string;
  icon: React.ReactNode;
  color: string;
  category: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  topics: string[];
  available: boolean;
  popular?: boolean;
}

/** Subject presets — topics are focus hints, not a live question inventory. */
const SUBJECT_PRESETS: SubjectPreset[] = [
  {
    id: 'java',
    name: 'Java',
    icon: <Code2 size={20} />,
    color: 'from-orange-500 to-red-600',
    category: 'Programming',
    difficulty: 'Intermediate',
    topics: ['OOP', 'Collections', 'Multithreading', 'Spring Boot', 'JVM'],
    available: true,
    popular: true,
  },
  {
    id: 'python',
    name: 'Python',
    icon: <Code2 size={20} />,
    color: 'from-primary to-primary',
    category: 'Programming',
    difficulty: 'Beginner',
    topics: ['Data Types', 'OOP', 'Libraries', 'Django', 'Async'],
    available: true,
    popular: true,
  },
  {
    id: 'react',
    name: 'React',
    icon: <Globe size={20} />,
    color: 'from-cyan-500 to-primary',
    category: 'Frontend',
    difficulty: 'Intermediate',
    topics: ['Hooks', 'State Management', 'Performance', 'Testing', 'Next.js'],
    available: true,
    popular: true,
  },
  {
    id: 'sql',
    name: 'SQL & Databases',
    icon: <Database size={20} />,
    color: 'from-primary to-emerald-600',
    category: 'Database',
    difficulty: 'Intermediate',
    topics: ['Queries', 'Joins', 'Indexing', 'Transactions', 'Optimization'],
    available: true,
  },
  {
    id: 'dsa',
    name: 'Data Structures & Algorithms',
    icon: <GitBranch size={20} />,
    color: 'from-primary to-primary',
    category: 'CS Fundamentals',
    difficulty: 'Advanced',
    topics: ['Arrays', 'Trees', 'Graphs', 'Dynamic Programming', 'Sorting'],
    available: true,
    popular: true,
  },
  {
    id: 'ml',
    name: 'Machine Learning',
    icon: <Cpu size={20} />,
    color: 'from-pink-500 to-rose-600',
    category: 'AI/ML',
    difficulty: 'Advanced',
    topics: [],
    available: false,
  },
  {
    id: 'cloud',
    name: 'Cloud & AWS',
    icon: <Cloud size={20} />,
    color: 'from-amber-500 to-orange-600',
    category: 'Cloud',
    difficulty: 'Intermediate',
    topics: [],
    available: false,
  },
  {
    id: 'devops',
    name: 'DevOps',
    icon: <GitBranch size={20} />,
    color: 'from-slate-500 to-slate-700',
    category: 'Infrastructure',
    difficulty: 'Intermediate',
    topics: [],
    available: false,
  },
  {
    id: 'nodejs',
    name: 'Node.js',
    icon: <Code2 size={20} />,
    color: 'from-green-500 to-emerald-600',
    category: 'Backend',
    difficulty: 'Intermediate',
    topics: ['Express', 'Async/Await', 'REST APIs', 'Authentication', 'Performance'],
    available: true,
  },
  {
    id: 'system-design',
    name: 'System Design',
    icon: <Target size={20} />,
    color: 'from-primary to-primary-deep',
    category: 'Architecture',
    difficulty: 'Advanced',
    topics: ['Scalability', 'Load Balancing', 'Caching', 'Microservices', 'CAP Theorem'],
    available: true,
    popular: true,
  },
];

const DIFFICULTY_COLORS = {
  Beginner: 'bg-green-100 text-green-700 border-green-200',
  Intermediate: 'bg-amber-100 text-amber-700 border-amber-200',
  Advanced: 'bg-red-100 text-red-700 border-red-200',
};

const CATEGORIES = ['All', 'Programming', 'Frontend', 'Backend', 'Database', 'CS Fundamentals', 'AI/ML', 'Cloud', 'Architecture', 'Infrastructure'];

export default function SubjectInterviewsContent() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [selectedDuration, setSelectedDuration] = useState<20 | 30 | 45 | 60>(20);
  const [selectedSubject, setSelectedSubject] = useState<SubjectPreset | null>(null);
  const [showCreditModal, setShowCreditModal] = useState(false);
  const { balance, getCost } = useCreditBalance();
  const router = useRouter();

  const availableCount = SUBJECT_PRESETS.filter((s) => s.available).length;
  const comingSoonCount = SUBJECT_PRESETS.filter((s) => !s.available).length;
  const categoryCount = new Set(SUBJECT_PRESETS.map((s) => s.category)).size;
  const questionTarget = questionTargetForDuration(selectedDuration);

  const filtered = SUBJECT_PRESETS.filter((s) => {
    const matchSearch =
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.category.toLowerCase().includes(search.toLowerCase());
    const matchCat = category === 'All' || s.category === category;
    return matchSearch && matchCat;
  });

  const handleStart = (subject: SubjectPreset) => {
    if (!subject.available) return;
    setSelectedSubject(subject);
    setShowCreditModal(true);
  };

  const handleCreditConfirm = () => {
    if (!selectedSubject) return;
    saveInterviewSessionConfig({
      durationMinutes: selectedDuration,
      subjectId: selectedSubject.id,
      subjectName: selectedSubject.name,
      role: `${selectedSubject.name} Developer`,
      questionTarget,
    });
    setShowCreditModal(false);
    router.push('/interview-setup');
  };

  return (
    <div className="fade-in">
      {showCreditModal && selectedSubject && (
        <CreditCheckModal
          operation={INTERVIEW_DURATION_OPERATIONS[selectedDuration]}
          balance={balance}
          onConfirm={handleCreditConfirm}
          onCancel={() => setShowCreditModal(false)}
        />
      )}

      <PageMasthead
        className="mb-8"
        title="Subject interviews"
        description="An AI interview on a single subject, so you can go deep on one area and see exactly where answers fall short."
        stats={[
          { label: 'Subjects ready', value: availableCount },
          { label: 'Categories', value: categoryCount },
          { label: 'Questions, roughly', value: questionTarget },
        ]}
      />

      <div className="flex flex-col gap-3 mb-5">
        <div className="relative">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search subjects..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-card border border-border rounded-xl text-sm text-foreground placeholder-muted-foreground focus:outline-none focus:border-primary transition-colors"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={[
                'px-3 py-1.5 rounded-xl text-xs font-600 border whitespace-nowrap transition-all',
                category === cat ? 'bg-ink text-white border-foreground' : 'bg-card text-muted-foreground border-border hover:border-primary',
              ].join(' ')}
            >
              {cat}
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
        {filtered.map((subject) => (
          <div key={subject.id}>
            {subject.available ? (
              <div className="bg-card rounded-2xl border border-border shadow-sm hover:shadow-md hover:border-primary/30 transition-all duration-200 overflow-hidden group">
                <div className="p-5">
                  <div className="flex items-start justify-between mb-3">
                    <div className="w-11 h-11 rounded-lg bg-muted flex items-center justify-center text-ink-2">
                      {subject.icon}
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      {subject.popular && (
                        <span className="chip bg-muted text-ink-2">Popular</span>
                      )}
                      <span className={`text-[10px] font-700 px-2 py-0.5 rounded-full border ${DIFFICULTY_COLORS[subject.difficulty]}`}>
                        {subject.difficulty}
                      </span>
                    </div>
                  </div>

                  <h3 className="text-base font-800 text-foreground mb-0.5">{subject.name}</h3>
                  <p className="text-xs text-muted-foreground mb-3">{subject.category}</p>

                  <div className="flex items-center gap-3 mb-3 text-[11px] text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Target size={10} /> ~{questionTarget} questions
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock size={10} /> {selectedDuration} min
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1 mb-4">
                    {subject.topics.slice(0, 3).map((t) => (
                      <span key={t} className="text-[10px] font-600 bg-muted text-muted-foreground px-2 py-0.5 rounded-full">{t}</span>
                    ))}
                    {subject.topics.length > 3 && (
                      <span className="text-[10px] font-600 bg-muted text-muted-foreground px-2 py-0.5 rounded-full">+{subject.topics.length - 3}</span>
                    )}
                  </div>

                  <button
                    onClick={() => handleStart(subject)}
                    className="w-full flex items-center justify-center gap-2 bg-primary hover:bg-primary-deep text-white text-xs font-700 py-2.5 rounded-xl transition-colors"
                  >
                    Start {selectedDuration}-min Interview
                    <ArrowRight size={12} />
                  </button>
                </div>
              </div>
            ) : (
              <ComingSoon
                title={subject.name}
                description={`${subject.category} interview preparation`}
                adminNote="Content will become available after the administrator publishes this module."
                variant="card"
              />
            )}
          </div>
        ))}
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-16">
          <BookOpen size={40} className="text-ink-3 mx-auto mb-3" />
          <p className="text-sm font-600 text-muted-foreground">No subjects match your search</p>
          <button
            onClick={() => {
              setSearch('');
              setCategory('All');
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
