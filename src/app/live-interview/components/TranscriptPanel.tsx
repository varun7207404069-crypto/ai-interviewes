'use client';
import React, { useEffect, useRef } from 'react';
import { X, AlignLeft } from 'lucide-react';

interface TranscriptEntry {
  id: string;
  speaker: 'interviewer' | 'candidate';
  text: string;
  timestamp: string;
}

interface TranscriptPanelProps {
  transcript: TranscriptEntry[];
  onClose: () => void;
}

export default function TranscriptPanel({ transcript, onClose }: TranscriptPanelProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript]);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-5 pt-4 pb-3 shrink-0">
        <div className="flex items-center gap-2 font-display text-[16px] font-800 tracking-[-0.01em] text-foreground">
          <AlignLeft size={16} />
          Transcript
        </div>
        <button
          onClick={onClose}
          className="w-8 h-8 rounded-full flex items-center justify-center bg-muted text-ink-2 hover:bg-border transition-colors"
          aria-label="Close transcript"
        >
          <X size={15} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 pb-5 space-y-4">
        {transcript.length === 0 && (
          <p className="text-[13px] text-muted-foreground pt-6 text-center">Everything said in the interview appears here.</p>
        )}
        {transcript.map((entry) => (
          <div key={entry.id} className={`flex flex-col gap-1 ${entry.speaker === 'candidate' ? 'items-end' : 'items-start'}`}>
            <div className="flex items-center gap-2">
              <span className={`text-[11px] font-700 ${entry.speaker === 'interviewer' ? 'text-foreground' : 'text-primary'}`}>
                {entry.speaker === 'interviewer' ? 'AI Interviewer' : 'You'}
              </span>
              <span className="text-[10.5px] text-muted-foreground tabular-nums">{entry.timestamp}</span>
            </div>
            <div className={`max-w-[92%] px-4 py-2.5 text-[13px] leading-relaxed ${
              entry.speaker === 'interviewer'
                ? 'bg-muted text-foreground rounded-[18px] rounded-tl-[6px]'
                : 'bg-[#2B4BFF] text-white rounded-[18px] rounded-tr-[6px]'
            }`}>
              {entry.text}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
