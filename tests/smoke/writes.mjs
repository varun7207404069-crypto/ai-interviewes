// Core write paths as a recruiter (real CSRF handling). Everything created is deleted afterwards.
import { USERS, env, signIn, api, rest, reporter } from './lib.mjs';

const r = reporter('Write paths');
const recruiter = await signIn(USERS.recruiter);
const created = {};
const idOf = (j) => j?.data?.id ?? j?.id;

try {
  let res = await api(recruiter, 'POST', '/api/job-postings', {
    title: 'Smoke Test Engineer', department: 'Engineering', location: 'Remote', employment_type: 'full_time', description: 'Smoke', requirements: 'None',
  });
  created.job = idOf(res.json);
  r.check('recruiter creates job posting', res.status === 201, res.status === 201 ? '' : JSON.stringify(res.json).slice(0, 160));

  res = await api(recruiter, 'POST', '/api/questions', { text: 'Smoke: explain closures in JavaScript.', category: 'Technical', difficulty: 'Medium', technology: 'JavaScript' });
  created.question = idOf(res.json);
  r.check('recruiter creates question', res.status === 201, res.status === 201 ? '' : JSON.stringify(res.json).slice(0, 160));

  res = await api(recruiter, 'GET', '/api/candidates');
  const candidateId = (res.json?.data ?? res.json?.candidates ?? [])[0]?.id;
  r.check('recruiter lists candidates', res.status === 200 && !!candidateId);

  if (candidateId) {
    res = await api(recruiter, 'POST', '/api/interviews', {
      candidate_id: candidateId, role: 'Frontend Developer', company: 'Smoke Co', department: 'Engineering', interview_type: 'technical',
      scheduled_at: new Date(Date.now() + 86400000).toISOString(), question_count: 5,
    });
    created.interview = idOf(res.json);
    r.check('recruiter schedules interview (owner defaults to caller)', res.status === 201 && res.json?.data?.recruiter_id === recruiter.user.id);
    if (created.interview) {
      res = await api(recruiter, 'PATCH', `/api/interviews/${created.interview}`, { status: 'in_progress' });
      r.check('recruiter updates own interview', res.status === 200, res.status === 200 ? '' : JSON.stringify(res.json).slice(0, 160));
    }
  }

  if (env.OPENAI_API_KEY) {
    res = await api(recruiter, 'POST', '/api/ai/chat-completion', { provider: 'OPEN_AI', model: 'gpt-4o-mini', messages: [{ role: 'user', content: 'Reply with OK' }] });
    r.check('AI chat completion', res.status === 200, res.status === 200 ? '' : JSON.stringify(res.json).slice(0, 160));
  } else {
    console.log('(AI checks skipped: OPENAI_API_KEY not configured)');
  }
} finally {
  if (created.interview) await rest('DELETE', `interviews?id=eq.${created.interview}`);
  if (created.question) await rest('DELETE', `questions?id=eq.${created.question}`);
  if (created.job) await rest('DELETE', `job_postings?id=eq.${created.job}`);
}
r.done();
