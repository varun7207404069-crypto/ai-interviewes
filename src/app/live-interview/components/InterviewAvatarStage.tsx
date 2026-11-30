'use client';
import React, { useEffect, useRef, useState } from 'react';
import { setSpeechDriver, expectSpeechDriver } from '@/lib/ai/elevenLabsTTS';
import type { VoiceState } from './LiveInterviewScreen';

/* The avatar is a set of plain browser scripts served from /public/avatar. */
const SCRIPTS = [
  '/avatar/interview-avatar.js',
  '/avatar/cmudict.js',
  '/avatar/interview-avatar-photo.js',
  '/avatar/interviewer.photo.js',
];

let scriptsPromise: Promise<void> | null = null;

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[data-avatar-src="${src}"]`);
    if (existing?.dataset.loaded === '1') return resolve();
    const el = existing ?? document.createElement('script');
    el.addEventListener('load', () => { el.dataset.loaded = '1'; resolve(); }, { once: true });
    el.addEventListener('error', () => reject(new Error(`Could not load ${src}`)), { once: true });
    if (!existing) {
      el.src = src;
      el.async = false;
      el.dataset.avatarSrc = src;
      document.head.appendChild(el);
    }
  });
}

function loadAvatarScripts() {
  if (!scriptsPromise) {
    scriptsPromise = SCRIPTS.reduce((p, src) => p.then(() => loadScript(src)), Promise.resolve()).catch((err) => {
      scriptsPromise = null;
      throw err;
    });
  }
  return scriptsPromise;
}

/** A browser voice that suits the interviewer, for when generated speech is unavailable. */
function pickVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const english = voices.filter((v) => /^en/i.test(v.lang));
  const prefer = [
    /neerja|heera|swara|veena|lekha/i,
    /female.*india|india.*female/i,
    /sonia|libby|aria|jenny|zira|samantha|karen|moira|google uk english female/i,
    /female/i,
  ];
  for (const re of prefer) {
    const hit = english.find((v) => re.test(v.name));
    if (hit) return hit;
  }
  return english.find((v) => /en-IN/i.test(v.lang)) ?? null;
}

interface InterviewAvatarStageProps {
  voiceState: VoiceState;
  /** Called once with the interviewer's name when the avatar is on screen, or null if it could not start */
  onReady?: (name: string | null) => void;
  className?: string;
}

/**
 * The talking interviewer. Registers itself as the app's speaker so every
 * question is lip-synced, and follows the interview state (listening while the
 * candidate answers, thinking while the next question is prepared).
 */
export default function InterviewAvatarStage({ voiceState, onReady, className = '' }: InterviewAvatarStageProps) {
  const holder = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const avatarRef = useRef<any>(null);
  const [ready, setReady] = useState(false);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let avatar: any = null;
    const loaded = expectSpeechDriver();

    loadAvatarScripts()
      .then(async () => {
        if (cancelled || !holder.current) return;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const w = window as any;
        const photo = w.InterviewAvatarPhotos?.interviewer;
        if (!w.InterviewAvatar || !photo) throw new Error('Avatar scripts did not register');

        avatar = new w.InterviewAvatar(holder.current, { photo, rate: 0.95 });
        avatarRef.current = avatar;

        let voice: SpeechSynthesisVoice | null = null;
        try {
          const voices: SpeechSynthesisVoice[] = await w.InterviewAvatar.getVoices();
          voice = pickVoice(voices || []);
        } catch { /* default voice */ }
        if (cancelled) return;

        setSpeechDriver({
          playAudio: (audio) => avatar.playAudio(audio),
          speak: (text) => avatar.speak(text, voice ? { voice, rate: 0.95 } : { rate: 0.95 }),
          stop: () => avatar.stop(),
        });
        setReady(true);
        onReadyRef.current?.(photo.name || 'Your interviewer');
      })
      .catch((err) => {
        console.warn('Interviewer avatar unavailable:', err);
        if (!cancelled) onReadyRef.current?.(null);
      })
      .finally(loaded);

    return () => {
      cancelled = true;
      loaded();
      setSpeechDriver(null);
      try { avatar?.destroy(); } catch { /* ignore */ }
      avatarRef.current = null;
    };
  }, []);

  // Follow the interview: attentive while the candidate answers, thinking while we work
  useEffect(() => {
    const avatar = avatarRef.current;
    if (!ready || !avatar) return;
    try {
      if (voiceState === 'listening' || voiceState === 'candidate_speaking') {
        avatar.listen();
      } else if (voiceState === 'processing' || voiceState === 'thinking' || voiceState === 'generating') {
        if (avatar.state === 'listening') avatar.stopListening();
        avatar.think(6000);
      } else if (voiceState === 'idle') {
        if (avatar.state === 'listening') avatar.stopListening();
      } else if (voiceState === 'completed') {
        avatar.express('smile', 4000);
      }
    } catch { /* the avatar is decorative here; never block the interview */ }
  }, [voiceState, ready]);

  return (
    <div
      ref={holder}
      aria-hidden="true"
      className={`absolute inset-0 transition-opacity duration-700 ${ready ? 'opacity-100' : 'opacity-0'} ${className}`}
    />
  );
}
