'use client';
import React from 'react';
import { RefreshCw, Sparkles, ChevronRight } from 'lucide-react';

interface AIQuestionSuggestorProps {
  suggestions: string[];
  isGenerating: boolean;
  currentCategory: string;
  categories: string[];
  onSelectQuestion: (q: string, category?: string) => void;
  onRefresh: () => void;
  onCategoryChange: (c: string) => void;
}

const CATEGORY_COLORS: Record<string, string> = {
  Technical: 'bg-primary/20 text-primary/45 border-primary/30',
  HR: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  Managerial: 'bg-primary/20 text-primary/45 border-primary/30',
  Behavioral: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  Situational: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
  'Role-Specific': 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
};

export default function AIQuestionSuggestor({
  suggestions, isGenerating, currentCategory, categories,
  onSelectQuestion, onRefresh, onCategoryChange,
}: AIQuestionSuggestorProps) {
  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-stage-line shrink-0">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-md bg-glow/20 flex items-center justify-center">
              <Sparkles size={13} className="text-glow" />
            </div>
            <span className="text-[13px] font-700 text-stage-muted">AI Suggestions</span>
          </div>
          <button
            onClick={onRefresh}
            disabled={isGenerating}
            className="p-1.5 rounded-md hover:bg-stage-3 text-ink-2 hover:text-stage-muted transition-colors disabled:opacity-40"
            title="Refresh suggestions"
          >
            <RefreshCw size={13} className={isGenerating ? 'animate-spin' : ''} />
          </button>
        </div>
        <p className="text-[10px] text-ink-2">Visible only to recruiter · Updates after each answer</p>
      </div>

      {/* Category filter */}
      <div className="px-3 py-2 border-b border-stage-line shrink-0">
        <div className="flex flex-wrap gap-1">
          {categories.map(cat => (
            <button
              key={cat}
              onClick={() => onCategoryChange(cat)}
              className={`text-[9px] font-600 px-2 py-0.5 rounded-full border transition-all ${
                currentCategory === cat
                  ? CATEGORY_COLORS[cat] || 'bg-glow/20 text-glow border-glow/30'
                  : 'bg-transparent text-ink-2 border-stage-line hover:border-stage-line'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Suggestions list */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {isGenerating ? (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={`skel-${i}`} className="bg-stage-2 border border-stage-line rounded-lg p-3 animate-pulse">
                <div className="h-2 bg-stage-3 rounded w-3/4 mb-2" />
                <div className="h-2 bg-stage-3 rounded w-full mb-1" />
                <div className="h-2 bg-stage-3 rounded w-2/3" />
              </div>
            ))}
          </div>
        ) : suggestions.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-32 text-center">
            <Sparkles size={24} className="text-glow/30 mb-2" />
            <p className="text-[12px] text-ink-2">AI suggestions will appear here</p>
          </div>
        ) : (
          suggestions.map((q, i) => (
            <button
              key={`sug-${i}`}
              onClick={() => onSelectQuestion(q, currentCategory)}
              className="w-full text-left bg-stage-2 hover:bg-stage-2 border border-stage-line hover:border-glow/30 rounded-lg p-3 transition-all group"
            >
              <div className="flex items-start gap-2">
                <span className="text-[10px] font-700 text-glow/60 mt-0.5 shrink-0">Q{i + 1}</span>
                <p className="text-[12px] text-stage-muted leading-relaxed group-hover:text-white transition-colors flex-1">
                  {q}
                </p>
                <ChevronRight size={13} className="text-glow/0 group-hover:text-glow/60 transition-all shrink-0 mt-0.5" />
              </div>
            </button>
          ))
        )}
      </div>

      {/* Footer hint */}
      <div className="px-3 py-2 border-t border-stage-line shrink-0">
        <p className="text-[9px] text-stage-muted text-center">
          AI suggestions are private to recruiter only
        </p>
      </div>
    </div>
  );
}
