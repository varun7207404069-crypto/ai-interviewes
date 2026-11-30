export interface PDFResultData {
  candidateName: string;
  role: string;
  company: string;
  interviewDate: string;
  duration: string;
  questionsAnswered: number;
  totalQuestions: number;
  finalScore: number;
  communicationScore: number;
  technicalDepthScore: number;
  recommendation: 'strong_yes' | 'yes' | 'maybe' | 'no' | null;
  interviewId: string;
  competencies?: { name: string; score: number; level: string }[];
  aiFeedback?: { title: string; content: string; type?: string }[];
  answerFeedbacks?: {
    questionNumber: number;
    question: string;
    answerSummary?: string;
    answer?: string;
    score: number;
    feedback?: string;
    strengths?: string[];
    improvements?: string[];
    idealAnswer?: string;
  }[];
  weakAreas?: string[];
  improvementTips?: { area?: string; tip: string; priority?: string }[];
}

export interface PDFMalpracticeData {
  violationType?: string;
  title: string;
  reason: string;
  displayTime: string;
}

const recommendationLabels: Record<string, { label: string; color: string; bg: string }> = {
  strong_yes: { label: 'Strong Hire', color: '#047857', bg: '#ecfdf5' },
  yes: { label: 'Hire', color: '#1d4ed8', bg: '#eff6ff' },
  maybe: { label: 'Consider / Review', color: '#b45309', bg: '#fffbeb' },
  no: { label: 'Decline', color: '#b91c1c', bg: '#fef2f2' },
};

export function generateResultsPDFHtml(
  data: PDFResultData,
  malpractice?: PDFMalpracticeData | null
): string {
  const rec = data.recommendation ? recommendationLabels[data.recommendation] : { label: 'Completed', color: '#1d4ed8', bg: '#eff6ff' };
  const safeDate = data.interviewDate || new Date().toLocaleDateString();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Interview Results Report - ${data.candidateName} (${data.role})</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #1e293b;
      background: #f8fafc;
      padding: 30px;
      font-size: 13px;
      line-height: 1.5;
    }
    .report-container {
      max-width: 900px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 36px 40px;
      box-shadow: 0 4px 20px rgba(0,0,0,0.05);
    }
    .print-actions {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 24px;
      padding-bottom: 16px;
      border-bottom: 1px solid #e2e8f0;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 8px 16px;
      font-size: 13px;
      font-weight: 600;
      border-radius: 8px;
      cursor: pointer;
      text-decoration: none;
      transition: all 0.15s ease;
    }
    .btn-primary {
      background: #2563eb;
      color: #ffffff;
      border: none;
    }
    .btn-primary:hover { background: #1d4ed8; }
    .btn-secondary {
      background: #f1f5f9;
      color: #475569;
      border: 1px solid #cbd5e1;
    }
    .btn-secondary:hover { background: #e2e8f0; }

    /* Header */
    .header-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 28px;
    }
    .brand-title {
      font-size: 22px;
      font-weight: 800;
      color: #0f172a;
      letter-spacing: -0.5px;
    }
    .brand-sub {
      font-size: 12px;
      color: #64748b;
      margin-top: 2px;
    }
    .meta-badge {
      text-align: right;
      font-size: 11px;
      color: #64748b;
    }
    .meta-id {
      font-family: monospace;
      font-size: 10px;
      background: #f1f5f9;
      padding: 2px 6px;
      border-radius: 4px;
      margin-top: 4px;
      display: inline-block;
    }

    /* Candidate Profile Box */
    .profile-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 16px 20px;
      margin-bottom: 24px;
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
    }
    .profile-item label {
      display: block;
      font-size: 11px;
      text-transform: uppercase;
      font-weight: 700;
      color: #64748b;
      margin-bottom: 2px;
    }
    .profile-item span {
      font-size: 14px;
      font-weight: 700;
      color: #0f172a;
    }

    /* Malpractice Warning */
    .malpractice-box {
      background: #fff1f2;
      border: 2px solid #f43f5e;
      border-radius: 10px;
      padding: 18px 20px;
      margin-bottom: 24px;
    }
    .malpractice-title {
      color: #be123c;
      font-size: 15px;
      font-weight: 800;
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 8px;
    }
    .malpractice-desc {
      color: #881337;
      font-size: 12.5px;
      line-height: 1.5;
      margin-bottom: 10px;
    }
    .malpractice-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      padding-top: 10px;
      border-top: 1px solid #fecdd3;
      font-size: 11px;
    }
    .malpractice-grid div span {
      display: block;
      color: #9f1239;
      font-weight: 700;
    }

    /* Scoreboard */
    .score-cards {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 14px;
      margin-bottom: 28px;
    }
    .score-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 16px;
      text-align: center;
    }
    .score-card.highlight {
      background: #f0fdf4;
      border-color: #86efac;
    }
    .score-val {
      font-size: 28px;
      font-weight: 800;
      color: #0f172a;
      line-height: 1;
      margin-bottom: 6px;
    }
    .score-lbl {
      font-size: 11px;
      font-weight: 600;
      color: #64748b;
      text-transform: uppercase;
    }
    .rec-badge {
      display: inline-block;
      padding: 6px 12px;
      border-radius: 20px;
      font-size: 12px;
      font-weight: 700;
    }

    /* Section Styles */
    .section-title {
      font-size: 15px;
      font-weight: 800;
      color: #0f172a;
      margin-bottom: 12px;
      padding-bottom: 6px;
      border-bottom: 2px solid #e2e8f0;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .section-block {
      margin-bottom: 28px;
    }

    /* Table */
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
      font-size: 12.5px;
    }
    th {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      padding: 10px 12px;
      font-weight: 700;
      text-align: left;
      color: #475569;
    }
    td {
      border: 1px solid #e2e8f0;
      padding: 10px 12px;
    }
    tr:nth-child(even) td { background: #fafafa; }

    /* Answers */
    .answer-item {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 14px 16px;
      margin-bottom: 14px;
      page-break-inside: avoid;
    }
    .answer-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
    }
    .question-title {
      font-weight: 700;
      color: #0f172a;
      font-size: 13px;
    }
    .question-score {
      font-weight: 800;
      font-size: 13px;
      padding: 2px 8px;
      border-radius: 4px;
      background: #e2e8f0;
      color: #0f172a;
    }
    .answer-text {
      font-style: italic;
      color: #334155;
      margin-bottom: 8px;
      padding: 6px 10px;
      background: #ffffff;
      border-left: 3px solid #cbd5e1;
      border-radius: 4px;
      font-size: 12px;
    }
    .answer-feedback {
      font-size: 12px;
      color: #475569;
      line-height: 1.5;
    }

    /* Print Styles */
    @media print {
      body {
        background: #ffffff;
        padding: 0;
        font-size: 12px;
      }
      .print-actions { display: none !important; }
      .report-container {
        border: none;
        box-shadow: none;
        padding: 0;
        max-width: 100%;
      }
      @page {
        margin: 12mm 15mm;
        size: A4 portrait;
      }
      .answer-item { page-break-inside: avoid; }
    }
  </style>
</head>
<body>

<div class="report-container">
  <!-- Print Controls -->
  <div class="print-actions">
    <div>
      <span style="font-weight: 700; color: #0f172a;">Print Preview Ready</span>
      <span style="color: #64748b; font-size: 12px; margin-left: 8px;">Save as PDF or Print to paper</span>
    </div>
    <div style="display: flex; gap: 8px;">
      <button class="btn btn-primary" onclick="window.print()">🖨️ Print / Save as PDF</button>
      <button class="btn btn-secondary" onclick="window.close()">Close Window</button>
    </div>
  </div>

  <!-- Header -->
  <div class="header-row">
    <div>
      <div class="brand-title">AI Smart Interviewer</div>
      <div class="brand-sub">Official Candidate Evaluation &amp; Performance Report</div>
    </div>
    <div class="meta-badge">
      <div>Report Generated: ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</div>
      <div class="meta-id">ID: ${data.interviewId || 'LIVE-EVAL'}</div>
    </div>
  </div>

  <!-- Candidate Profile -->
  <div class="profile-card">
    <div class="profile-item">
      <label>Candidate</label>
      <span>${data.candidateName || 'Anonymous Candidate'}</span>
    </div>
    <div class="profile-item">
      <label>Role &amp; Track</label>
      <span>${data.role || 'Software Engineer'}</span>
    </div>
    <div class="profile-item">
      <label>Target Company</label>
      <span>${data.company || 'Technical Evaluation'}</span>
    </div>
    <div class="profile-item">
      <label>Interview Date</label>
      <span>${safeDate}</span>
    </div>
    <div class="profile-item">
      <label>Session Duration</label>
      <span>${data.duration || 'Full Session'}</span>
    </div>
    <div class="profile-item">
      <label>Questions Completed</label>
      <span>${data.questionsAnswered} of ${data.totalQuestions}</span>
    </div>
  </div>

  <!-- Proctoring Malpractice Alert if present -->
  ${malpractice ? `
  <div class="malpractice-box">
    <div class="malpractice-title">
      ⚠️ Interview Disqualified: Academic &amp; Session Integrity Violation
    </div>
    <div class="malpractice-desc">
      <strong>Reason:</strong> ${malpractice.reason || malpractice.title || 'Integrity audit violation detected during live interview.'}
    </div>
    <div class="malpractice-grid">
      <div>Category: <span>${malpractice.title || 'Security Violation'}</span></div>
      <div>Logged At: <span>${malpractice.displayTime || safeDate}</span></div>
      <div>Integrity Score: <span>0 / 100 (Disqualified)</span></div>
    </div>
  </div>
  ` : ''}

  <!-- Score Summary -->
  <div class="score-cards">
    <div class="score-card ${data.finalScore >= 70 ? 'highlight' : ''}">
      <div class="score-val" style="color: ${data.finalScore >= 70 ? '#15803d' : data.finalScore >= 50 ? '#b45309' : '#b91c1c'}">
        ${data.finalScore}
      </div>
      <div class="score-lbl">Overall Score</div>
    </div>
    <div class="score-card">
      <div class="score-val">${data.technicalDepthScore}</div>
      <div class="score-lbl">Technical Depth</div>
    </div>
    <div class="score-card">
      <div class="score-val">${data.communicationScore}</div>
      <div class="score-lbl">Communication</div>
    </div>
    <div class="score-card">
      <div class="rec-badge" style="color: ${rec.color}; background: ${rec.bg}; border: 1px solid ${rec.color}40; margin-top: 6px;">
        ${rec.label}
      </div>
      <div class="score-lbl" style="margin-top: 6px;">AI Recommendation</div>
    </div>
  </div>

  <!-- Competencies Table -->
  ${data.competencies && data.competencies.length > 0 ? `
  <div class="section-block">
    <div class="section-title">Competency Evaluation</div>
    <table>
      <thead>
        <tr>
          <th>Competency Area</th>
          <th style="width: 120px; text-align: center;">Score</th>
          <th style="width: 160px; text-align: center;">Proficiency Level</th>
        </tr>
      </thead>
      <tbody>
        ${data.competencies.map(c => `
          <tr>
            <td><strong>${c.name}</strong></td>
            <td style="text-align: center; font-weight: 700; color: ${c.score >= 70 ? '#15803d' : '#b45309'};">${c.score}/100</td>
            <td style="text-align: center;">
              <span style="font-size: 11px; padding: 2px 8px; border-radius: 12px; background: #f1f5f9; font-weight: 600;">
                ${c.level}
              </span>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  </div>
  ` : ''}

  <!-- AI Feedback & Insights -->
  ${data.aiFeedback && data.aiFeedback.length > 0 ? `
  <div class="section-block">
    <div class="section-title">Evaluator Feedback &amp; Analysis</div>
    ${data.aiFeedback.map(fb => `
      <div style="margin-bottom: 16px;">
        <h4 style="font-size: 13px; font-weight: 700; color: #0f172a; margin-bottom: 6px;">${fb.title}</h4>
        <p style="color: #334155; font-size: 12.5px; line-height: 1.5;">${fb.content}</p>
      </div>
    `).join('')}
  </div>
  ` : ''}

  <!-- Answer-by-Answer Evaluation -->
  ${data.answerFeedbacks && data.answerFeedbacks.length > 0 ? `
  <div class="section-block">
    <div class="section-title">Question-by-Question Detailed Assessment</div>
    ${data.answerFeedbacks.map(ans => `
      <div class="answer-item">
        <div class="answer-header">
          <div class="question-title">Q${ans.questionNumber}: ${ans.question}</div>
          <div class="question-score">Score: ${ans.score}/100</div>
        </div>
        ${(ans.answerSummary || ans.answer) ? `<div class="answer-text">"${ans.answerSummary || ans.answer}"</div>` : ''}
        <div class="answer-feedback">
          ${ans.feedback ? `<p><strong>Feedback:</strong> ${ans.feedback}</p>` : ''}
          ${ans.strengths && ans.strengths.length > 0 ? `
            <p style="margin-top: 4px; color: #15803d;"><strong>Strengths:</strong> ${ans.strengths.join(', ')}</p>
          ` : ''}
          ${ans.improvements && ans.improvements.length > 0 ? `
            <p style="margin-top: 2px; color: #b45309;"><strong>Areas for Improvement:</strong> ${ans.improvements.join(', ')}</p>
          ` : ''}
          ${ans.idealAnswer ? `
            <p style="margin-top: 4px; color: #2563eb; font-size: 11.5px;"><strong>Recommended Approach:</strong> ${ans.idealAnswer}</p>
          ` : ''}
        </div>
      </div>
    `).join('')}
  </div>
  ` : ''}

  <!-- Practice & Growth Tips -->
  ${data.improvementTips && data.improvementTips.length > 0 ? `
  <div class="section-block">
    <div class="section-title">Recommended Preparation &amp; Next Steps</div>
    <ul style="padding-left: 20px; color: #334155; font-size: 12.5px;">
      ${data.improvementTips.map(tip => `
        <li style="margin-bottom: 6px;">
          <strong>[${tip.area || tip.priority || 'Action'}]:</strong> ${tip.tip}
        </li>
      `).join('')}
    </ul>
  </div>
  ` : ''}

  <!-- Footer -->
  <div style="border-top: 1px solid #e2e8f0; padding-top: 14px; margin-top: 30px; display: flex; justify-content: space-between; font-size: 11px; color: #94a3b8;">
    <span>AI Smart Interviewer • Confidential Evaluation Report</span>
    <span>Generated via Verified Evaluation Engine</span>
  </div>
</div>

<script>
  // Automatically trigger print dialog on window open
  window.addEventListener('load', function() {
    setTimeout(function() {
      window.print();
    }, 450);
  });
</script>
</body>
</html>`;
}

export function exportResultsToPDF(
  data: PDFResultData,
  malpractice?: PDFMalpracticeData | null
): void {
  const html = generateResultsPDFHtml(data, malpractice);
  const win = window.open('', '_blank');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
  } else {
    // If popups are blocked by browser, fallback to standard window.print()
    window.print();
  }
}
