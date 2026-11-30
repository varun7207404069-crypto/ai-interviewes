import { sql } from './db';

export async function initializeDatabaseTables() {
  await sql`
    CREATE EXTENSION IF NOT EXISTS "pgcrypto";
  `;

  // 1. Users table with secure password_hash and role
  await sql`
    CREATE TABLE IF NOT EXISTS public.users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'candidate',
      avatar_initials TEXT,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );
  `;

  // 2. User Profiles (compatible with existing platform queries)
  await sql`
    CREATE TABLE IF NOT EXISTS public.user_profiles (
      id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
      email TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'candidate',
      avatar_initials TEXT,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );
  `;

  // 3. Candidate Profiles / Candidates
  await sql`
    CREATE TABLE IF NOT EXISTS public.candidates (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL DEFAULT '',
      department TEXT,
      skills TEXT[] DEFAULT '{}',
      experience_level TEXT,
      education TEXT,
      resume_url TEXT,
      avatar_initials TEXT,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );
  `;

  // 4. Recruiter Profiles
  await sql`
    CREATE TABLE IF NOT EXISTS public.recruiter_profiles (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
      company_name TEXT NOT NULL,
      designation TEXT,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );
  `;

  // 5. Interview Sessions
  await sql`
    CREATE TABLE IF NOT EXISTS public.interviews (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      candidate_id UUID REFERENCES public.candidates(id) ON DELETE CASCADE,
      recruiter_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
      role TEXT NOT NULL,
      company TEXT NOT NULL DEFAULT 'AI Smart Interviewer',
      department TEXT,
      interview_type TEXT NOT NULL DEFAULT 'technical',
      status TEXT NOT NULL DEFAULT 'scheduled',
      scheduled_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      completed_at TIMESTAMPTZ,
      duration_minutes INTEGER,
      question_count INTEGER DEFAULT 0,
      answered_count INTEGER DEFAULT 0,
      overall_score INTEGER,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );
  `;

  // 6. Interview Questions
  await sql`
    CREATE TABLE IF NOT EXISTS public.interview_questions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      interview_id UUID NOT NULL REFERENCES public.interviews(id) ON DELETE CASCADE,
      question_text TEXT NOT NULL,
      candidate_answer TEXT,
      evaluation TEXT,
      score INTEGER,
      question_order INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );
  `;

  // Indexes for performance
  await sql`CREATE INDEX IF NOT EXISTS idx_users_email ON public.users(email);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_candidates_user_id ON public.candidates(user_id);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_recruiter_profiles_user ON public.recruiter_profiles(user_id);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_interviews_candidate ON public.interviews(candidate_id);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_interview_questions_interview ON public.interview_questions(interview_id);`;

  return { success: true };
}
