'use client';
import React, { useState, useCallback } from 'react';
import { Sparkles, RefreshCw, ChevronRight, Lock, Plus, Trash2 } from 'lucide-react';
import { trackInterviewEvent } from '@/lib/analytics';

export interface Question {
  id: string;
  text: string;
  category: 'Technical' | 'HR' | 'Managerial' | 'Behavioral';
  asked: boolean;
  aiRecommended?: boolean;
}

interface QuestionQueueProps {
  questions: Question[];
  aiSuggestions: string[];
  isGenerating: boolean;
  currentCategory: 'Technical' | 'HR' | 'Managerial' | 'Behavioral';
  onSelectQuestion: (q: Question) => void;
  onAddCustomQuestion: (text: string, category: Question['category']) => void;
  onRefreshSuggestions: () => void;
  onCategoryChange: (c: Question['category']) => void;
  onRemoveQuestion: (id: string) => void;
}

const CAT_STYLES: Record<string, { bg: string; text: string; border: string; dot: string }> = {
  Technical: { bg: 'bg-glow/10', text: 'text-glow', border: 'border-glow/30', dot: 'bg-glow' },
  HR: { bg: 'bg-gold/10', text: 'text-gold', border: 'border-gold/30', dot: 'bg-gold' },
  Managerial: { bg: 'bg-glow/10', text: 'text-glow', border: 'border-glow/30', dot: 'bg-glow' },
  Behavioral: { bg: 'bg-danger/10', text: 'text-danger', border: 'border-danger/30', dot: 'bg-danger' },
};

const CATEGORIES: Question['category'][] = ['Technical', 'HR', 'Managerial', 'Behavioral'];

export default function QuestionQueue({
  questions, aiSuggestions, isGenerating, currentCategory,
  onSelectQuestion, onAddCustomQuestion, onRefreshSuggestions, onCategoryChange, onRemoveQuestion,
}: QuestionQueueProps) {
  const [activeTab, setActiveTab] = useState<'queue' | 'ai'>('ai');
  const [customText, setCustomText] = useState('');
  const [customCat, setCustomCat] = useState<Question['category']>('HR');

  const handleAddCustom = () => {
    if (!customText.trim()) return;
    onAddCustomQuestion(customText.trim(), customCat);
    setCustomText('');
    trackInterviewEvent('custom_question_added', { category: customCat });
  };

  const pendingQuestions = questions.filter(q => !q.asked);
  const askedQuestions = questions.filter(q => q.asked);

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-stage-line shrink-0">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-glow/15 flex items-center justify-center">
              <Sparkles size={13} className="text-glow" />
            </div>
            <span className="text-[13px] font-700 text-stage-muted">Question Queue</span>
          </div>
          <div className="flex items-center gap-1">
            <Lock size={10} className="text-ink-2" />
            <span className="text-[9px] text-ink-2">Recruiter only</span>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1">
          {(['ai', 'queue'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 py-1.5 rounded-lg text-[11px] font-600 transition-colors ${
                activeTab === tab
                  ? 'bg-glow/15 text-glow border border-glow/30'
                  : 'text-ink-2 hover:text-stage-muted'
              }`}
            >
              {tab === 'ai' ? `AI Suggestions` : `Queue (${pendingQuestions.length})`}
            </button>
          ))}
        </div>
      </div>

      {/* Category filter */}
      <div className="px-3 py-2 border-b border-stage-line shrink-0">
        <div className="flex flex-wrap gap-1">
          {CATEGORIES.map(cat => {
            const s = CAT_STYLES[cat];
            return (
              <button
                key={cat}
                onClick={() => onCategoryChange(cat)}
                className={`text-[9px] font-700 px-2 py-0.5 rounded-full border transition-all ${
                  currentCategory === cat ? `${s.bg} ${s.text} ${s.border}` : 'bg-transparent text-ink-2 border-stage-line hover:border-stage-line'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === 'ai' ? (
          <div className="p-3 space-y-2">
            {/* Refresh */}
            <button
              onClick={onRefreshSuggestions}
              disabled={isGenerating}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg border border-dashed border-stage-line text-[11px] text-ink-2 hover:border-glow/30 hover:text-glow transition-all disabled:opacity-40"
            >
              <RefreshCw size={12} className={isGenerating ? 'animate-spin' : ''} />
              {isGenerating ? 'Generating...' : 'Refresh AI suggestions'}
            </button>

            {isGenerating ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="bg-stage-2 border border-stage-line rounded-xl p-3 animate-pulse">
                  <div className="h-2 bg-stage-3 rounded w-3/4 mb-2" />
                  <div className="h-2 bg-stage-3 rounded w-full mb-1" />
                  <div className="h-2 bg-stage-3 rounded w-2/3" />
                </div>
              ))
            ) : aiSuggestions.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-28 text-center">
                <Sparkles size={22} className="text-glow/20 mb-2" />
                <p className="text-[11px] text-ink-2">AI will suggest questions based on candidate answers</p>
              </div>
            ) : (
              aiSuggestions.map((q, i) => {
                const s = CAT_STYLES[currentCategory];
                return (
                  <button
                    key={`ai-${i}`}
                    onClick={() => {
                      const qObj: Question = { id: `ai-${Date.now()}-${i}`, text: q, category: currentCategory, asked: false, aiRecommended: true };
                      onSelectQuestion(qObj);
                      trackInterviewEvent('ai_question_selected', { category: currentCategory });
                    }}
                    className="w-full text-left bg-stage-2 hover:bg-[#1A2535] border border-stage-line hover:border-glow/30 rounded-xl p-3 transition-all group"
                  >
                    <div className="flex items-start gap-2">
                      <div className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${s.dot}`} />
                      <p className="text-[12px] text-stage-muted leading-relaxed group-hover:text-white transition-colors flex-1">{q}</p>
                      <ChevronRight size={12} className="text-glow/0 group-hover:text-glow/60 transition-all shrink-0 mt-0.5" />
                    </div>
                    <div className="flex items-center gap-1 mt-1.5 ml-3.5">
                      <Sparkles size={9} className="text-glow/50" />
                      <span className="text-[9px] text-ink-2">AI recommended</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        ) : (
          <div className="p-3 space-y-2">
            {/* Add custom question */}
            <div className="bg-stage-2 border border-stage-line rounded-xl p-3 space-y-2">
              <p className="text-[10px] font-700 text-ink-2 uppercase tracking-wider">Add Question</p>
              <textarea
                value={customText}
                onChange={e => setCustomText(e.target.value)}
                placeholder="Type your question..."
                rows={2}
                className="w-full bg-stage border border-stage-line rounded-lg px-2.5 py-2 text-[12px] text-white placeholder:text-ink-2 resize-none focus:outline-none focus:ring-1 focus:ring-glow/40"
              />
              <div className="flex gap-2">
                <select
                  value={customCat}
                  onChange={e => setCustomCat(e.target.value as Question['category'])}
                  className="flex-1 bg-stage border border-stage-line rounded-lg px-2 py-1.5 text-[11px] text-stage-muted focus:outline-none"
                >
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                <button
                  onClick={handleAddCustom}
                  disabled={!customText.trim()}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-glow/15 border border-glow/30 text-glow text-[11px] font-600 hover:bg-glow/25 transition-all disabled:opacity-40"
                >
                  <Plus size={12} />
                  Add
                </button>
              </div>
            </div>

            {/* Pending questions */}
            {pendingQuestions.length > 0 && (
              <>
                <p className="text-[10px] font-700 text-ink-2 uppercase tracking-wider px-1">Pending ({pendingQuestions.length})</p>
                {pendingQuestions.map(q => {
                  const s = CAT_STYLES[q.category];
                  return (
                    <div key={q.id} className="flex items-start gap-2 bg-stage-2 border border-stage-line rounded-xl p-3 group">
                      <button
                        onClick={() => onSelectQuestion(q)}
                        className="flex-1 text-left"
                      >
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className={`text-[9px] font-700 px-1.5 py-0.5 rounded-full ${s.bg} ${s.text} ${s.border} border`}>{q.category}</span>
                          {q.aiRecommended && <Sparkles size={9} className="text-glow/50" />}
                        </div>
                        <p className="text-[11px] text-stage-muted leading-relaxed group-hover:text-white transition-colors">{q.text}</p>
                      </button>
                      <button
                        onClick={() => onRemoveQuestion(q.id)}
                        className="p-1 rounded-md hover:bg-red-500/10 text-ink-2 hover:text-red-400 transition-colors shrink-0"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  );
                })}
              </>
            )}

            {/* Asked questions */}
            {askedQuestions.length > 0 && (
              <>
                <p className="text-[10px] font-700 text-ink-2 uppercase tracking-wider px-1 mt-3">Asked ({askedQuestions.length})</p>
                {askedQuestions.map(q => (
                  <div key={q.id} className="flex items-start gap-2 bg-stage border border-stage-line rounded-xl p-3 opacity-50">
                    <div className="flex-1">
                      <p className="text-[11px] text-ink-2 line-through leading-relaxed">{q.text}</p>
                    </div>
                  </div>
                ))}
              </>
            )}

            {pendingQuestions.length === 0 && askedQuestions.length === 0 && (
              <div className="flex flex-col items-center justify-center h-24 text-center">
                <p className="text-[11px] text-ink-2">No questions in queue yet</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
