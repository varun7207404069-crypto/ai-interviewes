-- AI scoring fields written by the interview results screen and read by the
-- results, performance and feedback views.
ALTER TABLE public.interview_results ADD COLUMN IF NOT EXISTS communication_score NUMERIC;
ALTER TABLE public.interview_results ADD COLUMN IF NOT EXISTS technical_depth_score NUMERIC;
ALTER TABLE public.interview_results ADD COLUMN IF NOT EXISTS answer_feedbacks JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.interview_results ADD COLUMN IF NOT EXISTS weak_areas JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.interview_results ADD COLUMN IF NOT EXISTS improvement_tips JSONB NOT NULL DEFAULT '[]'::jsonb;
