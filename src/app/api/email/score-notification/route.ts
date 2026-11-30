import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { sendScoreNotificationEmail } from '@/lib/services/emailService';

/**
 * POST /api/email/score-notification
 * Sends score notification after interview completion.
 * Body: { interviewId: string }
 * Allowed for the interview's candidate and for staff.
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { interviewId } = await request.json();
    if (!interviewId) {
      return NextResponse.json({ error: 'interviewId required' }, { status: 400 });
    }

    const { data: interview, error: iErr } = await supabase
      .from('interviews')
      .select('id, role, interview_type, overall_score, candidates(name, email, user_id)')
      .eq('id', interviewId)
      .single();

    if (iErr || !interview) {
      return NextResponse.json({ error: 'Interview not found' }, { status: 404 });
    }

    const rawCandidate = (interview as { candidates?: unknown }).candidates;
    const candidate = (Array.isArray(rawCandidate) ? rawCandidate[0] : rawCandidate) as
      | { name: string | null; email: string | null; user_id: string | null }
      | null
      | undefined;

    if (candidate?.user_id !== user.id) {
      const { data: profile } = await supabase.from('user_profiles').select('role').eq('id', user.id).maybeSingle();
      if (!profile || profile.role === 'candidate') {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    }

    if (!candidate?.email) {
      return NextResponse.json({ error: 'No email for candidate' }, { status: 400 });
    }

    const { data: result } = await supabase
      .from('interview_results')
      .select('final_score, recommendation, competencies')
      .eq('interview_id', interviewId)
      .maybeSingle();

    const score = result?.final_score ?? interview.overall_score ?? 0;

    await sendScoreNotificationEmail(
      candidate.email,
      candidate.name || 'Candidate',
      score,
      interview.role || interview.interview_type || 'Interview',
      {
        recommendation: result?.recommendation ?? undefined,
        competencies: result?.competencies ?? undefined,
        resultsUrl: `${process.env.NEXT_PUBLIC_SITE_URL}/interview-results`,
      }
    );

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
