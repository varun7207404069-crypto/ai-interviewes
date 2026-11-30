/**
 * Single source of truth for credit SKUs.
 * UI, admit gate, and pricing pages must import from here — do not duplicate.
 */

export const CREDIT_COSTS = {
  aiInterview: 5,
  codingAssessment: 2,
  resumeAnalysis: 1,
  resumeBuilder: 1,
  atsScoring: 1,
  mockInterview20: 3,
  mockInterview30: 5,
  mockInterview45: 7,
  mockInterview60: 10,
  premiumAssessment: 2,
  lsrwSession: 1,
} as const;

export type CreditOperation = keyof typeof CREDIT_COSTS;

export const OPERATION_LABELS: Record<CreditOperation, string> = {
  aiInterview: 'AI Interview',
  codingAssessment: 'Coding Assessment',
  resumeAnalysis: 'Resume Analysis',
  resumeBuilder: 'AI Resume Builder',
  atsScoring: 'ATS Score Check',
  mockInterview20: 'Mock Interview (20 min)',
  mockInterview30: 'Mock Interview (30 min)',
  mockInterview45: 'Mock Interview (45 min)',
  mockInterview60: 'Mock Interview (60 min)',
  premiumAssessment: 'Premium Assessment',
  lsrwSession: 'LSRW Practice Session',
};

export const INTERVIEW_DURATION_OPERATIONS: Record<20 | 30 | 45 | 60, CreditOperation> = {
  20: 'mockInterview20',
  30: 'mockInterview30',
  45: 'mockInterview45',
  60: 'mockInterview60',
};

export const ALLOWED_INTERVIEW_DURATIONS = [20, 30, 45, 60] as const;
export type InterviewDurationMinutes = (typeof ALLOWED_INTERVIEW_DURATIONS)[number];

export function isAllowedInterviewDuration(n: number): n is InterviewDurationMinutes {
  return (ALLOWED_INTERVIEW_DURATIONS as readonly number[]).includes(n);
}

export function creditCostForDuration(durationMinutes: number): {
  credits: number;
  feature: CreditOperation;
} {
  const op =
    INTERVIEW_DURATION_OPERATIONS[durationMinutes as InterviewDurationMinutes] ?? 'mockInterview30';
  return { credits: CREDIT_COSTS[op], feature: op };
}
