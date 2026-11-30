'use client';

import React from 'react';
import {
  HelpCircle,
  Volume2,
  Mic,
  Loader2,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Sparkles,
} from 'lucide-react';

interface Question {
  id: string;
  number: number;
  text: string;
  category: string;
  difficulty: string;
  technology?: string;
}

export type QuestionDisplayPhase = 'loading' | 'greeting' | 'question';

interface QuestionDisplayProps {
  question?: Question | null;
  questionNumber: number;
  totalQuestions: number;
  phase?: QuestionDisplayPhase;
  greetingText?: string;
  voiceState?: string;
  isGenerating?: boolean;
  onReplay?: () => void;
  isMinimized?: boolean;
  onToggleMinimize?: () => void;
}

const categoryStyles: Record<string, string> = {
  Technical: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
  'Problem Solving': 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  Architecture: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
  Behavioral: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  Experience: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
  'Role Specific': 'bg-rose-500/20 text-rose-300 border-rose-500/40',
};

const difficultyDots: Record<string, number> = {
  Easy: 1,
  Medium: 2,
  Hard: 3,
};

export default function QuestionDisplay({
  question,
  questionNumber,
  totalQuestions,
  phase = 'question',
  greetingText,
  voiceState = 'idle',
  isGenerating = false,
  onReplay,
  isMinimized = false,
  onToggleMinimize,
}: QuestionDisplayProps) {
  // If minimized, display a sleek compact bar
  if (isMinimized) {
    return (
      <div className="absolute bottom-20 sm:bottom-24 inset-x-4 max-w-lg mx-auto z-30 pointer-events-auto">
        <button
          onClick={onToggleMinimize}
          className="w-full bg-[#0A1026]/90 hover:bg-[#0A1026]/98 backdrop-blur-xl border border-sky-400/30 hover:border-sky-400/60 rounded-full px-4 py-2.5 shadow-2xl flex items-center justify-between text-left transition-all group"
        >
          <div className="flex items-center gap-2.5 min-w-0 pr-2">
            <span className="w-6 h-6 rounded-full bg-sky-500/20 text-sky-300 flex items-center justify-center shrink-0">
              <HelpCircle size={14} />
            </span>
            <div className="truncate">
              <span className="text-xs font-bold text-sky-300 mr-2">
                Q{questionNumber}/{totalQuestions}
              </span>
              <span className="text-xs text-white/90 font-medium truncate">
                {phase === 'greeting'
                  ? 'Welcome Greeting'
                  : isGenerating
                  ? 'Preparing question...'
                  : question?.text || 'Click to view question'}
              </span>
            </div>
          </div>
          <span className="shrink-0 text-sky-400 group-hover:text-sky-300 flex items-center gap-1 text-xs font-semibold pl-2">
            Expand <ChevronUp size={14} />
          </span>
        </button>
      </div>
    );
  }

  const isSpeaking = voiceState === 'interviewer_speaking';
  const isListening = voiceState === 'listening' || voiceState === 'candidate_speaking';
  const dots = question?.difficulty ? difficultyDots[question.difficulty] || 2 : 2;

  return (
    <div
      className={`absolute bottom-20 sm:bottom-24 inset-x-3 sm:inset-x-6 max-w-3xl lg:max-w-4xl mx-auto z-30 pointer-events-auto transition-all duration-300 animate-in fade-in slide-in-from-bottom-2 ${
        isSpeaking
          ? 'ring-2 ring-emerald-500/40'
          : isListening
          ? 'ring-1 ring-red-500/30'
          : ''
      }`}
    >
      <div className="bg-[#0A1026]/92 backdrop-blur-2xl border border-white/20 rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-[0_20px_50px_rgba(0,0,0,0.85)] text-white flex flex-col gap-3">
        {/* ── Top Header: Badges & Controls ── */}
        <div className="flex items-center justify-between gap-2 flex-wrap border-b border-white/10 pb-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            {/* Question Counter Pill */}
            <span className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-sky-500/20 text-sky-300 border border-sky-500/30 text-xs font-bold tabular-nums">
              <HelpCircle size={13} />
              Question {questionNumber} of {totalQuestions}
            </span>

            {/* Category Pill */}
            {question?.category && (
              <span
                className={`inline-flex items-center h-7 px-2.5 rounded-full text-xs font-semibold border ${
                  categoryStyles[question.category] || 'bg-white/10 text-white/90 border-white/15'
                }`}
              >
                {question.category}
              </span>
            )}

            {/* Technology Pill */}
            {question?.technology && (
              <span className="inline-flex items-center h-7 px-2.5 rounded-full bg-white/10 text-white/90 text-[11px] font-semibold border border-white/10">
                {question.technology}
              </span>
            )}

            {/* Difficulty Badge */}
            {question?.difficulty && (
              <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-white/5 text-white/80 text-[11px] font-semibold border border-white/10">
                <span className="flex gap-0.5" aria-hidden="true">
                  {[1, 2, 3].map((n) => (
                    <span
                      key={n}
                      className={`w-1.5 h-1.5 rounded-full ${
                        n <= dots ? 'bg-sky-400' : 'bg-white/20'
                      }`}
                    />
                  ))}
                </span>
                {question.difficulty}
              </span>
            )}
          </div>

          {/* Right Status & Controls */}
          <div className="flex items-center gap-2">
            {/* Speaking / Listening Status Pill */}
            {isSpeaking && (
              <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-emerald-950/80 text-emerald-300 border border-emerald-500/40 text-xs font-semibold animate-pulse">
                <Volume2 size={13} /> Ananya Speaking
              </span>
            )}
            {isListening && (
              <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-red-950/80 text-red-300 border border-red-500/40 text-xs font-semibold animate-pulse">
                <Mic size={13} /> Your turn
              </span>
            )}
            {(isGenerating || voiceState === 'processing') && (
              <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-amber-950/80 text-amber-300 border border-amber-500/40 text-xs font-semibold">
                <Loader2 size={13} className="animate-spin" /> Next...
              </span>
            )}

            {/* Replay audio button */}
            {onReplay && !isSpeaking && !isGenerating && (
              <button
                onClick={onReplay}
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
                title="Replay question audio"
              >
                <RotateCcw size={13} />
              </button>
            )}

            {/* Minimize button */}
            {onToggleMinimize && (
              <button
                onClick={onToggleMinimize}
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
                title="Minimize question"
              >
                <ChevronDown size={15} />
              </button>
            )}
          </div>
        </div>

        {/* ── Main Content Area ── */}
        {phase === 'loading' || isGenerating ? (
          <div className="py-2.5 flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-sky-500/20 flex items-center justify-center shrink-0">
              <Loader2 size={18} className="animate-spin text-sky-400" />
            </div>
            <div>
              <p className="text-sm sm:text-base font-semibold text-white">Preparing your next question…</p>
              <p className="text-xs text-white/50">The AI interviewer is evaluating your context.</p>
            </div>
          </div>
        ) : phase === 'greeting' ? (
          <div className="py-1 space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
              Welcome Introduction
            </span>
            <p className="text-base sm:text-lg md:text-xl font-semibold text-white leading-relaxed select-text">
              {greetingText || 'Welcome to your AI Smart Interview. I will be your interviewer today.'}
            </p>
          </div>
        ) : !question ? (
          <div className="py-2 flex items-center gap-3">
            <Loader2 size={18} className="animate-spin text-sky-400" />
            <p className="text-sm sm:text-base text-white/70">Waiting for next question…</p>
          </div>
        ) : (
          <div className="py-0.5 space-y-2">
            <p className="text-base sm:text-lg md:text-xl lg:text-[21px] font-bold text-white leading-relaxed tracking-tight select-text drop-shadow-sm">
              {question.text}
            </p>
            <div className="flex items-center justify-between text-[11px] sm:text-xs text-white/50 pt-1">
              <span className="flex items-center gap-1.5">
                <Sparkles size={12} className="text-sky-400" />
                Listen or read above. Click <strong>Answer with Mic</strong> when ready to speak.
              </span>
              <span className="hidden sm:inline text-white/40">
                Question {questionNumber} of {totalQuestions}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
