'use client';
import React, { useState } from 'react';
import { AlertTriangle, X, Loader2, CheckCircle2 } from 'lucide-react';

interface EndInterviewModalProps {
  answeredCount: number;
  totalCount: number;
  elapsed: string;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

/**
 * Decent, modern, executive confirmation modal for ending the interview early.
 * Cohesive dark-mode styling matching the Zoom interview experience.
 */
export default function EndInterviewModal({
  answeredCount,
  totalCount,
  elapsed,
  onConfirm,
  onCancel,
}: EndInterviewModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const remainingCount = Math.max(0, totalCount - answeredCount);

  const handleConfirm = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onConfirm();
    } catch (err) {
      console.error('Error ending interview:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-200 pointer-events-auto select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onCancel();
      }}
    >
      <div className="relative bg-[#0F172A] border border-white/15 rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-[0_25px_60px_rgba(0,0,0,0.85)] text-white pointer-events-auto">
        {/* Close Button */}
        <button
          type="button"
          onClick={onCancel}
          disabled={isSubmitting}
          className="absolute top-5 right-5 text-white/50 hover:text-white p-1.5 rounded-full hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-40"
          title="Cancel and continue"
          aria-label="Close modal"
        >
          <X size={18} />
        </button>

        {/* Warning Icon Badge */}
        <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center mb-4 text-amber-400">
          <AlertTriangle size={22} />
        </div>

        {/* Title & Description */}
        <h2 className="font-display text-2xl font-bold tracking-tight text-white">
          End Interview Early?
        </h2>
        <p className="text-sm text-white/70 mt-2 leading-relaxed">
          You have answered <span className="text-white font-semibold">{answeredCount} of {totalCount}</span> questions. Ending now will submit your current answers for recruiter evaluation.
        </p>

        {/* Cohesive Stats Grid */}
        <div className="grid grid-cols-3 gap-2.5 my-6">
          <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 text-center">
            <p className="text-[11px] font-semibold text-white/50 uppercase tracking-wider">Elapsed</p>
            <p className="font-mono text-lg sm:text-xl font-bold text-white mt-1 tabular-nums">{elapsed}</p>
          </div>
          <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 text-center">
            <p className="text-[11px] font-semibold text-emerald-400/80 uppercase tracking-wider">Answered</p>
            <p className="font-mono text-lg sm:text-xl font-bold text-emerald-400 mt-1 tabular-nums">{answeredCount} / {totalCount}</p>
          </div>
          <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 text-center">
            <p className="text-[11px] font-semibold text-amber-400/80 uppercase tracking-wider">Remaining</p>
            <p className="font-mono text-lg sm:text-xl font-bold text-amber-400 mt-1 tabular-nums">{remainingCount}</p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-3">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={(e) => {
              e.stopPropagation();
              onCancel();
            }}
            className="flex-1 h-12 rounded-xl bg-white/10 hover:bg-white/15 active:scale-95 text-white text-sm font-semibold border border-white/15 transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center"
          >
            Continue Interview
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={(e) => {
              e.stopPropagation();
              handleConfirm();
            }}
            className="flex-1 h-12 rounded-xl bg-rose-600 hover:bg-rose-500 active:scale-95 text-white text-sm font-semibold shadow-lg shadow-rose-950/40 transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                <span>Ending...</span>
              </>
            ) : (
              <>
                <CheckCircle2 size={16} />
                <span>End & Submit</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
