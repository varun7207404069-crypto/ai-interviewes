'use client';
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import Link from 'next/link';
import InterviewHeader from './InterviewHeader';
import InterviewerPanel from './InterviewerPanel';
import CandidateSelfView from './CandidateSelfView';
import QuestionDisplay from './QuestionDisplay';
import VoiceControls from './VoiceControls';
import TranscriptPanel from './TranscriptPanel';
import InterviewProgressBar from './InterviewProgressBar';
import EndInterviewModal from './EndInterviewModal';
import { toast } from 'sonner';
import {
  RotateCcw,
  X,
  Mic,
  MicOff,
  AlignLeft,
  Maximize2,
  Minimize2,
  Clock,
  Wifi,
  ShieldAlert,
  AlertTriangle,
  ArrowRight,
  HelpCircle,
  Keyboard,
  Send,
} from 'lucide-react';
import { interviewService, candidateService, questionService, responseService, interviewResultsService } from '@/lib/services/interviewService';
import { createClient } from '@/lib/supabase/client';
import { speechToTextGroq } from '@/lib/ai/groqClient';
import { speakWithElevenLabs, getInterviewerVoice, stopCurrentSpeech } from '@/lib/ai/elevenLabsTTS';
import { trackEvent } from '@/lib/analytics';
import { csrfHeaders } from '@/lib/api/apiClient';
import ProctoringEngine, { type ProctoringEvent, type ProctoringInsights, type CriticalViolation, computeInsights } from '@/components/ProctoringEngine';
import { proctoringService } from '@/lib/services/proctoringService';
import {
  loadInterviewSessionConfig,
  clearInterviewSessionConfig,
  questionTargetForDuration,
  type InterviewSessionConfig,
} from '@/lib/interview/sessionConfig';
export type VoiceState =
  | 'idle' | 'listening' | 'processing' | 'interviewer_speaking' | 'candidate_speaking' | 'thinking' | 'error' | 'reconnecting' | 'completed' | 'generating';

export type InputMode = 'voice' | 'text';

interface LiveQuestion {
  id: string;
  dbId?: string;
  number: number;
  text: string;
  category: string;
  difficulty: string;
  technology?: string;
}

interface TranscriptLine {
  id: string;
  speaker: 'interviewer' | 'candidate';
  text: string;
  timestamp: string;
}

// Q&A pair for NLP context tracking
interface QAPair {
  question: string;
  answer: string;
  category: string;
  technology?: string;
}

// Resume context extracted from candidate profile
interface ResumeContext {
  candidateName: string;
  role: string;
  skills?: string[];
  experience?: string;
  resumeText?: string;
}

export default function LiveInterviewScreen() {
  const [sessionConfig, setSessionConfig] = useState<InterviewSessionConfig | null>(null);
  const [candidateName, setCandidateName] = useState('Candidate');
  const [initError, setInitError] = useState<string | null>(null);
  const [queueWaiting, setQueueWaiting] = useState(false);
  const [queuePosition, setQueuePosition] = useState<number | null>(null);
  /** Updated from admit/status `max_wait_seconds` (default matches config 600s). */
  const [queueWaitMinutes, setQueueWaitMinutes] = useState(10);
  const [existingSession, setExistingSession] = useState<{
    interviewId: string | null;
    idempotencyKey: string;
  } | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);
  const seatReleasedRef = useRef(false);
  const activeInterviewIdRef = useRef<string | null>(null);
  const heartbeatFailRef = useRef(0);

  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [voiceState, setVoiceState] = useState<VoiceState>('generating');
  // Centre floating question card visibility & state
  const [showQuestionCard, setShowQuestionCard] = useState(true);
  const [isQuestionMinimized, setIsQuestionMinimized] = useState(false);
  const [inputMode, setInputMode] = useState<InputMode>('voice');
  const [sideDrawer, setSideDrawer] = useState<'transcript' | 'coverage' | null>(null);
  const [showCaptions, setShowCaptions] = useState(true);
  const [isInterviewerCollapsed, setIsInterviewerCollapsed] = useState(false);
  const [transcriptVisible, setTranscriptVisible] = useState(true);
  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);
  const [textAnswer, setTextAnswer] = useState('');
  const [showTextInput, setShowTextInput] = useState(false);
  const [liveTranscriptPreview, setLiveTranscriptPreview] = useState('');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [showEndModal, setShowEndModal] = useState(false);
  const [answeredQuestions, setAnsweredQuestions] = useState<string[]>([]);
  const [isCompleted, setIsCompleted] = useState(false);
  const [malpracticeTermination, setMalpracticeTermination] = useState<{
    violationType: string;
    title: string;
    reason: string;
    timestamp: string;
  } | null>(null);
  const [activeInterviewId, setActiveInterviewId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<LiveQuestion[]>([]);
  const [questionsReady, setQuestionsReady] = useState(false);
  const [displayPhase, setDisplayPhase] = useState<'loading' | 'greeting' | 'question'>('loading');
  const [submittedResponses, setSubmittedResponses] = useState<Map<string, string>>(new Map());

  // NLP context tracking
  const [qaHistory, setQaHistory] = useState<QAPair[]>([]);
  const sessionRole = sessionConfig?.role?.trim() || 'General Interview';
  const sessionCompany = sessionConfig?.company?.trim() || 'Unknown';
  const sessionDurationMinutes = sessionConfig?.durationMinutes ?? 60;
  const sessionQuestionTarget =
    sessionConfig?.questionTarget ?? questionTargetForDuration(sessionDurationMinutes);

  const [resumeContext, setResumeContext] = useState<ResumeContext>({
    candidateName: 'Candidate',
    role: 'General Interview',
    skills: [],
    experience: undefined,
  });
  // Keep resume role in sync with session when available (updated after mount)
  const effectiveResumeContext = useMemo(
    () => ({
      ...resumeContext,
      candidateName,
      role: sessionRole,
      skills: sessionConfig?.subjectName
        ? [sessionConfig.subjectName, ...(resumeContext.skills ?? []).slice(0, 4)]
        : resumeContext.skills,
    }),
    [resumeContext, candidateName, sessionRole, sessionConfig?.subjectName]
  );
  const [askedTopics, setAskedTopics] = useState<string[]>([]);
  const [isGeneratingQuestion, setIsGeneratingQuestion] = useState(false);
  const [proctoringEvents, setProctoringEvents] = useState<ProctoringEvent[]>([]);
  const [proctoringInsights, setProctoringInsights] = useState<ProctoringInsights>({
    events: [], tabSwitchCount: 0, fullscreenExitCount: 0, faceNotDetectedSeconds: 0,
    audioAnomalies: 0, overallRiskScore: 0, riskLevel: 'clean', summary: 'No suspicious activity detected.',
  });

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const introDoneRef = useRef(false);
  const spokenQuestionKeyRef = useRef<string | null>(null);
  const speakGenerationRef = useRef(0);
  const proctoringEventsRef = useRef<ProctoringEvent[]>([]);
  const proctoringFlushedRef = useRef(false);

  const flushProctoring = useCallback(async (interviewId: string | null) => {
    if (proctoringFlushedRef.current) return;
    const events = proctoringEventsRef.current;
    if (!events.length || !interviewId) return;
    proctoringFlushedRef.current = true;
    const result = await proctoringService.flushEvents(events, {
      sessionId: interviewId,
      interviewId,
    });
    if (result.error) {
      proctoringFlushedRef.current = false;
      console.warn('Proctoring flush skipped:', result.error);
    }
  }, []);

  const greetingText = useMemo(
    () =>
      `Hello, welcome to your technical interview for the ${sessionRole} position at ${sessionCompany}. ` +
      `I'm your AI interviewer today. We'll cover technical and behavioral topics. Let's begin.`,
    [sessionRole, sessionCompany]
  );

  // MediaRecorder & Web Speech fallback refs for real voice capture
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const speechRecognitionRef = useRef<any>(null);
  const liveFinalSpeechRef = useRef<string>('');
  const liveInterimSpeechRef = useRef<string>('');

  // Speech synthesis ref
  const speechSynthRef = useRef<SpeechSynthesisUtterance | null>(null);

  // Stable interviewer voice for this session — random male/female from ElevenLabs pool
  // Empty deps: pick once on mount so the same voice is used for the whole interview
  // The on-screen interviewer is a woman, so the voice is picked from the female set
  const interviewerVoice = useMemo(() => ({ gender: 'female' as const, index: getInterviewerVoice().index }), []);

  // Only use loaded questions — never swap mock → DB mid-speech
  const liveQuestions = questions;

  const currentQuestion = liveQuestions[currentQuestionIndex];

  const appendTranscript = useCallback((speaker: 'interviewer' | 'candidate', text: string) => {
    const normalized = text.trim();
    setTranscript((prev) => {
      // Avoid duplicate interviewer lines (e.g. Strict Mode remount / question reload)
      if (
        speaker === 'interviewer' &&
        prev.some((e) => e.speaker === 'interviewer' && e.text.trim() === normalized)
      ) {
        return prev;
      }
      return [
        ...prev,
        {
          id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          speaker,
          text,
          timestamp: new Date().toLocaleTimeString('en-US', {
            hour12: false,
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        },
      ];
    });
  }, []);

  // Speak text using ElevenLabs (Indian English accent) with Web Speech fallback
  const speakTextAsync = useCallback((text: string) => {
    return new Promise<void>((resolve) => {
      if (typeof window === 'undefined') {
        setTimeout(resolve, 3000);
        return;
      }

      speakWithElevenLabs(text, {
        voiceGender: interviewerVoice.gender,
        voiceIndex: interviewerVoice.index,
        onStart: () => setVoiceState('interviewer_speaking'),
        onEnd: () => resolve(),
        onError: () => resolve(),
      });
    });
  }, [interviewerVoice.gender, interviewerVoice.index]);

  const speakText = useCallback((text: string, onEnd?: () => void) => {
    speakTextAsync(text).then(() => {
      setVoiceState('idle');
      onEnd?.();
    });
  }, [speakTextAsync]);

  // Generate next contextual question using NLP API
  const generateContextualQuestion = useCallback(async (
    currentQAPairs: QAPair[],
    nextQuestionNumber: number,
    currentAskedTopics: string[]
  ): Promise<LiveQuestion | null> => {
    try {
      setIsGeneratingQuestion(true);
      setVoiceState('generating');

      const response = await fetch('/api/ai/contextual-questions', {
        method: 'POST',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          resumeContext: effectiveResumeContext,
          previousQA: currentQAPairs,
          questionNumber: nextQuestionNumber,
          totalQuestions: liveQuestions.length,
          askedTopics: currentAskedTopics,
        }),
      });

      if (!response.ok) {
        console.warn('Contextual question API unavailable:', response.status);
        return null;
      }

      const generated = await response.json();

      if (!generated?.question) return null;

      // Persist generated question so responses can be saved + evaluated
      const dbQuestion = await questionService.create({
        text: generated.question,
        category: generated.category || 'Technical',
        difficulty: generated.difficulty || 'Medium',
        technology: generated.technology || sessionConfig?.subjectName || null,
        is_active: true,
      });

      return {
        id: `q-ctx-${nextQuestionNumber}-${Date.now()}`,
        dbId: dbQuestion?.id,
        number: nextQuestionNumber,
        text: generated.question,
        category: generated.category || 'Technical',
        difficulty: generated.difficulty || 'Medium',
        technology: generated.technology || undefined,
      };
    } catch (err) {
      console.error('Failed to generate contextual question:', err);
      return null;
    } finally {
      setIsGeneratingQuestion(false);
    }
  }, [effectiveResumeContext, liveQuestions.length, sessionConfig?.subjectName]);

  const releaseSeat = useCallback((interviewId?: string | null) => {
    const key = idempotencyKeyRef.current;
    if (!key || seatReleasedRef.current) return;
    seatReleasedRef.current = true;
    void fetch('/api/interviews/admission/leave', {
      method: 'POST',
      headers: csrfHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        idempotency_key: key,
        interview_id: interviewId || null,
      }),
      keepalive: true,
    }).catch(() => {});
  }, []);

  const stopSpeechRecognition = () => {
    if (speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.onresult = null;
        speechRecognitionRef.current.onerror = null;
        speechRecognitionRef.current.onend = null;
        speechRecognitionRef.current.stop();
      } catch {}
      speechRecognitionRef.current = null;
    }
  };

  const stopMicStream = () => {
    stopSpeechRecognition();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const cleanupAndNavigate = (targetPath: string) => {
    try {
      stopCurrentSpeech();
      stopMicStream();
      if (timerRef.current) clearInterval(timerRef.current);
      releaseSeat(activeInterviewIdRef.current);
      clearInterviewSessionConfig();
      if (typeof window !== 'undefined') {
        const s = (window as any).__candidateVideoStream;
        if (s) {
          s.getTracks().forEach((t: MediaStreamTrack) => t.stop());
          (window as any).__candidateVideoStream = null;
          (window as any).__candidateVideoElement = null;
        }
        window.location.assign(targetPath);
      }
    } catch {
      if (typeof window !== 'undefined') {
        window.location.assign(targetPath);
      }
    }
  };

  const continueAfterAdmit = async (
    config: InterviewSessionConfig,
    interviewId: string,
    displayName: string
  ) => {
    const durationMinutes = config.durationMinutes ?? 60;
    const questionTarget =
      config.questionTarget ?? questionTargetForDuration(durationMinutes);
    const subjectName = config.subjectName?.toLowerCase();
    const role = config.role?.trim() || 'General Interview';
    const company = config.company?.trim() || 'Unknown';

    setActiveInterviewId(interviewId);
    activeInterviewIdRef.current = interviewId;
    setQueueWaiting(false);

    const dbQuestions = await questionService.getActive();
    let mapped: LiveQuestion[] = [];

    if (dbQuestions.length > 0) {
      let filtered = dbQuestions;
      if (subjectName) {
        const bySubject = dbQuestions.filter((q) => {
          const tech = (q.technology || '').toLowerCase();
          const text = (q.text || '').toLowerCase();
          const cat = (q.category || '').toLowerCase();
          return (
            tech.includes(subjectName) ||
            text.includes(subjectName) ||
            cat.includes(subjectName) ||
            tech.includes(config.subjectId || '')
          );
        });
        if (bySubject.length > 0) filtered = bySubject;
      }
      mapped = filtered.slice(0, questionTarget).map((q, i) => ({
        id: `q-live-${i + 1}`,
        dbId: q.id,
        number: i + 1,
        text: q.text,
        category: q.category,
        difficulty: q.difficulty,
        technology: q.technology || undefined,
      }));
    }

    if (mapped.length === 0) {
      try {
        const genRes = await fetch('/api/ai/contextual-questions', {
          method: 'POST',
          headers: csrfHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            resumeContext: {
              candidateName: displayName,
              role,
              skills: config.subjectName ? [config.subjectName] : [],
            },
            previousQA: [],
            questionNumber: 1,
            totalQuestions: questionTarget,
            askedTopics: [],
          }),
        });
        if (genRes.ok) {
          const generated = await genRes.json();
          if (generated?.question) {
            mapped = [{
              id: 'q-live-1',
              number: 1,
              text: generated.question,
              category: generated.category || 'Technical',
              difficulty: generated.difficulty || 'Medium',
              technology: generated.technology || config.subjectName || undefined,
            }];
          }
        }
      } catch (genErr) {
        console.warn('AI opener generation failed:', genErr);
      }
    }

    if (mapped.length === 0) {
      releaseSeat(interviewId);
      setInitError('No interview questions available. Add questions to the bank or try again when AI generation is available.');
      setQuestions([]);
      return;
    }

    setQuestions(mapped);

    trackEvent('interview_start', {
      interview_id: interviewId,
      role,
      company,
      interview_type: 'technical',
      user_role: 'candidate',
      duration_minutes: durationMinutes,
      subject: config.subjectName,
    });

    setQuestionsReady(true);
  };

  const initializeInterview = async () => {
    try {
      const config = loadInterviewSessionConfig();
      setSessionConfig(config);
      setInitError(null);
      setQueueWaiting(false);

      if (!config) {
        setInitError('No interview setup found. Choose a duration and subject from Interview Setup before starting.');
        setQuestions([]);
        return;
      }

      idempotencyKeyRef.current = config.idempotencyKey;
      seatReleasedRef.current = false;

      const durationMinutes = config.durationMinutes ?? 60;
      const questionTarget =
        config.questionTarget ?? questionTargetForDuration(durationMinutes);
      const role = config.role?.trim() || 'General Interview';
      const company = config.company?.trim() || 'Unknown';

      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setInitError('Please sign in to start an interview.');
        return;
      }

      const displayName =
        user.user_metadata?.full_name?.trim() ||
        user.email?.split('@')[0] ||
        'Candidate';
      setCandidateName(displayName);
      setResumeContext((prev) => ({
        ...prev,
        candidateName: displayName,
        role,
        skills: config.subjectName ? [config.subjectName] : [],
      }));

      let candidateId: string | null = null;
      let candidate = await candidateService.getByUserId(user.id);
      if (!candidate) {
        candidate = await candidateService.upsert({
          name: displayName,
          email: user.email || `${user.id}@interview.local`,
          role,
          user_id: user.id,
        });
      } else if (candidate.name) {
        setCandidateName(candidate.name);
        setResumeContext((prev) => ({ ...prev, candidateName: candidate!.name }));
      }
      candidateId = candidate?.id || null;

      const admitRes = await fetch('/api/interviews/admit', {
        method: 'POST',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          idempotency_key: config.idempotencyKey,
          duration_minutes: durationMinutes,
          role,
          company,
          subject_name: config.subjectName,
          subject_id: config.subjectId,
          candidate_id: candidateId,
          question_count: questionTarget,
          scheduled_interview_id: config.scheduledInterviewId,
          is_scheduled: Boolean(config.isScheduled || config.scheduledInterviewId),
        }),
      });
      const admit = await admitRes.json().catch(() => ({}));

      if (admit.status === 'quota_exhausted') {
        setInitError(
          `Not enough credits for this interview${
            admit.credits_required != null ? ` (${admit.credits_required} required)` : ''
          }. Top up or upgrade from Subscription.`
        );
        return;
      }
      if (admit.status === 'fair_use_exceeded') {
        const when = admit.resets_at
          ? new Date(admit.resets_at).toLocaleString()
          : 'the next reset';
        setInitError(
          `You have reached your ${admit.scope || 'daily'} interview limit (${admit.used}/${admit.limit}). Resets at ${when}.`
        );
        return;
      }
      if (admit.status === 'tenant_at_capacity') {
        setInitError(
          admit.error ||
            'Your organization has reached its concurrent interview limit. Please try again shortly.'
        );
        return;
      }
      if (admit.status === 'already_in_session') {
        setExistingSession({
          interviewId: admit.interview_id || null,
          idempotencyKey: admit.idempotency_key || config.idempotencyKey,
        });
        setInitError(null);
        return;
      }
      if (admit.status === 'queue_expired') {
        const mins =
          typeof admit.max_wait_seconds === 'number' && admit.max_wait_seconds > 0
            ? Math.max(1, Math.round(admit.max_wait_seconds / 60))
            : queueWaitMinutes;
        setInitError(
          admit.error || `The waitlist timed out after ${mins} minutes. Please try again.`
        );
        return;
      }
      if (admit.status === 'queued') {
        if (typeof admit.max_wait_seconds === 'number' && admit.max_wait_seconds > 0) {
          setQueueWaitMinutes(Math.max(1, Math.round(admit.max_wait_seconds / 60)));
        }
        setQueueWaiting(true);
        setQueuePosition(admit.position ?? null);
        return;
      }
      if (admit.status !== 'admitted' || !admit.interview_id) {
        setInitError(admit.error || 'Could not reserve an interview seat. Please try again.');
        return;
      }

      await continueAfterAdmit(config, admit.interview_id, displayName);
    } catch (err) {
      console.error('initializeInterview error:', err);
      setQuestions([]);
      setInitError('Could not start the interview. Please return to Interview Setup and try again.');
    }
  };

  // Initialize interview on mount; release seat on leave
  useEffect(() => {
    initializeInterview();
    const onUnload = () => releaseSeat(activeInterviewIdRef.current);
    window.addEventListener('pagehide', onUnload);
    return () => {
      window.removeEventListener('pagehide', onUnload);
      stopMicStream();
      releaseSeat(activeInterviewIdRef.current);
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount/unmount only
  }, []);

  // Waitlist heartbeat + promote poll
  useEffect(() => {
    if (!queueWaiting || !idempotencyKeyRef.current) return;
    let cancelled = false;

    const tick = async () => {
      const key = idempotencyKeyRef.current;
      if (!key || cancelled) return;
      try {
        await fetch('/api/interviews/admission/heartbeat', {
          method: 'POST',
          headers: csrfHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ idempotency_key: key }),
        });
        const statusRes = await fetch(
          `/api/interviews/admission/status?idempotency_key=${encodeURIComponent(key)}`
        );
        const status = await statusRes.json().catch(() => ({}));
        if (cancelled) return;
        if (status.status === 'queued') {
          setQueuePosition(status.position ?? null);
          return;
        }
        if (status.status === 'expired' || status.status === 'queue_expired') {
          const mins =
            typeof status.max_wait_seconds === 'number' && status.max_wait_seconds > 0
              ? Math.max(1, Math.round(status.max_wait_seconds / 60))
              : queueWaitMinutes;
          setQueueWaiting(false);
          setInitError(`The waitlist timed out after ${mins} minutes. Please try again.`);
          return;
        }
        if (typeof status.max_wait_seconds === 'number' && status.max_wait_seconds > 0) {
          setQueueWaitMinutes(Math.max(1, Math.round(status.max_wait_seconds / 60)));
        }
        if (status.status === 'admitted') {
          // Re-call admit to create interview row if needed, then continue
          const config = loadInterviewSessionConfig();
          if (!config) {
            setInitError('Session expired while waiting. Return to Interview Setup.');
            setQueueWaiting(false);
            return;
          }
          const admitRes = await fetch('/api/interviews/admit', {
            method: 'POST',
            headers: csrfHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
              idempotency_key: config.idempotencyKey,
              duration_minutes: config.durationMinutes,
              role: config.role,
              company: config.company,
              subject_name: config.subjectName,
              subject_id: config.subjectId,
              question_count: config.questionTarget,
              scheduled_interview_id: config.scheduledInterviewId,
              is_scheduled: Boolean(config.isScheduled || config.scheduledInterviewId),
            }),
          });
          const admit = await admitRes.json().catch(() => ({}));
          if (admit.status === 'admitted' && admit.interview_id) {
            const supabase = createClient();
            const { data: { user } } = await supabase.auth.getUser();
            const displayName =
              user?.user_metadata?.full_name?.trim() ||
              user?.email?.split('@')[0] ||
              candidateName;
            await continueAfterAdmit(config, admit.interview_id, displayName);
          } else if (admit.status === 'queued') {
            setQueuePosition(admit.position ?? null);
            if (admit.tenant_at_capacity || status.tenant_at_capacity) {
              setInitError(
                'Your organization is at its concurrent interview limit. You remain in queue and will start when a seat frees up.'
              );
            }
          } else if (admit.status === 'tenant_at_capacity') {
            setQueueWaiting(false);
            setInitError(
              admit.error ||
                'Your organization has reached its concurrent interview limit. Please try again shortly.'
            );
          } else if (admit.status === 'queue_expired') {
            const mins =
              typeof admit.max_wait_seconds === 'number' && admit.max_wait_seconds > 0
                ? Math.max(1, Math.round(admit.max_wait_seconds / 60))
                : queueWaitMinutes;
            setQueueWaiting(false);
            setInitError(
              admit.error || `The waitlist timed out after ${mins} minutes. Please try again.`
            );
          } else {
            setQueueWaiting(false);
            setInitError(admit.error || 'Seat became unavailable. Please try again.');
          }
        }
      } catch (err) {
        console.warn('queue poll failed:', err);
      }
    };

    void tick();
    const id = window.setInterval(tick, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [queueWaiting, candidateName, releaseSeat]);

  // Keep the live seat leased for the whole interview (stale TTL is 90s server-side).
  useEffect(() => {
    if (!questionsReady || isCompleted || queueWaiting || seatReleasedRef.current) return;
    if (!idempotencyKeyRef.current) return;
    let cancelled = false;
    heartbeatFailRef.current = 0;

    const beat = async () => {
      const key = idempotencyKeyRef.current;
      if (!key || cancelled || seatReleasedRef.current) return;
      try {
        const res = await fetch('/api/interviews/admission/heartbeat', {
          method: 'POST',
          headers: csrfHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ idempotency_key: key }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok || body.status === 'none') {
          heartbeatFailRef.current += 1;
        } else {
          heartbeatFailRef.current = 0;
        }
        // ~90s without a successful beat → seat likely reaped
        if (heartbeatFailRef.current >= 3) {
          toast.error('Interview seat lost (connection). Please restart from Interview Setup.');
          releaseSeat(activeInterviewIdRef.current);
          setInitError('Your interview seat expired because the connection dropped. Return to Interview Setup and start again.');
          setQuestionsReady(false);
        }
      } catch (err) {
        console.warn('live seat heartbeat failed:', err);
        heartbeatFailRef.current += 1;
        if (heartbeatFailRef.current >= 3) {
          toast.error('Interview seat lost (connection). Please restart from Interview Setup.');
          setInitError('Your interview seat expired because the connection dropped. Return to Interview Setup and start again.');
          setQuestionsReady(false);
        }
      }
    };

    void beat();
    const id = window.setInterval(beat, 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [questionsReady, isCompleted, queueWaiting, releaseSeat]);

  // Elapsed timer + hard stop at selected duration
  useEffect(() => {
    timerRef.current = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const timeUpTriggeredRef = useRef(false);

  useEffect(() => {
    if (isCompleted || !questionsReady || timeUpTriggeredRef.current) return;
    const limitSeconds = sessionDurationMinutes * 60;
    if (elapsedSeconds < limitSeconds) return;
    if (voiceState !== 'idle' && voiceState !== 'listening') return;

    timeUpTriggeredRef.current = true;
    toast.warning('Time is up — wrapping up the interview.');
    if (timerRef.current) clearInterval(timerRef.current);

    void (async () => {
      if (activeInterviewId) {
        await interviewService.update(activeInterviewId, {
          status: 'completed',
          completed_at: new Date().toISOString(),
          duration_minutes: sessionDurationMinutes,
          answered_count: answeredQuestions.length,
        });
        try {
          await fetch('/api/ai/evaluate', {
            method: 'POST',
            headers: csrfHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ interview_id: activeInterviewId }),
          });
        } catch {}
      }
      releaseSeat(activeInterviewId);
      clearInterviewSessionConfig();
      setIsCompleted(true);
      setVoiceState('completed');
    })();
  }, [
    elapsedSeconds,
    sessionDurationMinutes,
    isCompleted,
    questionsReady,
    voiceState,
    activeInterviewId,
    answeredQuestions.length,
    releaseSeat,
  ]);

  // Interview hierarchy: greeting (once) → ask current question → wait for candidate
  // Waits until questions are loaded so we never mock→DB swap mid-speech
  useEffect(() => {
    if (!questionsReady || !currentQuestion?.text || isCompleted) return;

    // Index-only key — identity changes from DB remaps must not re-ask
    const speakKey = String(currentQuestionIndex);
    if (spokenQuestionKeyRef.current === speakKey) return;

    const generation = ++speakGenerationRef.current;
    let cancelled = false;

    const run = async () => {
      setVoiceState('interviewer_speaking');

      // Step 1: greeting only at the very start — show in card, then speak, then transcript
      if (!introDoneRef.current && currentQuestionIndex === 0) {
        setDisplayPhase('greeting');
        await speakTextAsync(greetingText);
        if (cancelled || generation !== speakGenerationRef.current) return;
        introDoneRef.current = true;
        appendTranscript('interviewer', greetingText);
      }

      if (cancelled || generation !== speakGenerationRef.current) return;

      // Step 2: show + ask the current question, then wait for the candidate
      setDisplayPhase('question');
      await speakTextAsync(currentQuestion.text);
      if (cancelled || generation !== speakGenerationRef.current) return;

      appendTranscript('interviewer', currentQuestion.text);
      spokenQuestionKeyRef.current = speakKey;
      setVoiceState('idle');
    };

    run();

    return () => {
      cancelled = true;
      stopCurrentSpeech();
      // Do not clear spokenQuestionKeyRef — prevents Strict Mode remount from re-asking
      // completed questions. Incomplete asks retry because speakKey was never recorded.
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- speak only when question index advances after ready
  }, [questionsReady, currentQuestionIndex, currentQuestion?.text, isCompleted, greetingText, speakTextAsync, appendTranscript]);

  // When contextual generation replaces the next question text before we speak it,
  // allow the effect to pick up the new text (speakKey not yet recorded).
  // No extra logic needed — spokenQuestionKeyRef is set only after speech completes.

  // Real microphone recording start (MediaRecorder + Web Speech API fallback)
  const handleStartRecording = useCallback(async () => {
    if (voiceState !== 'idle') return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      audioChunksRef.current = [];
      liveFinalSpeechRef.current = '';
      liveInterimSpeechRef.current = '';
      setLiveTranscriptPreview('');

      // Start built-in browser Web Speech recognition in parallel so voice answers work
      // seamlessly even when Groq/OpenAI Whisper API keys are not configured.
      if (typeof window !== 'undefined') {
        const SpeechRecognitionCtor =
          (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (SpeechRecognitionCtor) {
          try {
            const recognition = new SpeechRecognitionCtor();
            recognition.continuous = true;
            recognition.interimResults = true;
            recognition.lang = 'en-US';
            recognition.onresult = (event: any) => {
              let finalText = '';
              let interimText = '';
              for (let i = 0; i < event.results.length; i++) {
                const res = event.results[i];
                const piece = res?.[0]?.transcript || '';
                if (res.isFinal) {
                  finalText += `${piece} `;
                } else {
                  interimText += `${piece} `;
                }
              }
              liveFinalSpeechRef.current = finalText.trim();
              liveInterimSpeechRef.current = interimText.trim();
              const combined = `${liveFinalSpeechRef.current} ${liveInterimSpeechRef.current}`.trim();
              setLiveTranscriptPreview(combined);
            };
            recognition.onerror = () => {
              // Silent: MediaRecorder or manual text mode remains available
            };
            recognition.start();
            speechRecognitionRef.current = recognition;
          } catch {
            speechRecognitionRef.current = null;
          }
        }
      }

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus' : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm' : 'audio/ogg';

      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.start(250);
      setVoiceState('listening');
      toast('Recording started — speak your answer');
    } catch (err: any) {
      console.error('Microphone access error:', err);
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        toast.error('Microphone permission denied. You can type your answer instead.');
      } else {
        toast.error('Could not access microphone. You can type your answer instead.');
      }
      setShowTextInput(true);
      setVoiceState('idle');
    }
  }, [voiceState]);

  const transcribeRecordedAudio = async (audioBlob: Blob, mimeType: string): Promise<string> => {
    const ext = mimeType.includes('ogg') ? 'ogg' : 'webm';
    const audioFile = new File([audioBlob], `recording.${ext}`, { type: mimeType });

    // Give browser SpeechRecognition a brief moment to flush final words before reading
    stopSpeechRecognition();
    await new Promise((resolve) => setTimeout(resolve, 250));

    const browserTranscript = `${liveFinalSpeechRef.current} ${liveInterimSpeechRef.current}`.trim();
    if (browserTranscript) {
      // If browser Web Speech already captured a clear transcript, still allow Groq/OpenAI
      // if configured, otherwise return browserTranscript immediately without failing.
      try {
        const result = await speechToTextGroq(audioFile, 'en');
        if (result?.text?.trim()) return result.text.trim();
      } catch {
        // Ignore cloud STT failure when browser Web Speech succeeded
      }
      return browserTranscript;
    }

    const result = await speechToTextGroq(audioFile, 'en');
    return result?.text?.trim() || '';
  };

  // Stop recording and transcribe
  const handleStopRecording = useCallback(() => {
    if (voiceState !== 'listening') return;
    if (!mediaRecorderRef.current) return;

    setVoiceState('processing');

    const recorder = mediaRecorderRef.current;

    recorder.onstop = async () => {
      stopMicStream();

      const mimeType = recorder.mimeType || 'audio/webm';
      const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });
      const fallbackSpoken = `${liveFinalSpeechRef.current} ${liveInterimSpeechRef.current}`.trim();

      if (audioBlob.size < 1000 && !fallbackSpoken) {
        toast.error('No audio detected. Please speak louder or type your answer.');
        setVoiceState('idle');
        return;
      }

      try {
        const transcribedText = await transcribeRecordedAudio(audioBlob, mimeType);
        setLiveTranscriptPreview('');

        if (transcribedText) {
          setTextAnswer(transcribedText);
          toast.success('Response received — submitting...');
          await submitAnswerWithText(transcribedText);
        } else {
          toast('No speech detected — you can type your answer below or try speaking again.');
          setShowTextInput(true);
          setVoiceState('idle');
        }
      } catch (err) {
        console.warn('STT unavailable, opening text composer fallback:', err);
        setLiveTranscriptPreview('');
        toast('Voice STT unavailable (add GROQ_API_KEY or speak in Chrome/Edge) — type your answer below.');
        setShowTextInput(true);
        setVoiceState('idle');
      }
    };

    recorder.stop();
  }, [voiceState]);

  const handleSubmitAnswer = useCallback(() => {
    if (voiceState === 'listening') {
      if (!mediaRecorderRef.current) return;
      setVoiceState('processing');

      const recorder = mediaRecorderRef.current;
      recorder.onstop = async () => {
        stopMicStream();

        const mimeType = recorder.mimeType || 'audio/webm';
        const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });

        let transcribedText = '';
        if (audioBlob.size >= 1000 || liveFinalSpeechRef.current || liveInterimSpeechRef.current) {
          try {
            transcribedText = await transcribeRecordedAudio(audioBlob, mimeType);
          } catch {
            transcribedText = `${liveFinalSpeechRef.current} ${liveInterimSpeechRef.current}`.trim();
          }
        }
        setLiveTranscriptPreview('');

        if (transcribedText) {
          setTextAnswer(transcribedText);
          setTimeout(() => submitAnswerWithText(transcribedText), 100);
        } else {
          toast('Could not transcribe audio — type your answer below.');
          setShowTextInput(true);
          setVoiceState('idle');
        }
      };
      recorder.stop();
      return;
    }

    // Require a real answer — never auto-submit placeholder voice responses
    if (!textAnswer.trim()) {
      toast.error(inputMode === 'voice'
        ? 'Record your answer first, or type your response'
        : 'Please type an answer before submitting');
      return;
    }

    submitAnswerWithText(textAnswer.trim());
  }, [voiceState, textAnswer, inputMode, currentQuestion]);

  // Core function: submit answer + generate next contextual question
  const submitAnswerWithText = useCallback(async (answerText: string) => {
    if (!answerText.trim()) {
      toast.error('Please provide an answer before submitting');
      setVoiceState('idle');
      return;
    }

    const newQAPair: QAPair = {
      question: currentQuestion.text,
      answer: answerText,
      category: currentQuestion.category,
      technology: currentQuestion.technology,
    };

    const updatedQAHistory = [...qaHistory, newQAPair];
    setQaHistory(updatedQAHistory);

    // Track asked topics for gap analysis
    const newTopic = currentQuestion.technology || currentQuestion.category;
    const updatedTopics = [...askedTopics, newTopic];
    setAskedTopics(updatedTopics);

    setAnsweredQuestions((prev) => [...prev, currentQuestion.id]);

    if (activeInterviewId) {
      let questionDbId = currentQuestion.dbId;
      // Ensure every answered question has a DB row (needed for evaluate)
      if (!questionDbId) {
        const created = await questionService.create({
          text: currentQuestion.text,
          category: currentQuestion.category,
          difficulty: currentQuestion.difficulty,
          technology: currentQuestion.technology || sessionConfig?.subjectName || null,
          is_active: true,
        });
        questionDbId = created?.id;
        if (questionDbId) {
          setQuestions((prev) =>
            prev.map((q) =>
              q.id === currentQuestion.id ? { ...q, dbId: questionDbId } : q
            )
          );
        }
      }
      if (questionDbId) {
        await responseService.submitResponse({
          interview_id: activeInterviewId,
          question_id: questionDbId,
          answer_text: answerText,
          answer_type: inputMode === 'text' ? 'text' : 'voice',
        });
      }
      await interviewService.update(activeInterviewId, {
        answered_count: answeredQuestions.length + 1,
      });
    }

    const newEntry = {
      id: `tr-live-${Date.now()}`,
      speaker: 'candidate' as const,
      text: answerText,
      timestamp: new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    };
    setTranscript((prev) => [...prev, newEntry]);
    setTextAnswer('');
    setInputMode('voice');

    toast.success('Answer submitted');

    const nextIndex = currentQuestionIndex + 1;

    if (nextIndex < liveQuestions.length) {
      // Generate contextual next question using NLP
      const nextQuestionNumber = nextIndex + 1;
      const contextualQuestion = await generateContextualQuestion(
        updatedQAHistory,
        nextQuestionNumber,
        updatedTopics
      );

      if (contextualQuestion) {
        // Replace the next question in the list with the AI-generated contextual one
        setQuestions((prev) => {
          const updated = [...prev];
          if (updated[nextIndex]) {
            updated[nextIndex] = contextualQuestion;
          }
          return updated;
        });
      }

      // Advance — speak effect will ask the next question and append it to the transcript
      setVoiceState('interviewer_speaking');
      setTimeout(() => {
        setCurrentQuestionIndex(nextIndex);
      }, 300);
    } else {
      setTimeout(async () => {
        if (activeInterviewId) {
          await interviewService.update(activeInterviewId, {
            status: 'completed',
            completed_at: new Date().toISOString(),
            duration_minutes: Math.round(elapsedSeconds / 60),
            answered_count: answeredQuestions.length + 1,
          });

          // Trigger AI evaluation (persists scores to interview_results)
          try {
            await fetch('/api/ai/evaluate', {
              method: 'POST',
              headers: csrfHeaders({ 'Content-Type': 'application/json' }),
              body: JSON.stringify({ interview_id: activeInterviewId }),
            });
          } catch (evalErr) {
            console.warn('AI evaluate skipped:', evalErr);
          }

          // Append proctoring summary after evaluate so it is not overwritten
          try {
            await flushProctoring(activeInterviewId);
            const existing = await interviewResultsService.getByInterviewId(activeInterviewId);
            const highlights = Array.isArray(existing?.transcript_highlights)
              ? [...existing.transcript_highlights]
              : [];
            highlights.push(
              `Proctoring risk: ${proctoringInsights.riskLevel} (score ${proctoringInsights.overallRiskScore})`,
              proctoringInsights.summary
            );
            await interviewResultsService.upsert({
              interview_id: activeInterviewId,
              transcript_highlights: highlights.slice(0, 12),
            });
          } catch (procErr) {
            console.warn('Proctoring summary save skipped:', procErr);
          }
        }

        releaseSeat(activeInterviewId);
        clearInterviewSessionConfig();

        trackEvent('interview_complete', {
          interview_id: activeInterviewId || undefined,
          role: sessionRole,
          company: sessionCompany,
          questions_answered: answeredQuestions.length + 1,
          duration_minutes: Math.round(elapsedSeconds / 60),
          user_role: 'candidate',
        });
        setIsCompleted(true);
        setVoiceState('completed');
        if (timerRef.current) clearInterval(timerRef.current);
        toast.success('Interview completed! Thank you for your time.');
      }, 1500);
    }
  }, [currentQuestion, currentQuestionIndex, liveQuestions, activeInterviewId, answeredQuestions, elapsedSeconds, qaHistory, askedTopics, generateContextualQuestion, inputMode, sessionConfig?.subjectName, sessionRole, sessionCompany, proctoringInsights, flushProctoring]);

  const handleReplayQuestion = useCallback(() => {
    if (!currentQuestion) return;
    setVoiceState('interviewer_speaking');
    toast('Replaying question...');
    speakText(currentQuestion.text, () => {
      setVoiceState('idle');
    });
  }, [currentQuestion, speakText]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const handleProctoringEvent = useCallback((event: ProctoringEvent) => {
    setProctoringEvents((prev) => {
      const updated = [...prev, event];
      proctoringEventsRef.current = updated;
      setProctoringInsights(computeInsights(updated));
      return updated;
    });
  }, []);

  const handleCriticalViolation = useCallback(
    async (violation: CriticalViolation) => {
      stopCurrentSpeech();
      if (timerRef.current) clearInterval(timerRef.current);
      if (mediaRecorderRef.current && voiceState === 'listening') {
        try {
          mediaRecorderRef.current.stop();
        } catch {}
      }
      stopMicStream();

      const timeStr = new Date().toLocaleTimeString('en-US', {
        hour12: true,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      const dateStr = new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });

      setMalpracticeTermination({
        violationType: violation.type,
        title: violation.title,
        reason: violation.reason,
        timestamp: `${dateStr} at ${timeStr}`,
      });

      setVoiceState('completed');

      // Save proctoring malpractice record in localStorage for report
      try {
        localStorage.setItem(
          'proctoring_malpractice',
          JSON.stringify({
            interviewId: activeInterviewId || 'mock-interview',
            candidateName,
            role: sessionRole,
            company: sessionCompany,
            violationType: violation.type,
            title: violation.title,
            reason: violation.reason,
            timestamp: new Date().toISOString(),
            displayTime: `${dateStr} at ${timeStr}`,
            integrityScore: 0,
            status: 'disqualified',
            events: [...proctoringEventsRef.current, violation.event],
          })
        );
      } catch {}

      // Play audio announcement
      speakTextAsync(`Attention. Examination terminated due to malpractice. ${violation.title}.`);

      // Flush proctoring events & update DB
      if (activeInterviewId) {
        await flushProctoring(activeInterviewId);
        try {
          await interviewService.update(activeInterviewId, {
            status: 'completed',
            completed_at: new Date().toISOString(),
            recommendation: 'no',
            recruiter_notes: `DISQUALIFIED FOR MALPRACTICE: ${violation.title} - ${violation.reason}`,
          });
        } catch {}
      }
    },
    [activeInterviewId, candidateName, sessionRole, sessionCompany, speakTextAsync, voiceState, flushProctoring]
  );

  if (existingSession) {
    return (
      <div className="min-h-[100vh] bg-background flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-card rounded-[36px] p-9 text-center fade-in space-y-4">
          <h1 className="font-display text-[28px] leading-tight font-800 tracking-[-0.02em] text-foreground">
            Interview already in progress
          </h1>
          <p className="text-sm text-muted-foreground">
            You already hold a live interview seat. Resume it, or end it and start a new session from setup.
          </p>
          <div className="flex flex-col gap-3 pt-2">
            {existingSession.interviewId ? (
              <button
                type="button"
                onClick={async () => {
                  const config = loadInterviewSessionConfig();
                  if (!config) {
                    setExistingSession(null);
                    setInitError('Session setup missing. Return to Interview Setup.');
                    return;
                  }
                  idempotencyKeyRef.current = existingSession.idempotencyKey;
                  seatReleasedRef.current = false;
                  setExistingSession(null);
                  await continueAfterAdmit(
                    { ...config, idempotencyKey: existingSession.idempotencyKey },
                    existingSession.interviewId!,
                    candidateName
                  );
                }}
                className="w-full bg-primary hover:bg-primary/90 text-white font-700 text-sm py-3.5 rounded-full transition-all"
              >
                Resume interview
              </button>
            ) : null}
            <button
              type="button"
              onClick={async () => {
                idempotencyKeyRef.current = existingSession.idempotencyKey;
                seatReleasedRef.current = false;
                releaseSeat(existingSession.interviewId);
                seatReleasedRef.current = false;
                setExistingSession(null);
                clearInterviewSessionConfig();
                setInitError('Previous session ended. Return to Interview Setup to start a new one.');
              }}
              className="w-full bg-muted hover:bg-muted/80 text-foreground font-700 text-sm py-3.5 rounded-full transition-all"
            >
              End session &amp; start new
            </button>
            <Link
              href="/interview-setup"
              className="block w-full bg-muted hover:bg-muted/80 text-foreground font-700 text-sm py-3.5 rounded-full transition-all"
            >
              Go to Interview Setup
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (initError) {
    return (
      <div className="min-h-[100vh] bg-background flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-card rounded-[36px] p-9 text-center fade-in space-y-4">
          <h1 className="font-display text-[28px] leading-tight font-800 tracking-[-0.02em] text-foreground">Cannot start interview</h1>
          <p className="text-sm text-muted-foreground">{initError}</p>
          <div className="flex flex-col gap-3 pt-2">
            <Link
              href="/interview-setup"
              className="block w-full bg-primary hover:bg-primary/90 text-white font-700 text-sm py-3.5 rounded-full transition-all"
            >
              Go to Interview Setup
            </Link>
            <button
              type="button"
              onClick={() => cleanupAndNavigate('/insights')}
              className="block w-full bg-muted hover:bg-muted/80 text-foreground font-700 text-sm py-3.5 rounded-full transition-all cursor-pointer"
            >
              Return to Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (queueWaiting) {
    return (
      <div className="min-h-[100vh] bg-background flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-card rounded-[36px] p-9 text-center fade-in space-y-4">
          <h1 className="font-display text-[28px] leading-tight font-800 tracking-[-0.02em] text-foreground">
            All interview rooms are busy
          </h1>
          <p className="text-sm text-muted-foreground">
            You are in the waitlist
            {queuePosition != null ? ` (you are #${queuePosition})` : ''}.
            We will start you automatically when a seat opens. If you are still waiting after{' '}
            {queueWaitMinutes} minutes, you will need to try again.
          </p>
          <button
            type="button"
            onClick={() => {
              releaseSeat(null);
              setQueueWaiting(false);
              clearInterviewSessionConfig();
              setInitError('You left the waitlist. Return to Interview Setup when you are ready.');
            }}
            className="w-full bg-muted hover:bg-muted/80 text-foreground font-700 text-sm py-3.5 rounded-full transition-all"
          >
            Leave waitlist
          </button>
        </div>
      </div>
    );
  }

  if (isCompleted) {
    return (
      <div className="min-h-screen bg-[#070913] text-white flex items-center justify-center p-4 sm:p-6 select-none font-sans relative overflow-hidden">
        {/* Subtle ambient lighting */}
        <div className="absolute -top-32 -left-32 w-80 h-80 bg-sky-600/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -right-32 w-80 h-80 bg-emerald-600/10 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-md w-full bg-[#0F172A] border border-white/15 rounded-3xl p-7 sm:p-8 text-center shadow-[0_25px_60px_rgba(0,0,0,0.85)] relative z-10 pointer-events-auto">
          {/* Animated Success Badge */}
          <div className="relative w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto mb-5 shadow-lg shadow-emerald-950/40">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#34D399" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>

          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight mb-2">
            Interview Completed
          </h1>
          <p className="text-sm text-white/70 mb-6 leading-relaxed">
            Thank you, <span className="text-white font-semibold">{candidateName}</span>. Your interview responses have been successfully submitted for AI evaluation.
          </p>

          {/* Clean Stats Overview */}
          <div className="bg-white/[0.04] border border-white/10 rounded-2xl p-4 sm:p-5 mb-6 text-left space-y-2.5">
            <div className="flex justify-between items-center text-sm">
              <span className="text-white/50">Duration</span>
              <span className="font-mono font-bold text-white tabular-nums">{formatTime(elapsedSeconds)}</span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <span className="text-white/50">Questions Answered</span>
              <span className="font-mono font-bold text-emerald-400 tabular-nums">{answeredQuestions.length} / {liveQuestions.length}</span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <span className="text-white/50">Role</span>
              <span className="font-semibold text-white truncate max-w-[180px]">{sessionRole}</span>
            </div>
            {activeInterviewId && (
              <div className="flex justify-between items-center text-sm pt-1 border-t border-white/10">
                <span className="text-white/50">Submission Status</span>
                <span className="font-semibold text-xs text-emerald-400 flex items-center gap-1">
                  Saved to Database ✓
                </span>
              </div>
            )}
          </div>

          {/* Navigation Action Buttons */}
          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={() => {
                window.location.href = '/interview-results';
              }}
              className="w-full bg-sky-500 hover:bg-sky-400 active:scale-95 text-white font-bold text-sm py-3.5 rounded-xl shadow-lg shadow-sky-950/50 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>View Results & Feedback</span>
              <ArrowRight size={16} />
            </button>
            <button
              type="button"
              onClick={() => cleanupAndNavigate('/insights')}
              className="w-full bg-white/10 hover:bg-white/15 active:scale-95 text-white/90 hover:text-white font-semibold text-sm py-3.5 rounded-xl border border-white/15 transition-all flex items-center justify-center cursor-pointer"
            >
              Return to Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  const totalSessionSeconds = sessionDurationMinutes * 60;
  const remainingSessionSeconds = Math.max(0, totalSessionSeconds - elapsedSeconds);
  const remainingMin = Math.floor(remainingSessionSeconds / 60);
  const remainingSec = remainingSessionSeconds % 60;
  const isTimeWarning = remainingSessionSeconds < 300;
  const formatRemainingTime = () => `${remainingMin}m ${String(remainingSec).padStart(2, '0')}s left`;

  const activeText =
    displayPhase === 'greeting'
      ? greetingText
      : isGeneratingQuestion
      ? 'Preparing your next question...'
      : currentQuestion?.text || '';

  return (
    <div className="fixed inset-0 w-screen h-screen bg-[#070913] text-white flex flex-col overflow-hidden select-none font-sans">
      
      {/* ── 1. MAIN FULLSCREEN STAGE: Candidate Video (Zoom Full View) ── */}
      <div className="relative flex-1 w-full h-full overflow-hidden">
        <CandidateSelfView
          name={candidateName}
          role={sessionRole}
          speaking={voiceState === 'listening' || voiceState === 'candidate_speaking'}
          fullscreen={true}
        />

        {/* ── 2. TOP-RIGHT CORNER: Interviewer (Ananya AI) Video Tile (Zoom PiP) ── */}
        {!isInterviewerCollapsed ? (
          <div className="absolute top-16 sm:top-20 right-4 sm:right-6 z-30 w-72 sm:w-80 md:w-96 aspect-video max-h-56 shadow-2xl transition-all duration-300">
            <InterviewerPanel
              voiceState={voiceState}
              company={sessionCompany}
              pip={true}
            />
            {/* Minimize button */}
            <button
              onClick={() => setIsInterviewerCollapsed(true)}
              className="absolute top-2 right-2 z-20 w-6 h-6 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center transition-colors"
              title="Minimize interviewer tile"
              aria-label="Minimize interviewer tile"
            >
              <Minimize2 size={12} />
            </button>
          </div>
        ) : (
          <button
            onClick={() => setIsInterviewerCollapsed(false)}
            className="absolute top-16 sm:top-20 right-4 sm:right-6 z-30 bg-black/75 hover:bg-black/90 border border-white/20 backdrop-blur-md px-3.5 py-2 rounded-full text-xs font-bold text-white shadow-xl flex items-center gap-2 transition-all pointer-events-auto"
            title="Expand interviewer tile"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Show Interviewer (Ananya)</span>
            <Maximize2 size={12} />
          </button>
        )}

        {/* ── 3. TOP FLOATING ZOOM MEETING BAR ── */}
        <div className="absolute top-0 inset-x-0 h-14 px-4 sm:px-6 flex items-center justify-between z-20 pointer-events-auto bg-gradient-to-b from-black/80 via-black/40 to-transparent">
          {/* Left: Subtle Connected status */}
          <div className="flex items-center gap-1.5 bg-emerald-950/70 border border-emerald-500/30 px-3 py-1 rounded-full text-xs font-semibold text-emerald-300">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <Wifi size={13} /> Connected
          </div>

          {/* Center: Meeting Clock */}
          <div className="flex items-center gap-2 bg-black/60 backdrop-blur-md border border-white/15 px-4 py-1.5 rounded-full">
            <Clock size={14} className={isTimeWarning ? 'text-amber-400' : 'text-sky-400'} />
            <span className="font-mono font-bold text-sm tracking-wider text-white tabular-nums">
              {formatTime(elapsedSeconds)}
            </span>
            <span className="text-xs text-white/60 font-medium">({formatRemainingTime()})</span>
          </div>

          {/* Right: End Meeting Button */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowEndModal(true)}
              className="h-8 px-3.5 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-md"
            >
              <X size={14} strokeWidth={2.5} />
              <span className="hidden sm:inline">Leave</span>
            </button>
          </div>
        </div>

        {/* ── 4. FLOATING QUESTION DISPLAY OVERLAY (Prominently displays AI question) ── */}
        {showQuestionCard && (
          <QuestionDisplay
            question={currentQuestion}
            questionNumber={currentQuestionIndex + 1}
            totalQuestions={sessionQuestionTarget || liveQuestions.length || 5}
            phase={displayPhase}
            greetingText={greetingText}
            voiceState={voiceState}
            isGenerating={isGeneratingQuestion}
            onReplay={handleReplayQuestion}
            isMinimized={isQuestionMinimized}
            onToggleMinimize={() => setIsQuestionMinimized((prev) => !prev)}
            raised={showTextInput || Boolean(voiceState === 'listening' && liveTranscriptPreview)}
          />
        )}

        {/* ── 5. LIVE SPEECH PREVIEW OR TYPE-ANSWER BAR + BOTTOM DOCK ── */}
        {voiceState === 'listening' && liveTranscriptPreview && (
          <div className="absolute bottom-24 inset-x-0 flex items-center justify-center z-30 px-4 pointer-events-none">
            <div className="max-w-xl bg-black/80 backdrop-blur-xl border border-emerald-400/30 rounded-2xl px-4 py-2 text-xs sm:text-sm text-emerald-100 shadow-xl">
              <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-400 mr-2">Live Voice:</span>
              {liveTranscriptPreview}
            </div>
          </div>
        )}

        {showTextInput && (
          <div className="absolute bottom-24 inset-x-0 flex items-center justify-center z-30 px-4 pointer-events-auto">
            <div className="w-full max-w-2xl bg-[#0B132B]/95 backdrop-blur-xl border border-white/20 rounded-2xl p-3 flex items-center gap-2 shadow-2xl">
              <textarea
                value={textAnswer}
                onChange={(e) => setTextAnswer(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (textAnswer.trim() && voiceState !== 'processing' && !isGeneratingQuestion) {
                      const val = textAnswer.trim();
                      setTextAnswer('');
                      setShowTextInput(false);
                      void submitAnswerWithText(val);
                    }
                  }
                }}
                rows={2}
                placeholder="Type your answer here and click Send (or press Enter)..."
                className="flex-1 bg-white/5 border border-white/15 rounded-xl px-3.5 py-2 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-sky-400 resize-none"
              />
              <button
                type="button"
                disabled={!textAnswer.trim() || voiceState === 'processing' || isGeneratingQuestion}
                onClick={() => {
                  const val = textAnswer.trim();
                  if (!val) return;
                  setTextAnswer('');
                  setShowTextInput(false);
                  void submitAnswerWithText(val);
                }}
                className="h-10 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-40 shrink-0"
              >
                <Send size={14} /> Send
              </button>
              <button
                type="button"
                onClick={() => setShowTextInput(false)}
                className="h-10 w-10 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0"
                title="Close text input"
              >
                <X size={15} />
              </button>
            </div>
          </div>
        )}

        <div className="absolute bottom-5 inset-x-0 flex items-center justify-center z-30 px-4 pointer-events-auto">
          <div className="bg-[#0B132B]/90 backdrop-blur-xl border border-white/15 rounded-full px-4 sm:px-6 py-2.5 flex items-center gap-2 sm:gap-3 shadow-[0_12px_45px_rgba(0,0,0,0.75)]">
            
            {/* Mic / Answer Button */}
            {voiceState === 'listening' || voiceState === 'candidate_speaking' ? (
              <button
                onClick={handleStopRecording}
                className="h-11 px-5 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-lg animate-pulse"
              >
                <MicOff size={16} /> Finish Answer &amp; Submit
              </button>
            ) : (
              <button
                onClick={handleStartRecording}
                disabled={voiceState === 'interviewer_speaking' || voiceState === 'processing' || isGeneratingQuestion}
                className="h-11 px-5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-md transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Mic size={16} /> Answer with Mic
              </button>
            )}

            {/* Type Answer Toggle Button */}
            <button
              onClick={() => setShowTextInput((prev) => !prev)}
              disabled={voiceState === 'listening' || voiceState === 'processing' || isGeneratingQuestion}
              className={`h-10 px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-40 ${
                showTextInput
                  ? 'bg-sky-600/30 text-sky-300 border border-sky-400/30'
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
              title="Type Answer"
            >
              <Keyboard size={15} />
              <span className="hidden sm:inline">Type</span>
            </button>

            {/* Repeat Question Button */}
            <button
              onClick={handleReplayQuestion}
              disabled={voiceState === 'listening' || voiceState === 'processing' || isGeneratingQuestion}
              className="h-10 px-3.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-40"
              title="Replay Audio"
            >
              <RotateCcw size={15} />
              <span className="hidden sm:inline">Repeat</span>
            </button>

            <div className="w-px h-6 bg-white/20 mx-1 hidden sm:block" />

            {/* Toggle Question Display Button */}
            <button
              onClick={() => {
                if (!showQuestionCard) {
                  setShowQuestionCard(true);
                  setIsQuestionMinimized(false);
                } else {
                  setIsQuestionMinimized((prev) => !prev);
                }
              }}
              className={`h-10 px-3.5 sm:px-4 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                showQuestionCard && !isQuestionMinimized
                  ? 'bg-sky-600/30 text-sky-300 border border-sky-400/30'
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
              title="Toggle Question Display"
            >
              <HelpCircle size={15} />
              <span className="hidden sm:inline">Question</span>
            </button>

            {/* Toggle Transcript Drawer */}
            <button
              onClick={() => setSideDrawer((curr) => curr === 'transcript' ? null : 'transcript')}
              className={`h-10 px-4 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors relative ${
                sideDrawer === 'transcript' ? 'bg-sky-600/30 text-sky-300 border border-sky-400/30' : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
              title="Toggle Transcript Drawer"
            >
              <AlignLeft size={15} />
              <span className="hidden sm:inline">Transcript</span>
              {transcript.length > 0 && (
                <span className="w-4 h-4 rounded-full bg-sky-500 text-[10px] font-bold flex items-center justify-center">
                  {transcript.length}
                </span>
              )}
            </button>

            {/* End Meeting Button (Leave) */}
            <button
              onClick={() => setShowEndModal(true)}
              className="h-10 px-4 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-md ml-1"
            >
              <X size={15} strokeWidth={2.5} />
              <span className="hidden sm:inline">Leave</span>
            </button>
          </div>
        </div>

        {/* ── 6. RIGHT-SIDE SLIDE-OUT TRANSCRIPT DRAWER ── */}
        {sideDrawer === 'transcript' && (
          <div className="fixed top-0 right-0 bottom-0 w-80 sm:w-96 bg-[#0B132B]/95 backdrop-blur-2xl border-l border-white/15 z-40 p-5 flex flex-col shadow-2xl animate-in slide-in-from-right duration-300 pointer-events-auto">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/10">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <AlignLeft size={16} className="text-sky-400" />
                <span>Transcript</span>
                <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 text-xs font-semibold">
                  {transcript.length}
                </span>
              </h3>
              <button
                onClick={() => setSideDrawer(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
                title="Close Transcript"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              <TranscriptPanel transcript={transcript} onClose={() => setSideDrawer(null)} />
            </div>
          </div>
        )}
      </div>

      {/* Proctoring Engine — silent background vision & object guard */}
      <ProctoringEngine
        sessionId={activeInterviewId || `mock-${Date.now()}`}
        onEvent={handleProctoringEvent}
        onInsightsUpdate={setProctoringInsights}
        onCriticalViolation={handleCriticalViolation}
        showOverlay={false}
        requireFullscreen={false}
      />

      {/* ── CRITICAL PROCTORING MALPRACTICE TERMINATION SCREEN ── */}
      {malpracticeTermination && (
        <div className="fixed inset-0 z-50 bg-[#070913]/95 backdrop-blur-2xl flex items-center justify-center p-4 sm:p-6 select-none animate-in fade-in duration-300">
          <div className="max-w-xl w-full bg-[#0F1424] border border-red-500/40 rounded-3xl p-6 sm:p-8 shadow-[0_0_80px_rgba(239,68,68,0.3)] text-center relative overflow-hidden">
            
            {/* Background ambient glow */}
            <div className="absolute -top-24 -left-24 w-64 h-64 bg-red-600/15 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute -bottom-24 -right-24 w-64 h-64 bg-red-600/15 rounded-full blur-3xl pointer-events-none" />

            {/* Pulsing Alert Shield */}
            <div className="relative w-20 h-20 mx-auto mb-5 flex items-center justify-center">
              <span className="absolute inset-0 rounded-full bg-red-500/20 animate-ping" />
              <div className="relative w-16 h-16 rounded-2xl bg-gradient-to-tr from-red-600 to-rose-700 flex items-center justify-center shadow-2xl border border-red-400/40">
                <ShieldAlert size={32} className="text-white animate-pulse" />
              </div>
            </div>

            {/* Badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-red-500/20 border border-red-500/40 text-red-300 text-xs font-bold tracking-wider uppercase mb-3">
              <span className="w-2 h-2 rounded-full bg-red-400 animate-pulse" />
              Examination Malpractice Detected · Session Terminated
            </div>

            {/* Title & Issue */}
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight mb-2">
              Interview Terminated
            </h2>
            <p className="text-sm font-semibold text-red-400 mb-6">
              {malpracticeTermination.title}
            </p>

            {/* Violation Details Card */}
            <div className="bg-[#171D33] border border-white/10 rounded-2xl p-4 sm:p-5 text-left mb-6 space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-red-500/15 border border-red-500/30 flex items-center justify-center shrink-0 text-red-400">
                  <AlertTriangle size={16} />
                </div>
                <div>
                  <p className="text-xs font-semibold text-white/50 uppercase tracking-wider">Violation Reason</p>
                  <p className="text-sm font-medium text-white/90 mt-0.5 leading-relaxed">
                    {malpracticeTermination.reason}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-white/10 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-white/40 block">Time Recorded</span>
                  <span className="font-mono font-bold text-white/80">{malpracticeTermination.timestamp}</span>
                </div>
                <div>
                  <span className="text-white/40 block">Integrity Status</span>
                  <span className="font-bold text-red-400">0/100 · Disqualified</span>
                </div>
              </div>

              <div className="pt-2 text-[11px] text-white/50 leading-relaxed">
                Notice: Under institutional examination policy, this interview session has been permanently ended and flagged as malpractice. The evaluation report has been marked as Disqualified.
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => cleanupAndNavigate('/interview-results')}
                className="flex-1 py-3.5 px-5 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white rounded-xl text-sm font-bold shadow-lg transition-all text-center flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>View Proctoring Report</span>
                <ArrowRight size={15} />
              </button>
              <button
                type="button"
                onClick={() => cleanupAndNavigate('/insights')}
                className="py-3.5 px-5 bg-white/10 hover:bg-white/15 text-white/80 hover:text-white rounded-xl text-sm font-semibold transition-colors text-center cursor-pointer"
              >
                Return to Dashboard
              </button>
            </div>
          </div>
        </div>
      )}

      {showEndModal && (
        <EndInterviewModal
          answeredCount={answeredQuestions.length}
          totalCount={liveQuestions.length}
          elapsed={formatTime(elapsedSeconds)}
          onConfirm={async () => {
            try {
              if (activeInterviewId) {
                await Promise.race([
                  interviewService.update(activeInterviewId, {
                    status: 'completed',
                    completed_at: new Date().toISOString(),
                    duration_minutes: Math.round(elapsedSeconds / 60),
                    answered_count: answeredQuestions.length,
                  }),
                  new Promise((_, reject) => setTimeout(() => reject(new Error('Update timeout')), 2500)),
                ]).catch((err) => console.warn('Interview sync error:', err));

                await flushProctoring(activeInterviewId).catch((err) =>
                  console.warn('Flush proctoring error:', err)
                );
              }
            } catch (err) {
              console.warn('End interview error:', err);
            } finally {
              try {
                releaseSeat(activeInterviewId);
                clearInterviewSessionConfig();
                trackEvent('interview_complete', {
                  interview_id: activeInterviewId || undefined,
                  role: sessionRole,
                  company: sessionCompany,
                  questions_answered: answeredQuestions.length,
                  duration_minutes: Math.round(elapsedSeconds / 60),
                  user_role: 'candidate',
                  ended_early: true,
                });
              } catch (e) {}

              // Clean up camera stream tracks
              if (typeof window !== 'undefined') {
                const s = (window as any).__candidateVideoStream;
                if (s) {
                  s.getTracks().forEach((t: MediaStreamTrack) => t.stop());
                  (window as any).__candidateVideoStream = null;
                  (window as any).__candidateVideoElement = null;
                }
              }

              if (timerRef.current) clearInterval(timerRef.current);
              setShowEndModal(false);
              setVoiceState('completed');
              setIsCompleted(true);
              window.location.href = '/interview-results';
            }
          }}
          onCancel={() => setShowEndModal(false)}
        />
      )}
    </div>
  );
}