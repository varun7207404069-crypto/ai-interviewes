'use client';
import React from 'react';
import { Mic, MicOff, Send, RotateCcw, MessageSquare, AlignLeft } from 'lucide-react';
import { VoiceState, InputMode } from './LiveInterviewScreen';

interface VoiceControlsProps {
  voiceState: VoiceState;
  inputMode: InputMode;
  textAnswer: string;
  onTextChange: (v: string) => void;
  onStartRecording: () => void;
  onStopRecording: () => void;
  onSubmitAnswer: () => void;
  onReplayQuestion: () => void;
  onToggleMode: () => void;
  onToggleTranscript: () => void;
  transcriptVisible: boolean;
}

export default function VoiceControls({
  voiceState, inputMode, textAnswer, onTextChange,
  onStartRecording, onStopRecording, onSubmitAnswer,
  onReplayQuestion, onToggleMode, onToggleTranscript, transcriptVisible
}: VoiceControlsProps) {
  const isListening = voiceState === 'listening';
  const isProcessing = voiceState === 'processing';
  const isInterviewerSpeaking = voiceState === 'interviewer_speaking';
  const isPreparing = voiceState === 'generating';
  const canInteract = voiceState === 'idle' || voiceState === 'listening';
  const controlsLocked = isInterviewerSpeaking || isProcessing || isPreparing;

  const pill = 'h-11 px-3 sm:px-4 rounded-full flex items-center gap-2 text-[13px] font-700 transition-all duration-200 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed';

  return (
    <div className="tile tile-ink shrink-0 rounded-[36px] bg-[#12131A] text-white px-3.5 sm:px-5 lg:px-7 py-5">
      {/* Text input area */}
      {inputMode === 'text' && (
        <div className="mb-4">
          <textarea
            value={textAnswer}
            onChange={(e) => onTextChange(e.target.value)}
            placeholder="Type your answer here..."
            rows={3}
            className="w-full bg-white/10 border-0 rounded-[20px] px-5 py-4 text-[14.5px] text-white placeholder:text-white/45 resize-none focus:outline-none focus:ring-2 focus:ring-[#FFD23F] transition-colors"
            aria-label="Type your answer"
          />
          <p className="text-[11px] text-white/50 mt-1 text-right tabular-nums">
            {textAnswer.length} characters
          </p>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Replay */}
          <button
            onClick={onReplayQuestion}
            disabled={isListening || isProcessing || isPreparing}
            className={`${pill} bg-white/10 text-white hover:bg-white/20`}
            title="Replay question"
            aria-label="Replay question"
          >
            <RotateCcw size={15} />
            <span className="hidden sm:inline">Replay</span>
          </button>

          {/* Mode toggle */}
          <button
            onClick={onToggleMode}
            className={`${pill} bg-white/10 text-white hover:bg-white/20`}
            aria-label={`Switch to ${inputMode === 'voice' ? 'text' : 'voice'} mode`}
          >
            {inputMode === 'voice' ? <MessageSquare size={15} /> : <Mic size={15} />}
            <span className="hidden sm:inline">{inputMode === 'voice' ? 'Text' : 'Voice'}</span>
          </button>
        </div>

        {/* Main mic button */}
        {inputMode === 'voice' && (
          <button
            onClick={isListening ? onStopRecording : onStartRecording}
            disabled={controlsLocked}
            className={[
              'w-[60px] h-[60px] sm:w-[72px] sm:h-[72px] -my-1 rounded-full flex items-center justify-center shrink-0 transition-all duration-200 active:scale-95',
              isListening
                ? 'bg-[#FF5A4E] recording-ring text-white'
                : isProcessing
                ? 'bg-white/15 text-white cursor-wait'
                : isInterviewerSpeaking || isPreparing
                ? 'bg-white/10 text-white/40 cursor-not-allowed' : 'bg-[#FFD23F] text-[#12131A] hover:scale-105',
            ].join(' ')}
            aria-label={isListening ? 'Stop recording' : 'Start recording'}
            aria-pressed={isListening}
          >
            {isListening ? <MicOff size={28} /> : <Mic size={28} />}
          </button>
        )}

        <div className="flex items-center gap-2">
          {/* Transcript toggle */}
          <button
            onClick={onToggleTranscript}
            className={`${pill} ${transcriptVisible ? 'bg-white text-[#12131A]' : 'bg-white/10 text-white hover:bg-white/20'}`}
            aria-label="Toggle transcript"
            aria-pressed={transcriptVisible}
          >
            <AlignLeft size={15} />
            <span className="hidden sm:inline">Transcript</span>
          </button>

          {/* Submit */}
          <button
            onClick={onSubmitAnswer}
            disabled={
              isInterviewerSpeaking ||
              isProcessing ||
              (!isListening && !textAnswer.trim())
            }
            className={`${pill} sm:px-5 bg-[#2B4BFF] text-white hover:bg-[#1F3DE6]`}
            aria-label="Submit answer"
          >
            <Send size={15} />
            <span>Submit</span>
          </button>
        </div>
      </div>

      {/* State hint */}
      <p className="text-center mt-3 text-[12px] text-white/60 min-h-[18px]">
        {isListening && 'Recording. Press stop or Submit when you are done.'}
        {isProcessing && 'Processing your response...'}
        {isInterviewerSpeaking && 'Please wait while the interviewer is speaking'}
        {voiceState === 'idle' && inputMode === 'voice' && 'Press the microphone to start recording your answer'}
        {voiceState === 'idle' && inputMode === 'text' && 'Type your answer above and press Submit'}
      </p>
    </div>
  );
}
