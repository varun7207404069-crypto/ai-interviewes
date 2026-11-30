/**
 * Client-side interview session config passed from setup/subject pages
 * into the live interview via sessionStorage.
 */

export const INTERVIEW_SESSION_KEY = 'interview_session_config';

export interface InterviewSessionConfig {
  durationMinutes: 20 | 30 | 45 | 60;
  subjectId?: string;
  subjectName?: string;
  role?: string;
  company?: string;
  questionTarget?: number;
  /** Scheduled interview row — enables capacity hold consume + priority lane. */
  scheduledInterviewId?: string;
  isScheduled?: boolean;
  /** Stable key for admit idempotency (survives double-click / remount). */
  idempotencyKey: string;
  createdAt: number;
}

function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `iv-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const DURATION_QUESTION_TARGETS: Record<number, number> = {
  20: 5,
  30: 8,
  45: 12,
  60: 16,
};

export function questionTargetForDuration(minutes: number): number {
  return DURATION_QUESTION_TARGETS[minutes] ?? 8;
}

export function saveInterviewSessionConfig(
  config: Omit<InterviewSessionConfig, 'createdAt' | 'questionTarget' | 'idempotencyKey'> & {
    questionTarget?: number;
    idempotencyKey?: string;
    scheduledInterviewId?: string;
    isScheduled?: boolean;
  }
): void {
  if (typeof window === 'undefined') return;
  const payload: InterviewSessionConfig = {
    ...config,
    questionTarget: config.questionTarget ?? questionTargetForDuration(config.durationMinutes),
    idempotencyKey: config.idempotencyKey || newIdempotencyKey(),
    scheduledInterviewId: config.scheduledInterviewId,
    isScheduled: Boolean(config.isScheduled || config.scheduledInterviewId),
    createdAt: Date.now(),
  };
  try {
    sessionStorage.setItem(INTERVIEW_SESSION_KEY, JSON.stringify(payload));
  } catch {
    // ignore quota / private mode
  }
}

export function loadInterviewSessionConfig(): InterviewSessionConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(INTERVIEW_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as InterviewSessionConfig;
    if (!parsed?.durationMinutes) return null;
    if (!parsed.idempotencyKey) {
      parsed.idempotencyKey = newIdempotencyKey();
      try {
        sessionStorage.setItem(INTERVIEW_SESSION_KEY, JSON.stringify(parsed));
      } catch {
        // ignore
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearInterviewSessionConfig(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(INTERVIEW_SESSION_KEY);
  } catch {
    // ignore
  }
}
