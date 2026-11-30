'use client';
import React from 'react';
import { TrendingUp, Brain, MessageCircle, Users, Star, CheckCircle } from 'lucide-react';
import type { QAPair, EvaluationScore } from './RecruiterInterviewScreen';


interface LiveEvaluationPanelProps {
  qaHistory: QAPair[];
  evaluationScores: EvaluationScore;
  isEvaluating: boolean;
  questionNumber: number;
  totalQuestions: number;
}

function ScoreBar({ label, score, icon: Icon, color }: { label: string; score: number; icon: React.ElementType; color: string }) {
  const pct = Math.min(100, Math.max(0, (score / 10) * 100));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Icon size={11} className={color} />
          <span className="text-[11px] text-ink-3">{label}</span>
        </div>
        <span className={`text-[12px] font-700 ${score >= 7 ? 'text-emerald-400' : score >= 5 ? 'text-amber-400' : score > 0 ? 'text-red-400' : 'text-ink-2'}`}>
          {score > 0 ? `${score}/10` : '—'}
        </span>
      </div>
      <div className="h-1.5 bg-stage-3 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-700 ${score >= 7 ? 'bg-emerald-500' : score >= 5 ? 'bg-amber-500' : score > 0 ? 'bg-red-500' : 'bg-stage-3'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export default function LiveEvaluationPanel({
  qaHistory, evaluationScores, isEvaluating, questionNumber, totalQuestions,
}: LiveEvaluationPanelProps) {
  const progress = Math.round((qaHistory.length / totalQuestions) * 100);

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-stage-line shrink-0">
        <div className="flex items-center gap-2 mb-1">
          <div className="w-6 h-6 rounded-md bg-gold/20 flex items-center justify-center">
            <Brain size={13} className="text-gold" />
          </div>
          <span className="text-[13px] font-700 text-gold">Live Evaluation</span>
          {isEvaluating && (
            <div className="flex gap-0.5 ml-auto">
              {[0, 1, 2].map(i => (
                <div key={i} className="w-1 h-1 rounded-full bg-gold animate-bounce" style={{ animationDelay: `${i * 150}ms` }} />
              ))}
            </div>
          )}
        </div>
        <p className="text-[10px] text-ink-2">GPT/Groq real-time scoring · Recruiter only</p>
      </div>

      {/* Progress */}
      <div className="px-4 py-3 border-b border-stage-line shrink-0">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] text-ink-2">Interview Progress</span>
          <span className="text-[11px] font-600 text-stage-muted">{qaHistory.length}/{totalQuestions}</span>
        </div>
        <div className="h-2 bg-stage-3 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-glow to-[#1A8F8F] rounded-full transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
        <p className="text-[10px] text-ink-2 mt-1">{progress}% complete</p>
      </div>

      {/* Score breakdown */}
      <div className="px-4 py-3 border-b border-stage-line space-y-3 shrink-0">
        <p className="text-[10px] font-700 text-ink-2 uppercase tracking-wider">Score Breakdown</p>
        <ScoreBar label="Communication" score={evaluationScores.communication} icon={MessageCircle} color="text-primary/80" />
        <ScoreBar label="Technical" score={evaluationScores.technical} icon={Brain} color="text-primary/70" />
        <ScoreBar label="Problem Solving" score={evaluationScores.problemSolving} icon={TrendingUp} color="text-amber-400" />
        <ScoreBar label="Cultural Fit" score={evaluationScores.cultural} icon={Users} color="text-emerald-400" />

        {/* Overall */}
        <div className="pt-2 border-t border-stage-line">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Star size={13} className="text-gold" />
              <span className="text-[12px] font-700 text-gold">Overall Score</span>
            </div>
            <span className={`text-[16px] font-800 ${evaluationScores.overall >= 7 ? 'text-emerald-400' :
                evaluationScores.overall >= 5 ? 'text-amber-400' :
                  evaluationScores.overall > 0 ? 'text-red-400' : 'text-ink-2'
              }`}>
              {evaluationScores.overall > 0 ? `${evaluationScores.overall}/10` : '—'}
            </span>
          </div>
        </div>
      </div>

      {/* Recent evaluations */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
        <p className="text-[10px] font-700 text-ink-2 uppercase tracking-wider mb-2">Recent Evaluations</p>
        {qaHistory.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-24 text-center">
            <CheckCircle size={20} className="text-stage-muted mb-2" />
            <p className="text-[11px] text-ink-2">Evaluations appear after each Q&A</p>
          </div>
        ) : (
          [...qaHistory].reverse().slice(0, 8).map((qa, i) => (
            <div key={`eval-${i}`} className="bg-stage-2 border border-stage-line rounded-lg p-2.5">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[9px] font-700 text-glow uppercase">{qa.category}</span>
                {qa.score !== undefined && (
                  <span className={`text-[11px] font-700 ${qa.score >= 7 ? 'text-emerald-400' : qa.score >= 5 ? 'text-amber-400' : 'text-red-400'}`}>
                    {qa.score}/10
                  </span>
                )}
              </div>
              <p className="text-[10px] text-ink-3 line-clamp-2 mb-1">{qa.question}</p>
              {qa.feedback && (
                <p className="text-[10px] text-ink-2 italic line-clamp-2">{qa.feedback}</p>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
