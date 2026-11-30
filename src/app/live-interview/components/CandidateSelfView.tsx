'use client';
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { VideoOff, RefreshCw } from 'lucide-react';

interface CandidateSelfViewProps {
  name?: string;
  role?: string;
  /** True while the candidate's answer is being recorded */
  speaking?: boolean;
  fullscreen?: boolean;
}

/**
 * The candidate's own camera, mirrored like a Zoom meeting.
 * Supports full-screen stage mode for Zoom immersion.
 */
export default function CandidateSelfView({ name, role, speaking, fullscreen = true }: CandidateSelfViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<'starting' | 'on' | 'off'>('starting');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const initCamera = useCallback(async () => {
    setStatus('starting');
    setErrorMessage(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setStatus('off');
      setErrorMessage('Camera access is not supported in this browser.');
      return;
    }

    try {
      // 1. Check if an active, live stream already exists (e.g. from Fast Refresh or setup)
      let stream: MediaStream | null =
        (typeof window !== 'undefined' &&
          (window as any).__candidateVideoStream &&
          (window as any).__candidateVideoStream.active &&
          (window as any).__candidateVideoStream.getVideoTracks().some((t: MediaStreamTrack) => t.readyState === 'live') &&
          (window as any).__candidateVideoStream) ||
        null;

      if (!stream) {
        // Request video stream with robust desktop/laptop-friendly constraints (no facingMode)
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          });
        } catch (constraintErr) {
          console.warn('Ideal 720p constraint failed, falling back to basic video constraint:', constraintErr);
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }
      }

      if (typeof window !== 'undefined') {
        (window as any).__candidateVideoStream = stream;
      }

      if (videoRef.current && stream) {
        videoRef.current.srcObject = stream;
        (window as any).__candidateVideoElement = videoRef.current;
        try {
          await videoRef.current.play();
        } catch (playErr) {
          console.warn('Candidate video autoplay error:', playErr);
        }
      }

      setStatus('on');

      const videoTrack = stream?.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          console.warn('Candidate camera track ended');
          setStatus('off');
        };
      }
    } catch (err: any) {
      console.error('Candidate camera acquisition error:', err);
      setStatus('off');
      setErrorMessage(
        err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError'
          ? 'Camera permission denied. Please allow camera access in browser settings.'
          : err?.name === 'NotReadableError' || err?.name === 'TrackStartError'
          ? 'Camera is in use by another application. Please close other camera apps and click Retry.'
          : 'Could not access camera. Please check your camera connection and click Retry.'
      );
    }
  }, []);

  useEffect(() => {
    initCamera();

    const handleBeforeUnload = () => {
      if (typeof window !== 'undefined') {
        const activeStream = (window as any).__candidateVideoStream;
        if (activeStream) {
          activeStream.getTracks().forEach((t: MediaStreamTrack) => t.stop());
          (window as any).__candidateVideoStream = null;
          (window as any).__candidateVideoElement = null;
        }
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [initCamera]);

  // Keep videoRef synchronized with global candidate stream
  useEffect(() => {
    if (typeof window !== 'undefined' && videoRef.current) {
      const activeStream = (window as any).__candidateVideoStream;
      if (activeStream && videoRef.current.srcObject !== activeStream) {
        videoRef.current.srcObject = activeStream;
        (window as any).__candidateVideoElement = videoRef.current;
        videoRef.current.play().catch(() => {});
      }
    }
  }, [status]);

  const displayName = name?.trim() || 'You';
  const initials = displayName.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  const statusLabel = speaking
    ? 'Recording your answer'
    : status === 'on'
    ? 'You are on camera'
    : status === 'off'
    ? 'Camera is off'
    : 'Starting camera…';

  if (fullscreen) {
    return (
      <div className="relative w-full h-full overflow-hidden bg-[#070913] flex items-center justify-center">
        {/* Full-screen mirrored candidate video */}
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          onLoadedMetadata={() => {
            videoRef.current?.play().catch(() => {});
          }}
          className={`absolute inset-0 w-full h-full object-cover -scale-x-100 transition-opacity duration-300 ${
            status === 'on' ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        />

        {/* Fallback if camera is off or loading */}
        {status !== 'on' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-gradient-to-b from-[#0B132B] to-[#04060E] z-10 px-6 text-center">
            <div className="relative w-32 h-32 rounded-full bg-gradient-to-tr from-sky-600 via-blue-600 to-indigo-700 flex items-center justify-center shadow-2xl border-4 border-white/20">
              <span className="font-display text-4xl font-extrabold text-white tracking-wide">{initials}</span>
              {status === 'starting' && (
                <span className="absolute -inset-2 rounded-full border-2 border-sky-400 border-dashed animate-spin" />
              )}
            </div>
            <div className="space-y-1.5 max-w-md">
              <p className="font-display text-xl font-bold text-white">{displayName}</p>
              <p className="text-sm font-medium text-white/70 flex items-center justify-center gap-2">
                <VideoOff size={16} className="text-amber-400" />
                {status === 'starting' ? 'Connecting camera...' : 'Camera is off'}
              </p>
              {errorMessage && (
                <p className="text-xs text-red-300 bg-red-950/60 border border-red-500/30 px-3 py-1.5 rounded-xl mt-2 leading-relaxed">
                  {errorMessage}
                </p>
              )}
              {status === 'off' && (
                <div className="pt-3">
                  <button
                    type="button"
                    onClick={() => initCamera()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-sky-500 hover:bg-sky-400 active:scale-95 text-white font-bold text-xs shadow-xl transition-all pointer-events-auto"
                  >
                    <RefreshCw size={14} />
                    <span>Turn On Camera / Retry</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Dark Vignettes for overlay contrast */}
        <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/85 via-black/40 to-transparent pointer-events-none" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/90 via-black/50 to-transparent pointer-events-none" />
      </div>
    );
  }

  return (
    <div className="tile tile-cobalt relative rounded-[36px] flex-1 min-h-[360px] p-3.5 flex flex-col gap-3">
      <div
        className={`relative flex-1 min-h-0 rounded-[26px] overflow-hidden bg-[#1F38C9] transition-shadow duration-300 ${
          speaking ? 'shadow-[0_0_0_4px_#FFD23F]' : ''
        }`}
      >
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          onLoadedMetadata={() => {
            videoRef.current?.play().catch(() => {});
          }}
          className={`absolute inset-0 w-full h-full object-cover -scale-x-100 transition-opacity duration-300 ${status === 'on' ? 'opacity-100' : 'opacity-0'}`}
        />

        {status !== 'on' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
            <span aria-hidden="true" className="absolute -right-16 -top-16 w-52 h-52 rounded-full border-[26px] border-white/10" />
            <div className="relative w-[116px] h-[116px] flex items-center justify-center">
              <span aria-hidden="true" className={`absolute inset-0 rounded-full border-[3px] border-dashed border-white/45 ${status === 'starting' ? 'slow-spin' : ''}`} />
              <div className="relative w-[84px] h-[84px] rounded-full bg-[#FF7A59] flex items-center justify-center">
                <span className="font-display text-[28px] font-800 tracking-[-0.03em] text-[#12131A] select-none">{initials}</span>
              </div>
            </div>
            {status === 'off' && (
              <button
                type="button"
                onClick={() => initCamera()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/20 hover:bg-white/30 text-[13px] font-700 text-white"
              >
                <RefreshCw size={14} /> Retry Camera
              </button>
            )}
          </div>
        )}

        {/* Status */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 h-9 pl-2.5 pr-3.5 rounded-full bg-white text-[#12131A] text-[12px] font-700 whitespace-nowrap shadow-[0_6px_16px_rgb(18_19_26/0.18)]">
            <span className={`w-2 h-2 rounded-full ${speaking ? 'bg-[#FF5A4E] pulse-dot' : status === 'on' ? 'bg-[#12B76A]' : 'bg-[#9AA0B4]'}`} />
            {statusLabel}
          </span>
          <span className="inline-flex items-center h-9 px-3 rounded-full bg-[#12131A] text-white text-[11.5px] font-700">You</span>
        </div>

        {/* Name plate */}
        <div className="absolute left-3 bottom-3 max-w-[calc(100%-24px)] rounded-[20px] bg-white pl-4 pr-5 py-2.5 shadow-[0_10px_24px_rgb(18_19_26/0.2)]">
          <p className="font-display text-[19px] leading-tight font-800 tracking-[-0.02em] text-[#12131A] truncate">{displayName}</p>
          <p className="text-[12px] text-[#4A4D5C] leading-tight truncate">Candidate{role ? ` · ${role}` : ''}</p>
        </div>
      </div>

      {/* Waveform */}
      <div className="flex items-center gap-3 px-2.5 pb-1.5 h-11 shrink-0">
        <span className="text-[12px] font-700 text-white/85 whitespace-nowrap">You</span>
        <div className="flex-1 flex items-center justify-between h-9 overflow-hidden" aria-hidden="true">
          {Array.from({ length: 30 }).map((_, i) => (
            <span
              key={`me-wave-${i}`}
              className={`w-[4px] rounded-full ${speaking ? 'waveform-bar bg-[#FFD23F]' : i % 6 === 2 ? 'bg-[#FFD23F]' : 'bg-white'}`}
              style={{
                height: speaking ? `${12 + (i % 5) * 6}px` : `${5 + ((i * 7) % 4) * 3}px`,
                opacity: speaking ? 1 : 0.5,
                animationDelay: `${i * 0.06}s`,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
