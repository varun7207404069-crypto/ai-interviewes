-- Demo data for local development. Applied by `supabase db reset` and safe to re-run
-- (fixed ids + ON CONFLICT DO NOTHING). Test accounts come from the
-- 20260906000000_seed_test_users migration (password TestPass@123).
-- Dates are relative to now() so dashboards always show recent activity.

-- recruiter@test.ai owns the seeded jobs, interviews and slots
\set recruiter '''00000001-0000-0000-0000-000000000004'''
\set superadmin '''00000001-0000-0000-0000-000000000001'''

INSERT INTO public.institutions (id, name, email, contact_person, phone, website, status, total_seats, used_seats, plan, admin_email, approved_by, approved_at)
VALUES
  ('a1000000-0000-4000-8000-000000000001', 'Riverside Institute of Technology', 'placements@rit.example.edu', 'Dr. Meera Iyer', '+91 80 4000 1001', 'https://rit.example.edu', 'approved', 500, 142, 'Enterprise', 'instadmin@test.ai', :superadmin, now() - interval '60 days'),
  ('a1000000-0000-4000-8000-000000000002', 'Lakeview College of Engineering', 'tpo@lakeview.example.edu', 'Prof. Arjun Rao', '+91 44 4000 2002', 'https://lakeview.example.edu', 'approved', 200, 61, 'Pro', NULL, :superadmin, now() - interval '30 days'),
  ('a1000000-0000-4000-8000-000000000003', 'Hillcrest School of Management', 'careers@hillcrest.example.edu', 'Ms. Kavya Nair', '+91 22 4000 3003', NULL, 'pending', 0, 0, 'Basic', NULL, NULL, NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.courses (id, title, description, level, duration_hours, is_published)
VALUES
  ('a2000000-0000-4000-8000-000000000001', 'Data Structures & Algorithms', 'Arrays, trees, graphs and dynamic programming with interview-style problems.', 'Intermediate', 24, true),
  ('a2000000-0000-4000-8000-000000000002', 'System Design Fundamentals', 'Scalability, caching, queues and designing common services end to end.', 'Advanced', 16, true),
  ('a2000000-0000-4000-8000-000000000003', 'Communicating in Interviews', 'Structuring answers with STAR, handling follow-ups and thinking aloud.', 'Beginner', 6, true),
  ('a2000000-0000-4000-8000-000000000004', 'Modern React', 'Hooks, state management, performance and testing for frontend roles.', 'Intermediate', 12, false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.company_packs (id, company_name, title, description, credit_cost, is_published)
VALUES
  ('a3000000-0000-4000-8000-000000000001', 'Northwind Systems', 'Northwind SDE-1 Prep', 'Aptitude, coding and HR rounds modelled on Northwind''s campus process.', 20, true),
  ('a3000000-0000-4000-8000-000000000002', 'Contoso Cloud', 'Contoso Cloud Engineer Track', 'Cloud fundamentals, Linux and troubleshooting scenarios.', 25, true),
  ('a3000000-0000-4000-8000-000000000003', 'Fabrikam Analytics', 'Fabrikam Data Analyst Pack', 'SQL, statistics and case-study style questions.', 15, true),
  ('a3000000-0000-4000-8000-000000000004', 'Tailspin Finance', 'Tailspin Graduate Program', 'Managerial and behavioural rounds for the graduate program.', 10, false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.job_postings (id, title, department, location, employment_type, description, requirements, salary_min, salary_max, is_active, created_by, created_at)
VALUES
  ('a4000000-0000-4000-8000-000000000001', 'Backend Engineer', 'Engineering', 'Bengaluru (Hybrid)', 'full_time', 'Build and operate APIs for our interview platform.', 'Node.js or Go, SQL, 2+ years', 1200000, 2200000, true, :recruiter, now() - interval '20 days'),
  ('a4000000-0000-4000-8000-000000000002', 'Data Analyst Intern', 'Analytics', 'Remote', 'internship', 'Analyse hiring funnels and build dashboards.', 'SQL, spreadsheets, curiosity', 25000, 40000, true, :recruiter, now() - interval '12 days'),
  ('a4000000-0000-4000-8000-000000000003', 'Frontend Engineer', 'Engineering', 'Pune', 'full_time', 'Own the candidate-facing web app.', 'React, TypeScript, accessibility', 1000000, 1800000, true, :recruiter, now() - interval '5 days')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.questions (id, text, category, difficulty, technology, is_active)
VALUES
  ('a5000000-0000-4000-8000-000000000001', 'Explain the difference between a process and a thread.', 'Technical', 'Easy', 'Operating Systems', true),
  ('a5000000-0000-4000-8000-000000000002', 'How would you design a URL shortener that handles 10k writes per second?', 'Architecture', 'Hard', 'System Design', true),
  ('a5000000-0000-4000-8000-000000000003', 'What happens when you type a URL into the browser and press enter?', 'Technical', 'Medium', 'Networking', true),
  ('a5000000-0000-4000-8000-000000000004', 'Tell me about a time you disagreed with a teammate. How did you resolve it?', 'Behavioral', 'Medium', NULL, true),
  ('a5000000-0000-4000-8000-000000000005', 'Find the longest substring without repeating characters.', 'Problem Solving', 'Medium', 'Algorithms', true),
  ('a5000000-0000-4000-8000-000000000006', 'Why do you want to join our company?', 'HR', 'Easy', NULL, true),
  ('a5000000-0000-4000-8000-000000000007', 'How would you handle a team member who keeps missing deadlines?', 'Managerial', 'Medium', NULL, true),
  ('a5000000-0000-4000-8000-000000000008', 'A production database is slow during peak hours. Walk me through your investigation.', 'Situational', 'Hard', 'Databases', true),
  ('a5000000-0000-4000-8000-000000000009', 'Explain how React decides when to re-render a component.', 'Technical', 'Medium', 'React', true),
  ('a5000000-0000-4000-8000-000000000010', 'Describe a project you are proud of and your exact contribution.', 'Experience', 'Easy', NULL, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.candidates (id, name, email, role, department, experience_level, avatar_initials)
VALUES
  ('a6000000-0000-4000-8000-000000000001', 'Rohan Mehta', 'rohan.mehta@example.com', 'Backend Engineer', 'Engineering', 'Mid', 'RM'),
  ('a6000000-0000-4000-8000-000000000002', 'Ananya Gupta', 'ananya.gupta@example.com', 'Frontend Engineer', 'Engineering', 'Junior', 'AG'),
  ('a6000000-0000-4000-8000-000000000003', 'Vikram Singh', 'vikram.singh@example.com', 'Data Analyst Intern', 'Analytics', 'Entry', 'VS'),
  ('a6000000-0000-4000-8000-000000000004', 'Sneha Reddy', 'sneha.reddy@example.com', 'Backend Engineer', 'Engineering', 'Senior', 'SR'),
  ('a6000000-0000-4000-8000-000000000005', 'Karthik Iyer', 'karthik.iyer@example.com', 'Frontend Engineer', 'Engineering', 'Mid', 'KI'),
  ('a6000000-0000-4000-8000-000000000006', 'Fatima Khan', 'fatima.khan@example.com', 'Data Analyst Intern', 'Analytics', 'Entry', 'FK')
ON CONFLICT (id) DO NOTHING;

-- Candidate profile for the candidate@test.ai login, so the candidate dashboards have data
INSERT INTO public.candidates (id, user_id, name, email, role, department, experience_level, avatar_initials)
SELECT 'a6000000-0000-4000-8000-000000000099', '00000001-0000-0000-0000-000000000008', 'Candidate Test', 'candidate@test.ai', 'Backend Engineer', 'Engineering', 'Junior', 'CT'
WHERE NOT EXISTS (SELECT 1 FROM public.candidates WHERE user_id = '00000001-0000-0000-0000-000000000008')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.interviews (id, candidate_id, recruiter_id, job_posting_id, role, company, department, interview_type, status, scheduled_at, completed_at, duration_minutes, question_count, answered_count, overall_score, technical_score, communication_score, role_alignment_score, recommendation, ai_feedback_generated)
VALUES
  ('a7000000-0000-4000-8000-000000000001', 'a6000000-0000-4000-8000-000000000001', :recruiter, 'a4000000-0000-4000-8000-000000000001', 'Backend Engineer', 'Meridian Talent', 'Engineering', 'technical', 'evaluated', now() - interval '40 days', now() - interval '40 days' + interval '45 minutes', 45, 8, 8, 82, 85, 78, 83, 'yes', true),
  ('a7000000-0000-4000-8000-000000000002', 'a6000000-0000-4000-8000-000000000002', :recruiter, 'a4000000-0000-4000-8000-000000000003', 'Frontend Engineer', 'Meridian Talent', 'Engineering', 'technical', 'evaluated', now() - interval '33 days', now() - interval '33 days' + interval '40 minutes', 40, 8, 7, 71, 68, 80, 70, 'maybe', true),
  ('a7000000-0000-4000-8000-000000000003', 'a6000000-0000-4000-8000-000000000003', :recruiter, 'a4000000-0000-4000-8000-000000000002', 'Data Analyst Intern', 'Meridian Talent', 'Analytics', 'mixed', 'completed', now() - interval '21 days', now() - interval '21 days' + interval '30 minutes', 30, 6, 6, 64, 60, 70, 63, 'maybe', true),
  ('a7000000-0000-4000-8000-000000000004', 'a6000000-0000-4000-8000-000000000004', :recruiter, 'a4000000-0000-4000-8000-000000000001', 'Backend Engineer', 'Meridian Talent', 'Engineering', 'technical', 'evaluated', now() - interval '14 days', now() - interval '14 days' + interval '50 minutes', 50, 10, 10, 91, 94, 86, 92, 'strong_yes', true),
  ('a7000000-0000-4000-8000-000000000005', 'a6000000-0000-4000-8000-000000000005', :recruiter, 'a4000000-0000-4000-8000-000000000003', 'Frontend Engineer', 'Meridian Talent', 'Engineering', 'behavioral', 'completed', now() - interval '6 days', now() - interval '6 days' + interval '30 minutes', 30, 6, 5, 48, 45, 55, 46, 'no', true),
  ('a7000000-0000-4000-8000-000000000006', 'a6000000-0000-4000-8000-000000000006', :recruiter, 'a4000000-0000-4000-8000-000000000002', 'Data Analyst Intern', 'Meridian Talent', 'Analytics', 'mixed', 'scheduled', now() + interval '2 days', NULL, 30, 6, 0, NULL, NULL, NULL, NULL, NULL, false),
  ('a7000000-0000-4000-8000-000000000007', 'a6000000-0000-4000-8000-000000000001', :recruiter, 'a4000000-0000-4000-8000-000000000001', 'Backend Engineer', 'Meridian Talent', 'Engineering', 'behavioral', 'scheduled', now() + interval '5 days', NULL, 45, 8, 0, NULL, NULL, NULL, NULL, NULL, false)
ON CONFLICT (id) DO NOTHING;

-- Interviews for the candidate@test.ai login (its candidate row id differs between databases)
INSERT INTO public.interviews (id, candidate_id, recruiter_id, job_posting_id, role, company, department, interview_type, status, scheduled_at, completed_at, duration_minutes, question_count, answered_count, overall_score, technical_score, communication_score, role_alignment_score, recommendation, ai_feedback_generated)
SELECT v.id::uuid, c.id, :recruiter, v.job::uuid, v.role, 'Meridian Talent', 'Engineering', v.itype::interview_type, v.status::interview_status,
       now() + v.offset_days * interval '1 day', CASE WHEN v.status = 'evaluated' THEN now() + v.offset_days * interval '1 day' + interval '45 minutes' END,
       v.duration, 8, v.answered, v.overall, v.tech, v.comm, v.align, v.rec::recommendation_type, v.status = 'evaluated'
FROM (VALUES
  ('a7000000-0000-4000-8000-000000000008', 'a4000000-0000-4000-8000-000000000001', 'Backend Engineer', 'technical', 'evaluated', -9, 45, 8, 76, 79, 72, 77, 'yes'),
  ('a7000000-0000-4000-8000-000000000009', 'a4000000-0000-4000-8000-000000000003', 'Frontend Engineer', 'mixed', 'scheduled', 3, 40, 0, NULL, NULL, NULL, NULL, NULL)
) AS v(id, job, role, itype, status, offset_days, duration, answered, overall, tech, comm, align, rec)
CROSS JOIN LATERAL (SELECT id FROM public.candidates WHERE user_id = '00000001-0000-0000-0000-000000000008' ORDER BY created_at LIMIT 1) AS c
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.interview_results (id, interview_id, final_score, recommendation, ai_summary, strengths, improvements, competencies, ai_feedback, transcript_highlights, communication_score, technical_depth_score, answer_feedbacks, weak_areas, improvement_tips)
VALUES
  ('a8000000-0000-4000-8000-000000000001', 'a7000000-0000-4000-8000-000000000001', 82, 'yes',
   'Solid backend fundamentals with clear explanations of trade-offs.',
   '["API design", "SQL indexing"]', '["Caching strategies"]',
   '[{"name":"Technical depth","score":85},{"name":"Communication","score":78},{"name":"Problem solving","score":83}]',
   '[]', '[]', 78, 85,
   '[{"question":"Design a rate limiter","score":84,"feedback":"Good use of token buckets; mention distributed state."}]',
   '["Caching"]', '["Review cache invalidation patterns"]'),
  ('a8000000-0000-4000-8000-000000000002', 'a7000000-0000-4000-8000-000000000002', 71, 'maybe',
   'Strong communicator; React internals need more depth.',
   '["Communication", "UI reasoning"]', '["React reconciliation", "Performance"]',
   '[{"name":"Technical depth","score":68},{"name":"Communication","score":80},{"name":"Problem solving","score":70}]',
   '[]', '[]', 80, 68, '[]', '["React internals"]', '["Study how React schedules renders"]'),
  ('a8000000-0000-4000-8000-000000000004', 'a7000000-0000-4000-8000-000000000004', 91, 'strong_yes',
   'Excellent system design and debugging approach.',
   '["System design", "Debugging", "Ownership"]', '[]',
   '[{"name":"Technical depth","score":94},{"name":"Communication","score":86},{"name":"Problem solving","score":92}]',
   '[]', '[]', 86, 94, '[]', '[]', '[]'),
  ('a8000000-0000-4000-8000-000000000008', 'a7000000-0000-4000-8000-000000000008', 76, 'yes',
   'Good grasp of fundamentals; answers could be more structured.',
   '["Fundamentals", "Honesty about gaps"]', '["Answer structure"]',
   '[{"name":"Technical depth","score":79},{"name":"Communication","score":72},{"name":"Problem solving","score":77}]',
   '[]', '[]', 72, 79,
   '[{"question":"Process vs thread","score":82,"feedback":"Accurate; add an example of shared memory."}]',
   '["Structuring answers"]', '["Use the STAR format for behavioural questions"]')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.placement_drives (id, institution_id, job_posting_id, company_name, role_title, location, package_lpa_min, package_lpa_max, drive_date, status, selected_count, created_by)
VALUES
  ('a9000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001', 'Meridian Talent', 'Backend Engineer', 'Bengaluru', 12, 22, (now() + interval '10 days')::date, 'active', 0, :recruiter),
  ('a9000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000002', 'a4000000-0000-4000-8000-000000000002', 'Meridian Talent', 'Data Analyst Intern', 'Remote', 3, 5, (now() - interval '15 days')::date, 'completed', 0, :recruiter)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.assessments (id, title, description, duration, total_points, status, questions, tags, created_by)
VALUES
  ('aa000000-0000-4000-8000-000000000001', 'Backend Screening Test', 'SQL, APIs and concurrency basics.', 45, 100, 'published',
   '[{"type":"mcq","text":"Which isolation level prevents dirty reads?","options":["Read uncommitted","Read committed","None"],"answer":1,"points":10}]',
   ARRAY['backend', 'sql'], :recruiter),
  ('aa000000-0000-4000-8000-000000000002', 'Analytics Aptitude', 'Statistics and spreadsheet reasoning.', 30, 60, 'published',
   '[{"type":"mcq","text":"Median of 3, 7, 9, 1?","options":["5","7","4"],"answer":0,"points":10}]',
   ARRAY['analytics'], :recruiter)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.recruiter_availability (id, recruiter_id, slot_date, start_time, end_time, duration_minutes, status, notes)
SELECT ('ab000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, :recruiter,
       (current_date + n), '10:00', '10:45', 45, 'available', 'Technical round'
FROM generate_series(1, 6) AS n
ON CONFLICT (id) DO NOTHING;

-- Ensure at most one active subscription per seeded test user before insert
UPDATE public.subscriptions
   SET status = 'cancelled', cancelled_at = now(), updated_at = now()
 WHERE status = 'active'
   AND user_id IN (
     '00000001-0000-0000-0000-000000000001',
     '00000001-0000-0000-0000-000000000002',
     '00000001-0000-0000-0000-000000000003',
     '00000001-0000-0000-0000-000000000004',
     '00000001-0000-0000-0000-000000000005',
     '00000001-0000-0000-0000-000000000006',
     '00000001-0000-0000-0000-000000000007',
     '00000001-0000-0000-0000-000000000008'
   )
   AND id NOT IN (
     'ac000000-0000-4000-8000-000000000001',
     'ac000000-0000-4000-8000-000000000002',
     'ac000000-0000-4000-8000-000000000003',
     'ac000000-0000-4000-8000-000000000004',
     'ac000000-0000-4000-8000-000000000005',
     'ac000000-0000-4000-8000-000000000006',
     'ac000000-0000-4000-8000-000000000007',
     'ac000000-0000-4000-8000-000000000008'
   );

-- Active subscriptions for every seeded test login (admit requires entitlement).
-- Fixed ids so re-seed is idempotent. candidate gets Growth; others Free.
INSERT INTO public.subscriptions (
  id, user_id, plan_id, plan_name, status, billing_cycle,
  price_inr, credits_total, credits_remaining, credits_used, overage_rate_paise,
  current_period_start, current_period_end, renewal_date
)
VALUES
  ('ac000000-0000-4000-8000-000000000001', '00000001-0000-0000-0000-000000000001', 'pro', 'Pro', 'active', 'monthly', 3499, 1000, 1000, 0, 300, date_trunc('month', now()), date_trunc('month', now()) + interval '1 month', date_trunc('month', now()) + interval '1 month'),
  ('ac000000-0000-4000-8000-000000000002', '00000001-0000-0000-0000-000000000002', 'free', 'Free', 'active', 'monthly', 0, 30, 30, 0, 0, date_trunc('month', now()), date_trunc('month', now()) + interval '1 month', date_trunc('month', now()) + interval '1 month'),
  ('ac000000-0000-4000-8000-000000000003', '00000001-0000-0000-0000-000000000003', 'free', 'Free', 'active', 'monthly', 0, 30, 30, 0, 0, date_trunc('month', now()), date_trunc('month', now()) + interval '1 month', date_trunc('month', now()) + interval '1 month'),
  ('ac000000-0000-4000-8000-000000000004', '00000001-0000-0000-0000-000000000004', 'growth', 'Growth', 'active', 'monthly', 1499, 350, 350, 0, 400, date_trunc('month', now()), date_trunc('month', now()) + interval '1 month', date_trunc('month', now()) + interval '1 month'),
  ('ac000000-0000-4000-8000-000000000005', '00000001-0000-0000-0000-000000000005', 'free', 'Free', 'active', 'monthly', 0, 30, 30, 0, 0, date_trunc('month', now()), date_trunc('month', now()) + interval '1 month', date_trunc('month', now()) + interval '1 month'),
  ('ac000000-0000-4000-8000-000000000006', '00000001-0000-0000-0000-000000000006', 'free', 'Free', 'active', 'monthly', 0, 30, 30, 0, 0, date_trunc('month', now()), date_trunc('month', now()) + interval '1 month', date_trunc('month', now()) + interval '1 month'),
  ('ac000000-0000-4000-8000-000000000007', '00000001-0000-0000-0000-000000000007', 'free', 'Free', 'active', 'monthly', 0, 30, 30, 0, 0, date_trunc('month', now()), date_trunc('month', now()) + interval '1 month', date_trunc('month', now()) + interval '1 month'),
  ('ac000000-0000-4000-8000-000000000008', '00000001-0000-0000-0000-000000000008', 'growth', 'Growth', 'active', 'monthly', 1499, 350, 350, 0, 400, date_trunc('month', now()), date_trunc('month', now()) + interval '1 month', date_trunc('month', now()) + interval '1 month')
ON CONFLICT (id) DO NOTHING;
