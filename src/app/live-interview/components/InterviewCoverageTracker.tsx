'use client';
import React, { useMemo } from 'react';
import { CheckCircle2, Circle, AlertCircle, ChevronRight, Zap } from 'lucide-react';

interface TopicCoverage {
  topic: string;
  priority: 'high' | 'medium' | 'low';
  questionsAsked: number;
  maxQuestions: number;
  saturation: number; // 0-100
  covered: boolean;
}

interface InterviewCoverageTrackerProps {
  askedTopics: string[];
  totalQuestions: number;
  answeredCount: number;
  currentTopic?: string;
  resumeSkills?: string[];
}

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };

function buildTopicCoverage(
  resumeSkills: string[],
  askedTopics: string[],
  totalQuestions: number
): TopicCoverage[] {
  const skills = resumeSkills.length > 0 ? resumeSkills : ['React', 'TypeScript', 'JavaScript', 'System Design', 'Performance'];

  // Assign priorities based on position in skills list
  const priorityMap: Record<string, 'high' | 'medium' | 'low'> = {};
  skills.forEach((s, i) => {
    if (i < Math.ceil(skills.length / 3)) priorityMap[s] = 'high';
    else if (i < Math.ceil((skills.length * 2) / 3)) priorityMap[s] = 'medium';
    else priorityMap[s] = 'low';
  });

  // Count how many times each topic was asked
  const topicCounts: Record<string, number> = {};
  askedTopics.forEach((t) => {
    topicCounts[t] = (topicCounts[t] || 0) + 1;
  });

  const maxPerTopic = Math.max(2, Math.floor(totalQuestions / skills.length));

  return skills.map((skill) => {
    const asked = topicCounts[skill] || 0;
    const saturation = Math.min(100, Math.round((asked / maxPerTopic) * 100));
    return {
      topic: skill,
      priority: priorityMap[skill] || 'low',
      questionsAsked: asked,
      maxQuestions: maxPerTopic,
      saturation,
      covered: asked >= 1,
    };
  });
}

export default function InterviewCoverageTracker({
  askedTopics,
  totalQuestions,
  answeredCount,
  currentTopic,
  resumeSkills = [],
}: InterviewCoverageTrackerProps) {
  const topics = useMemo(
    () => buildTopicCoverage(resumeSkills, askedTopics, totalQuestions),
    [resumeSkills, askedTopics, totalQuestions]
  );

  const coveredCount = topics.filter((t) => t.covered).length;
  const coveragePct = topics.length > 0 ? Math.round((coveredCount / topics.length) * 100) : 0;

  const nextUntested = useMemo(() => {
    return [...topics]
      .sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority])
      .find((t) => !t.covered);
  }, [topics]);

  const sortedTopics = useMemo(
    () => [...topics].sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]),
    [topics]
  );

  const priorityChip = {
    high: 'bg-[#FF7A59] text-[#12131A]',
    medium: 'bg-[#FFD23F] text-[#12131A]',
    low: 'bg-muted text-ink-2',
  };

  const saturationColor = (sat: number) => {
    if (sat >= 80) return 'bg-[#12B76A]';
    if (sat >= 40) return 'bg-[#FFD23F]';
    return 'bg-primary';
  };

  return (
    <div className="tile tile-white bg-card rounded-[28px] overflow-hidden flex flex-col min-h-0">
      {/* Header + ring */}
      <div className="px-5 pt-4 pb-4 flex items-center gap-4">
        <div className="relative w-[68px] h-[68px] shrink-0">
          <svg viewBox="0 0 56 56" className="w-[68px] h-[68px] -rotate-90">
            <circle cx="28" cy="28" r="22" fill="none" stroke="rgb(var(--muted-c))" strokeWidth="6" />
            <circle
              cx="28" cy="28" r="22"
              fill="none"
              stroke={coveragePct >= 70 ? '#12B76A' : '#2B4BFF'}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={`${2 * Math.PI * 22}`}
              strokeDashoffset={`${2 * Math.PI * 22 * (1 - coveragePct / 100)}`}
              className="transition-all duration-700"
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center font-display text-[15px] font-800 text-foreground tabular-nums">
            {coveragePct}%
          </span>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 text-[12px] font-700 text-primary">
            <Zap size={13} />
            Coverage tracker
          </div>
          <p className="font-display text-[18px] font-800 tracking-[-0.02em] text-foreground leading-tight mt-0.5">
            {coveredCount} of {topics.length} topics covered
          </p>
          <p className="text-[12px] text-ink-2 mt-0.5 tabular-nums">
            {answeredCount}/{totalQuestions} answered
            {nextUntested && <> · next <span className="font-700 text-foreground">{nextUntested.topic}</span></>}
          </p>
        </div>
      </div>

      {/* Topic list */}
      <div className="flex-1 overflow-y-auto px-3 pb-2 max-h-56 space-y-1">
        {sortedTopics.map((t) => {
          const isActive = currentTopic === t.topic;
          return (
            <div
              key={t.topic}
              className={[
                'px-3 py-2.5 rounded-[16px] flex items-center gap-3 transition-colors',
                isActive ? 'bg-primary-soft' : '',
              ].join(' ')}
            >
              <div className="shrink-0">
                {t.covered ? (
                  <CheckCircle2 size={16} className="text-[#12B76A]" />
                ) : t.priority === 'high' ? (
                  <AlertCircle size={16} className="text-[#FF5A4E]" />
                ) : (
                  <Circle size={16} className="text-ink-3" />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="text-[13px] font-700 truncate text-foreground">{t.topic}</span>
                  <span className={['text-[10px] font-700 px-2 py-0.5 rounded-full', priorityChip[t.priority]].join(' ')}>
                    {t.priority}
                  </span>
                  {isActive && (
                    <span className="text-[10px] font-700 px-2 py-0.5 rounded-full bg-primary text-white animate-pulse">
                      active
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                    <div
                      className={['h-1.5 rounded-full transition-all duration-500', saturationColor(t.saturation)].join(' ')}
                      style={{ width: `${t.saturation}%` }}
                    />
                  </div>
                  <span className="text-[10.5px] text-muted-foreground tabular-nums shrink-0">
                    {t.questionsAsked}/{t.maxQuestions}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer hint */}
      {nextUntested && (
        <div className="mx-3 mb-3 px-4 py-2.5 rounded-[16px] bg-[#C8F3DC] flex items-start gap-2">
          <ChevronRight size={14} className="text-[#0B3D25] shrink-0 mt-0.5" />
          <p className="text-[11.5px] text-[#0B3D25] leading-snug">
            <span className="font-700">Auto-advance:</span> the AI moves to{' '}
            <span className="font-700">{nextUntested.topic}</span> once the current topic is covered.
          </p>
        </div>
      )}
    </div>
  );
}
