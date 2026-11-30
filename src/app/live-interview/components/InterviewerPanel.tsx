'use client';
import React, { useState } from 'react';
import InterviewAvatarStage from './InterviewAvatarStage';
import { VoiceState } from './LiveInterviewScreen';

interface InterviewerPanelProps {
  voiceState: VoiceState;
  company?: string | null;
  /** What the interviewer is currently saying, shown under the name */
  caption?: string;
  pip?: boolean;
}

const stateLabels: Record<VoiceState, string> = {
  idle: 'Waiting for your response',
  listening: 'Listening...',
  processing: 'Processing your response',
  interviewer_speaking: 'Speaking...',
  candidate_speaking: 'You are speaking',
  thinking: 'Thinking...',
  error: 'Connection error',
  reconnecting: 'Reconnecting...',
  completed: 'Interview completed',
  generating: 'Preparing...',
};

const stateColors: Record<VoiceState, string> = {
  idle: 'border-slate-600',
  listening: 'border-danger',
  processing: 'border-primary',
  interviewer_speaking: 'border-emerald-500',
  candidate_speaking: 'border-danger',
  thinking: 'border-amber-500',
  error: 'border-danger',
  reconnecting: 'border-amber-500',
  completed: 'border-emerald-500',
  generating: 'border-primary',
};

const ringColors: Record<VoiceState, string> = {
  idle: '',
  listening: 'recording-ring',
  processing: '',
  interviewer_speaking: 'pulse-dot',
  candidate_speaking: 'recording-ring',
  thinking: '',
  error: '',
  reconnecting: '',
  completed: '',
  generating: '',
};

const dotColors = (v: VoiceState) =>
  v === 'listening' || v === 'candidate_speaking' || v === 'error' ? 'bg-[#FF5A4E]'
    : v === 'interviewer_speaking' || v === 'completed' ? 'bg-[#12B76A]'
    : v === 'reconnecting' || v === 'thinking' ? 'bg-[#FFB020]'
    : v === 'idle' ? 'bg-[#9AA0B4]' : 'bg-[#2B4BFF]';

export default function InterviewerPanel({ voiceState, company, caption, pip }: InterviewerPanelProps) {
  const isActive = voiceState === 'interviewer_speaking' || voiceState === 'listening';
  const isCandidate = voiceState === 'listening' || voiceState === 'candidate_speaking';
  const companyLabel = company?.trim() || 'AI Interview';
  // undefined = still loading, null = unavailable (keep the illustrated mark)
  const [avatarName, setAvatarName] = useState<string | null | undefined>(undefined);
  const hasAvatar = typeof avatarName === 'string';

  if (pip) {
    return (
      <div className={`relative w-full h-full rounded-2xl overflow-hidden bg-[#101423] border transition-all duration-300 shadow-2xl ${
        voiceState === 'interviewer_speaking'
          ? 'border-emerald-400 ring-2 ring-emerald-400/40 shadow-[0_0_20px_rgba(52,211,153,0.3)]'
          : 'border-white/20'
      }`}>
        {/* Avatar stage */}
        <div className="absolute inset-0 w-full h-full">
          <InterviewAvatarStage voiceState={voiceState} onReady={setAvatarName} className="w-full h-full object-cover" />
        </div>

        {/* Fallback portrait */}
        {!hasAvatar && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-b from-[#1E293B] to-[#0F172A]">
            <div className="relative w-16 h-16 rounded-full bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center shadow-lg border-2 border-white/20">
              <span className="font-display text-xl font-extrabold text-white">AI</span>
            </div>
          </div>
        )}

        {/* Top-left Live / Status badge */}
        <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1.5 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-full text-[11px] font-bold text-white border border-white/15 shadow-sm">
          <span className={`w-2 h-2 rounded-full ${dotColors(voiceState)} ${voiceState === 'interviewer_speaking' ? 'animate-ping' : ''}`} />
          <span>{stateLabels[voiceState]}</span>
        </div>

        {/* Waveform indicator when speaking */}
        {voiceState === 'interviewer_speaking' && (
          <div className="absolute bottom-2.5 right-2.5 z-10 flex items-center gap-1 bg-black/60 backdrop-blur-md px-2 py-1 rounded-full border border-white/10" aria-hidden="true">
            <span className="w-1 h-3 bg-emerald-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
            <span className="w-1 h-4 bg-emerald-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
            <span className="w-1 h-2 bg-emerald-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
          </div>
        )}

        {/* Live caption overlay on PiP */}
        {caption && (
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-3 py-2 pt-6 z-10">
            <p className="text-[11px] sm:text-xs text-white/95 line-clamp-2 leading-snug drop-shadow font-medium">
              {caption}
            </p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative h-full rounded-[36px] bg-[#12131A] text-white p-3.5 flex flex-col gap-3">
      {/* The interviewer */}
      <div
        className={`relative flex-1 min-h-0 rounded-[26px] overflow-hidden bg-[#1F38C9] transition-shadow duration-300 ${
          voiceState === 'interviewer_speaking' ? 'shadow-[0_0_0_4px_#C8F3DC]' : ''
        }`}
      >
        <InterviewAvatarStage voiceState={voiceState} onReady={setAvatarName} />

        {/* Illustrated mark while the portrait loads, or if it cannot run on this device */}
        {!hasAvatar && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
            <span aria-hidden="true" className="absolute -right-16 -top-16 w-52 h-52 rounded-full border-[26px] border-white/10" />
            <div className="relative w-[116px] h-[116px] flex items-center justify-center">
              <span
                aria-hidden="true"
                className={`absolute inset-0 rounded-full border-[3px] border-dashed border-white/45 ${isActive || avatarName === undefined ? 'slow-spin' : ''}`}
              />
              <div className="relative w-[84px] h-[84px] rounded-full bg-white flex items-center justify-center">
                <span className="font-display text-[30px] font-800 tracking-[-0.03em] text-[#2B4BFF] select-none">AI</span>
              </div>
            </div>
            <p className="font-display text-[20px] leading-tight font-800 tracking-[-0.02em] text-white">AI Technical Interviewer</p>
          </div>
        )}

        {/* Status (the flip button sits at the top right) */}
        <div className="absolute top-3 left-3 flex items-center gap-2">
          <span className="inline-flex items-center gap-2 h-9 pl-2.5 pr-3.5 rounded-full bg-white text-[#12131A] text-[12px] font-700 whitespace-nowrap shadow-[0_6px_16px_rgb(18_19_26/0.18)]">
            <span className={`w-2 h-2 rounded-full ${dotColors(voiceState)} ${isActive ? 'pulse-dot' : ''}`} />
            {stateLabels[voiceState]}
          </span>
          {hasAvatar && (
            <span className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-[#12131A] text-white text-[11.5px] font-700">
              <span className="w-1.5 h-1.5 rounded-full bg-[#FF5A4E] pulse-dot" />
              Live
            </span>
          )}
        </div>

        {/* Name plate, with what the interviewer is saying */}
        <div className="absolute left-3 right-3 bottom-3 rounded-[22px] bg-white px-5 py-3.5 shadow-[0_10px_24px_rgb(18_19_26/0.2)]">
          <div className="flex items-baseline gap-2 flex-wrap">
            <p className="font-display text-[19px] leading-tight font-800 tracking-[-0.02em] text-[#12131A]">{hasAvatar ? avatarName : 'AI Interviewer'}</p>
            <p className="text-[12px] text-[#4A4D5C] leading-tight">AI Technical Interviewer · {companyLabel}</p>
          </div>
          {caption && (
            <p className="mt-1.5 text-[14px] leading-snug font-500 text-[#12131A] line-clamp-3">{caption}</p>
          )}
        </div>
      </div>

      {/* Waveform: live while the interviewer is speaking, resting otherwise */}
      <div className="flex items-center gap-3 px-2.5 pb-1.5 h-11 shrink-0">
        <span className="text-[12px] font-700 text-white/85 whitespace-nowrap">{hasAvatar ? avatarName : 'Interviewer'}</span>
        <div className="flex-1 flex items-center justify-between h-9 overflow-hidden" aria-hidden="true">
          {Array.from({ length: 30 }).map((_, i) => {
            const live = voiceState === 'interviewer_speaking';
            return (
              <span
                key={`wave-${i}`}
                className={`w-[4px] rounded-full ${live ? 'waveform-bar' : ''} ${i % 6 === 2 ? 'bg-[#FFD23F]' : 'bg-white'}`}
                style={{
                  height: live ? `${12 + (i % 5) * 6}px` : `${5 + ((i * 7) % 4) * 3}px`,
                  opacity: live ? 1 : 0.5,
                  animationDelay: `${i * 0.06}s`,
                }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
