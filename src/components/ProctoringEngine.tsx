'use client';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  AlertTriangle,
  Camera,
  Monitor,
  Mic,
  Eye,
  EyeOff,
  Shield,
  ShieldAlert,
  ShieldCheck,
  X,
  Smartphone,
  Users,
  Laptop,
  CheckCircle2,
  ChevronUp,
} from 'lucide-react';

export interface ProctoringEvent {
  type:
    | 'tab_switch'
    | 'fullscreen_exit'
    | 'face_not_detected'
    | 'multiple_faces'
    | 'multiple_persons'
    | 'mobile_phone'
    | 'electronic_gadget'
    | 'audio_spike'
    | 'copy_paste'
    | 'window_blur';
  timestamp: string;
  severity: 'low' | 'medium' | 'high';
  detail: string;
}

export interface CriticalViolation {
  type: 'mobile_phone' | 'multiple_persons' | 'electronic_gadget' | 'tab_switch' | 'presence_loss';
  title: string;
  reason: string;
  timestamp: string;
  event: ProctoringEvent;
}

export interface ProctoringInsights {
  events: ProctoringEvent[];
  tabSwitchCount: number;
  fullscreenExitCount: number;
  faceNotDetectedSeconds: number;
  audioAnomalies: number;
  phoneDetectedCount?: number;
  multiplePersonsCount?: number;
  gadgetDetectedCount?: number;
  overallRiskScore: number; // 0-100, higher = more suspicious
  riskLevel: 'clean' | 'low' | 'medium' | 'high';
  summary: string;
  hasCriticalMalpractice?: boolean;
  malpracticeReason?: string;
}

interface ProctoringEngineProps {
  sessionId: string;
  onEvent?: (event: ProctoringEvent) => void;
  onInsightsUpdate?: (insights: ProctoringInsights) => void;
  onCriticalViolation?: (violation: CriticalViolation) => void;
  showOverlay?: boolean;
  requireFullscreen?: boolean;
}

export function computeInsights(events: ProctoringEvent[]): ProctoringInsights {
  const tabSwitchCount = events.filter((e) => e.type === 'tab_switch' || e.type === 'window_blur').length;
  const fullscreenExitCount = events.filter((e) => e.type === 'fullscreen_exit').length;
  const faceEvents = events.filter((e) => e.type === 'face_not_detected');
  const faceNotDetectedSeconds = faceEvents.length * 3;
  const audioAnomalies = events.filter((e) => e.type === 'audio_spike').length;
  const phoneDetectedCount = events.filter((e) => e.type === 'mobile_phone').length;
  const multiplePersonsCount = events.filter((e) => e.type === 'multiple_persons' || e.type === 'multiple_faces').length;
  const gadgetDetectedCount = events.filter((e) => e.type === 'electronic_gadget').length;

  const hasCriticalMalpractice =
    phoneDetectedCount > 0 || multiplePersonsCount > 0 || gadgetDetectedCount > 0 || tabSwitchCount >= 3;

  let malpracticeReason: string | undefined;
  if (phoneDetectedCount > 0) malpracticeReason = 'Mobile phone detected in candidate camera view';
  else if (multiplePersonsCount > 0) malpracticeReason = 'Multiple individuals detected in candidate interview view';
  else if (gadgetDetectedCount > 0) malpracticeReason = 'Unauthorized electronic gadget/device detected';
  else if (tabSwitchCount >= 3) malpracticeReason = 'Repeated tab switches and application window leaving';

  const score = hasCriticalMalpractice
    ? 100
    : Math.min(
        100,
        tabSwitchCount * 18 +
          fullscreenExitCount * 12 +
          Math.min(faceNotDetectedSeconds, 30) * 0.8 +
          audioAnomalies * 10
      );

  const riskLevel: ProctoringInsights['riskLevel'] =
    score >= 60 ? 'high' : score >= 30 ? 'medium' : score >= 10 ? 'low' : 'clean';

  const summaryParts: string[] = [];
  if (phoneDetectedCount > 0) summaryParts.push(`${phoneDetectedCount} mobile phone violation(s)`);
  if (multiplePersonsCount > 0) summaryParts.push(`${multiplePersonsCount} multiple person violation(s)`);
  if (gadgetDetectedCount > 0) summaryParts.push(`${gadgetDetectedCount} gadget violation(s)`);
  if (tabSwitchCount > 0) summaryParts.push(`${tabSwitchCount} tab switch${tabSwitchCount > 1 ? 'es' : ''}`);
  if (faceNotDetectedSeconds > 0) summaryParts.push(`face absent ~${faceNotDetectedSeconds}s`);
  if (audioAnomalies > 0) summaryParts.push(`${audioAnomalies} audio anomal${audioAnomalies > 1 ? 'ies' : 'y'}`);

  const summary =
    summaryParts.length > 0 ? `Detected: ${summaryParts.join(', ')}.` : 'No integrity violations detected.';

  return {
    events,
    tabSwitchCount,
    fullscreenExitCount,
    faceNotDetectedSeconds,
    audioAnomalies,
    phoneDetectedCount,
    multiplePersonsCount,
    gadgetDetectedCount,
    overallRiskScore: Math.round(score),
    riskLevel,
    summary,
    hasCriticalMalpractice,
    malpracticeReason,
  };
}

let tfLoadingPromise: Promise<any> | null = null;

async function loadCocoDetector() {
  if (typeof window === 'undefined') return null;
  if ((window as any).__cocoSsdModel) return (window as any).__cocoSsdModel;
  if (tfLoadingPromise) return tfLoadingPromise;

  tfLoadingPromise = (async () => {
    try {
      if (!(window as any).tf) {
        await new Promise<void>((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js';
          s.async = true;
          s.onload = () => resolve();
          s.onerror = (e) => reject(e);
          document.head.appendChild(s);
        });
      }

      if (!(window as any).cocoSsd) {
        await new Promise<void>((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js';
          s.async = true;
          s.onload = () => resolve();
          s.onerror = (e) => reject(e);
          document.head.appendChild(s);
        });
      }

      if ((window as any).cocoSsd) {
        const model = await (window as any).cocoSsd.load({ base: 'lite_mobilenet_v2' });
        (window as any).__cocoSsdModel = model;
        return model;
      }
    } catch (err) {
      console.warn('COCO-SSD auto-load skipped, heuristic vision guard running:', err);
    }
    return null;
  })();

  return tfLoadingPromise;
}

export default function ProctoringEngine({
  sessionId,
  onEvent,
  onInsightsUpdate,
  onCriticalViolation,
  showOverlay = true,
  requireFullscreen = false,
}: ProctoringEngineProps) {
  const [events, setEvents] = useState<ProctoringEvent[]>([]);
  const [faceDetected, setFaceDetected] = useState(true);
  const [showWarning, setShowWarning] = useState<string | null>(null);
  const [warningCount, setWarningCount] = useState(0);
  const [isActive, setIsActive] = useState(false);
  const [isModelReady, setIsModelReady] = useState(false);
  const [showMenu, setShowMenu] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const visionIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const eventsRef = useRef<ProctoringEvent[]>([]);
  const lastTabEventRef = useRef(0);
  const lastBlurEventRef = useRef(0);
  const consecutiveDarkFramesRef = useRef(0);
  const terminatedRef = useRef(false);

  const addEvent = useCallback(
    (event: ProctoringEvent) => {
      eventsRef.current = [...eventsRef.current, event];
      setEvents([...eventsRef.current]);
      onEvent?.(event);
      const insights = computeInsights(eventsRef.current);
      onInsightsUpdate?.(insights);

      if (event.severity === 'high' || event.severity === 'medium') {
        setShowWarning(event.detail);
        setWarningCount((c) => c + 1);
        setTimeout(() => setShowWarning(null), 4000);
      }
    },
    [onEvent, onInsightsUpdate]
  );

  const triggerCriticalViolation = useCallback(
    (violation: {
      type: CriticalViolation['type'];
      title: string;
      reason: string;
    }) => {
      if (terminatedRef.current) return;
      terminatedRef.current = true;

      const event: ProctoringEvent = {
        type: violation.type as any,
        timestamp: new Date().toISOString(),
        severity: 'high',
        detail: violation.reason,
      };

      addEvent(event);

      onCriticalViolation?.({
        type: violation.type,
        title: violation.title,
        reason: violation.reason,
        timestamp: new Date().toLocaleTimeString('en-US', {
          hour12: true,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        event,
      });
    },
    [addEvent, onCriticalViolation]
  );

  // Tab visibility detection
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (!document.hidden) return;
      const now = Date.now();
      if (now - lastTabEventRef.current < 4000) return;
      lastTabEventRef.current = now;

      const tabEvents = eventsRef.current.filter((e) => e.type === 'tab_switch');
      const count = tabEvents.length + 1;

      if (count >= 2) {
        triggerCriticalViolation({
          type: 'tab_switch',
          title: 'Unauthorized Tab Switch Detected',
          reason: 'Candidate navigated away from the exam window multiple times during the live interview.',
        });
      } else {
        addEvent({
          type: 'tab_switch',
          timestamp: new Date().toISOString(),
          severity: 'high',
          detail: 'Candidate switched tabs or minimized window (Warning 1 of 2).',
        });
      }
    };

    const handleBlur = () => {
      if (document.hidden) return;
      const now = Date.now();
      if (now - lastBlurEventRef.current < 6000) return;
      lastBlurEventRef.current = now;
      addEvent({
        type: 'window_blur',
        timestamp: new Date().toISOString(),
        severity: 'medium',
        detail: 'Browser window lost focus.',
      });
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleBlur);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleBlur);
    };
  }, [addEvent, triggerCriticalViolation]);

  // Copy-paste prevention
  useEffect(() => {
    const handleCopy = (e: ClipboardEvent) => {
      addEvent({
        type: 'copy_paste',
        timestamp: new Date().toISOString(),
        severity: 'medium',
        detail: 'Attempted to copy content during proctored interview.',
      });
    };
    document.addEventListener('copy', handleCopy);
    document.addEventListener('cut', handleCopy);
    return () => {
      document.removeEventListener('copy', handleCopy);
      document.removeEventListener('cut', handleCopy);
    };
  }, [addEvent]);

  // Camera & ML Vision Object Detection Loop
  const startCameraAndVision = useCallback(async () => {
    try {
      // Initialize ML detector
      loadCocoDetector().then((model) => {
        if (model) setIsModelReady(true);
      });

      // Connect internal hidden video to candidate stream if available
      if (typeof window !== 'undefined' && (window as any).__candidateVideoStream && videoRef.current) {
        videoRef.current.srcObject = (window as any).__candidateVideoStream;
        videoRef.current.play().catch(() => {});
      }

      // Vision check interval: runs ML detection & frame presence every 1.5s
      visionIntervalRef.current = setInterval(async () => {
        if (terminatedRef.current) return;
        
        // Find the active candidate video element from CandidateSelfView or fallback
        const video: HTMLVideoElement | null =
          (typeof window !== 'undefined' && (window as any).__candidateVideoElement) ||
          videoRef.current;
        if (!video || video.readyState < 2) return;

        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;

        ctx.drawImage(video, 0, 0, 320, 240);

        // A. ML Object Detection (COCO-SSD)
        const model = (window as any).__cocoSsdModel;
        if (model) {
          try {
            const predictions = await model.detect(video);

            // 1. Cell Phone / Mobile Phone check
            const phone = predictions.find(
              (p: any) =>
                (p.class === 'cell phone' || p.class === 'phone') && p.score > 0.45
            );
            if (phone) {
              triggerCriticalViolation({
                type: 'mobile_phone',
                title: 'Mobile Phone Detected',
                reason: `Proctoring AI identified an unauthorized mobile phone in the candidate camera feed (Confidence: ${Math.round(phone.score * 100)}%).`,
              });
              return;
            }

            // 2. Multiple Persons check
            const persons = predictions.filter((p: any) => p.class === 'person' && p.score > 0.4);
            if (persons.length > 1) {
              triggerCriticalViolation({
                type: 'multiple_persons',
                title: 'Multiple Persons Detected',
                reason: `Proctoring AI detected ${persons.length} individuals present in the camera frame. Examination rules require candidate to be strictly alone.`,
              });
              return;
            }

            // 3. Unauthorized Gadget check (laptop, tablet, TV, books)
            const gadget = predictions.find(
              (p: any) =>
                ['laptop', 'tv', 'remote', 'book', 'tablet'].includes(p.class) &&
                p.score > 0.5
            );
            if (gadget) {
              triggerCriticalViolation({
                type: 'electronic_gadget',
                title: 'Unauthorized Electronic Device / Material Detected',
                reason: `Proctoring AI detected an unauthorized device or reference material (${gadget.class}) in the candidate environment.`,
              });
              return;
            }
          } catch (err) {
            // ML frame detection pass skipped
          }
        }

        // B. Frame Brightness / Dark Lens / Presence Check
        const imageData = ctx.getImageData(0, 0, 320, 240);
        const pixels = imageData.data;
        let brightnessSum = 0;
        for (let i = 0; i < pixels.length; i += 32) {
          brightnessSum += (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
        }
        const sampleCount = pixels.length / 32;
        const avgBrightness = brightnessSum / sampleCount;

        const present = avgBrightness > 12 && avgBrightness < 250;
        setFaceDetected(present);

        if (!present) {
          consecutiveDarkFramesRef.current += 1;
        } else {
          consecutiveDarkFramesRef.current = 0;
        }

        if (consecutiveDarkFramesRef.current >= 4) {
          consecutiveDarkFramesRef.current = 0;
          addEvent({
            type: 'face_not_detected',
            timestamp: new Date().toISOString(),
            severity: 'high',
            detail: 'Candidate not visible — camera covered, dark, or moved away from view.',
          });
        }
      }, 1500);

      setIsActive(true);
    } catch (err) {
      setIsActive(true);
    }
  }, [addEvent, triggerCriticalViolation]);

  useEffect(() => {
    startCameraAndVision();
    return () => {
      // NOTE: Never stop candidate camera tracks from proctoring engine!
      if (visionIntervalRef.current) clearInterval(visionIntervalRef.current);
      if (audioIntervalRef.current) clearInterval(audioIntervalRef.current);
      if (audioContextRef.current) audioContextRef.current.close().catch(() => {});
    };
  }, [startCameraAndVision]);

  const insights = computeInsights(events);

  if (!showOverlay) {
    return (
      <>
        <video ref={videoRef} className="hidden" muted playsInline />
        <canvas ref={canvasRef} width={320} height={240} className="hidden" />
      </>
    );
  }

  return (
    <>
      {/* Hidden camera & vision analysis canvas */}
      <video ref={videoRef} className="hidden" muted playsInline />
      <canvas ref={canvasRef} width={320} height={240} className="hidden" />

      {/* Floating Warning Toast */}
      {showWarning && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-red-600/95 backdrop-blur-md text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-3 max-w-md animate-bounce border border-red-400/40">
          <AlertTriangle size={18} className="shrink-0 text-amber-300" />
          <div className="text-xs font-semibold leading-snug">{showWarning}</div>
          <button onClick={() => setShowWarning(null)} className="ml-auto p-1 hover:bg-white/20 rounded-lg">
            <X size={14} />
          </button>
        </div>
      )}
    </>
  );
}
