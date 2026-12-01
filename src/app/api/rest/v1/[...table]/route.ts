import { NextRequest, NextResponse } from 'next/server';
import { localDb } from '@/lib/localDb';
import crypto from 'crypto';

function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return next;
}

/**
 * Ensures `recruiter_availability` always has real-time upcoming slots in localDb
 * instead of stale expired seed dates from past days.
 */
function ensureLiveRecruiterSlots(rows: any[]): any[] {
  const now = new Date();
  const todayStr = toLocalDateStr(now);
  const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const hasFutureAvailable = rows.some(
    (r) =>
      r.status === 'available' &&
      typeof r.slot_date === 'string' &&
      (r.slot_date > todayStr || (r.slot_date === todayStr && String(r.start_time || '') > nowHHMM))
  );

  if (hasFutureAvailable) {
    return rows;
  }

  const profiles = localDb.getTable('user_profiles');
  const defaultRecruiter =
    profiles.find((p: any) => p.email === 'recruiter@test.ai') ||
    profiles.find((p: any) => p.role === 'recruiter') ||
    profiles[0];
  const recruiterId = defaultRecruiter?.id || 'c1a4c634-442e-422e-b329-05f4ba94380c';

  const day1 = toLocalDateStr(addDays(now, 1));
  const day2 = toLocalDateStr(addDays(now, 2));
  const day3 = toLocalDateStr(addDays(now, 3));

  const candidateTodaySlots = [
    { start: '11:00', end: '11:30', duration: 30, notes: 'Technical Screening' },
    { start: '14:30', end: '15:00', duration: 30, notes: 'Technical Interview Discussion' },
    { start: '16:00', end: '16:30', duration: 30, notes: 'System Design Round' },
    { start: '17:30', end: '18:15', duration: 45, notes: 'Full Stack Coding Assessment' },
  ].filter((s) => s.start > nowHHMM);

  const nowIso = now.toISOString();
  const generated: any[] = [];

  candidateTodaySlots.forEach((s, idx) => {
    generated.push({
      id: crypto.randomUUID(),
      recruiter_id: recruiterId,
      slot_date: todayStr,
      start_time: s.start,
      end_time: s.end,
      duration_minutes: s.duration,
      status: 'available',
      notes: s.notes,
      created_at: nowIso,
      updated_at: nowIso,
      _seed_idx: idx,
    });
  });

  const upcomingPlan = [
    { date: day1, start: '10:00', end: '10:30', duration: 30, notes: 'Technical Interview Discussion' },
    { date: day1, start: '14:00', end: '14:45', duration: 45, notes: 'System Design Round' },
    { date: day1, start: '16:30', end: '17:00', duration: 30, notes: 'Behavioral & Role Fit' },
    { date: day2, start: '10:30', end: '11:15', duration: 45, notes: 'Full Stack Coding Assessment' },
    { date: day2, start: '15:00', end: '15:30', duration: 30, notes: 'Final Panel Sync' },
    { date: day3, start: '11:00', end: '11:45', duration: 45, notes: 'Architecture Deep Dive' },
  ];

  for (const item of upcomingPlan) {
    generated.push({
      id: crypto.randomUUID(),
      recruiter_id: recruiterId,
      slot_date: item.date,
      start_time: item.start,
      end_time: item.end,
      duration_minutes: item.duration,
      status: 'available',
      notes: item.notes,
      created_at: nowIso,
      updated_at: nowIso,
    });
  }

  // Keep any booked/cancelled history rows; prune stale unbooked past rows
  const kept = rows.filter(
    (r) => r.status !== 'available' || (typeof r.slot_date === 'string' && r.slot_date >= todayStr)
  );
  const cleaned = generated.map(({ _seed_idx, ...rest }) => rest);
  const nextRows = [...kept, ...cleaned];
  localDb.saveTable('recruiter_availability', nextRows);
  return nextRows;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ table: string[] }> }
) {
  try {
    const { table: tableSegments } = await params;
    const tableName = tableSegments?.[0];

    if (!tableName) {
      return NextResponse.json({ error: 'Table not specified' }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    let rows: any[] = [];
    try {
      rows = [...localDb.getTable(tableName)];
      if (tableName === 'recruiter_availability') {
        rows = ensureLiveRecruiterSlots(rows);
      }
    } catch {
      rows = [];
    }

    // Apply filters from query params
    for (const [key, val] of searchParams.entries()) {
      if (['select', 'order', 'limit', 'offset', 'columns'].includes(key)) continue;

      if (val.startsWith('eq.')) {
        const target = val.slice(3);
        rows = rows.filter((r) => {
          const cell = r[key];
          if (cell === null || cell === undefined) return false;
          if (typeof cell === 'boolean') return String(cell) === target;
          if (typeof cell === 'number') return cell === Number(target);
          return String(cell) === target;
        });
      } else if (val.startsWith('neq.')) {
        const target = val.slice(4);
        rows = rows.filter((r) => String(r[key]) !== target);
      } else if (val.startsWith('gte.')) {
        const target = val.slice(4);
        rows = rows.filter((r) => r[key] !== null && r[key] !== undefined && String(r[key]) >= target);
      } else if (val.startsWith('gt.')) {
        const target = val.slice(3);
        rows = rows.filter((r) => r[key] !== null && r[key] !== undefined && String(r[key]) > target);
      } else if (val.startsWith('lte.')) {
        const target = val.slice(4);
        rows = rows.filter((r) => r[key] !== null && r[key] !== undefined && String(r[key]) <= target);
      } else if (val.startsWith('lt.')) {
        const target = val.slice(3);
        rows = rows.filter((r) => r[key] !== null && r[key] !== undefined && String(r[key]) < target);
      } else if (val.startsWith('in.(') && val.endsWith(')')) {
        const values = val
          .slice(4, -1)
          .split(',')
          .map((s) => s.trim().replace(/^['"]|['"]$/g, ''));
        rows = rows.filter((r) => values.includes(String(r[key])));
      } else if (val === 'is.null') {
        rows = rows.filter((r) => r[key] === null || r[key] === undefined);
      } else if (val === 'is.not.null') {
        rows = rows.filter((r) => r[key] !== null && r[key] !== undefined);
      } else if (val.startsWith('ilike.')) {
        const pattern = val.slice(6).replace(/%/g, '').toLowerCase();
        rows = rows.filter((r) => String(r[key] || '').toLowerCase().includes(pattern));
      }
    }

    // Apply sorting (supports multi-column comma-separated e.g. slot_date.asc,start_time.asc)
    const order = searchParams.get('order');
    if (order) {
      const sortSpecs = order.split(',').map((part) => {
        const [col, dir] = part.trim().split('.');
        return { col, desc: dir === 'desc' };
      });
      rows.sort((a, b) => {
        for (const { col, desc } of sortSpecs) {
          const va = a[col] ?? '';
          const vb = b[col] ?? '';
          if (va < vb) return desc ? 1 : -1;
          if (va > vb) return desc ? -1 : 1;
        }
        return 0;
      });
    }

    // Apply joins if requested in select
    const select = searchParams.get('select') || '*';
    const allProfiles = select.includes('user_profiles(') ? localDb.getTable('user_profiles') : [];
    const allRecruiterProfiles = select.includes('user_profiles(') ? localDb.getTable('recruiter_profiles') : [];

    if (select.includes('candidates(') || select.includes('candidates (*)') || select.includes('candidates.')) {
      const allCandidates = localDb.getTable('candidates');
      rows = rows.map((r) => {
        const cand = allCandidates.find((c) => c.id === r.candidate_id);
        return {
          ...r,
          candidates: cand
            ? {
                id: cand.id,
                name: cand.name,
                email: cand.email,
                avatar_initials: cand.avatar_initials || 'CD',
                role: cand.role || 'Candidate',
                user_id: cand.user_id,
              }
            : null,
        };
      });
    }

    if (select.includes('recruiter_availability(')) {
      const allSlots = localDb.getTable('recruiter_availability');
      rows = rows.map((r) => {
        const slot = allSlots.find((s) => s.id === r.slot_id);
        if (!slot) return { ...r, recruiter_availability: null };
        const prof = allProfiles.find((p: any) => p.id === slot.recruiter_id);
        return {
          ...r,
          recruiter_availability: {
            ...slot,
            ...(select.includes('user_profiles(')
              ? {
                  user_profiles: prof
                    ? { full_name: prof.full_name, email: prof.email }
                    : null,
                }
              : {}),
          },
        };
      });
    } else if (select.includes('user_profiles(')) {
      rows = rows.map((r) => {
        const ownerId = r.recruiter_id || r.created_by || r.user_id;
        const prof = allProfiles.find((p: any) => p.id === ownerId);
        const recProf = allRecruiterProfiles.find((rp: any) => rp.user_id === ownerId);
        return {
          ...r,
          user_profiles: prof
            ? {
                full_name: prof.full_name,
                email: prof.email,
                company_name: prof.company_name || recProf?.company_name || null,
              }
            : null,
        };
      });
    }

    // Apply pagination
    const offset = searchParams.get('offset') ? parseInt(searchParams.get('offset')!, 10) : 0;
    const limit = searchParams.get('limit') ? parseInt(searchParams.get('limit')!, 10) : null;
    if (offset > 0) rows = rows.slice(offset);
    if (limit !== null && limit > 0) rows = rows.slice(0, limit);

    // Accept header single-object check
    const accept = request.headers.get('accept') || '';
    if (accept.includes('vnd.pgrst.object+json')) {
      if (rows.length > 0) {
        return NextResponse.json(rows[0], {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new NextResponse(JSON.stringify(null), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return NextResponse.json(rows, {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Content-Range': `0-${Math.max(0, rows.length - 1)}/${rows.length}`,
      },
    });
  } catch (err: any) {
    console.warn('[REST API GET Error]:', err?.message);
    return NextResponse.json([], { status: 200 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ table: string[] }> }
) {
  try {
    const { table: tableSegments } = await params;
    const tableName = tableSegments?.[0];

    if (!tableName) {
      return NextResponse.json({ error: 'Table not specified' }, { status: 400 });
    }

    const body = await request.json().catch(() => ({}));
    const items = Array.isArray(body) ? body : [body];
    const tableData = localDb.getTable(tableName);
    const now = new Date().toISOString();

    const inserted = items.map((item) => {
      const row = {
        id: item.id || crypto.randomUUID(),
        ...item,
        created_at: item.created_at || now,
        updated_at: now,
      };

      const existingIdx = tableData.findIndex(
        (r) =>
          (row.id && r.id === row.id) ||
          (item.email && r.email?.toLowerCase() === item.email?.toLowerCase())
      );

      if (existingIdx >= 0) {
        tableData[existingIdx] = { ...tableData[existingIdx], ...row };
        return tableData[existingIdx];
      } else {
        tableData.push(row);
        return row;
      }
    });

    localDb.saveTable(tableName, tableData);

    const prefer = request.headers.get('prefer') || '';
    if (prefer.includes('return=representation')) {
      return NextResponse.json(Array.isArray(body) ? inserted : inserted[0], {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new NextResponse(null, { status: 201 });
  } catch (err: any) {
    console.warn('[REST API POST Error]:', err?.message);
    return NextResponse.json({ error: 'Insert failed' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ table: string[] }> }
) {
  try {
    const { table: tableSegments } = await params;
    const tableName = tableSegments?.[0];

    if (!tableName) {
      return NextResponse.json({ error: 'Table not specified' }, { status: 400 });
    }

    const body = await request.json().catch(() => ({}));
    const { searchParams } = new URL(request.url);
    const tableData = localDb.getTable(tableName);
    const now = new Date().toISOString();

    const updated: any[] = [];
    tableData.forEach((row, i) => {
      let matches = true;
      for (const [key, val] of searchParams.entries()) {
        if (['select', 'order', 'limit', 'offset'].includes(key)) continue;
        if (val.startsWith('eq.')) {
          if (String(row[key]) !== val.slice(3)) matches = false;
        }
      }
      if (matches) {
        tableData[i] = { ...row, ...body, updated_at: now };
        updated.push(tableData[i]);
      }
    });

    localDb.saveTable(tableName, tableData);
    return NextResponse.json(updated, { status: 200 });
  } catch (err: any) {
    console.warn('[REST API PATCH Error]:', err?.message);
    return new NextResponse(null, { status: 204 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ table: string[] }> }
) {
  try {
    const { table: tableSegments } = await params;
    const tableName = tableSegments?.[0];

    if (!tableName) {
      return NextResponse.json({ error: 'Table not specified' }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    let tableData = localDb.getTable(tableName);

    tableData = tableData.filter((row) => {
      let matches = true;
      for (const [key, val] of searchParams.entries()) {
        if (['select', 'order', 'limit', 'offset'].includes(key)) continue;
        if (val.startsWith('eq.')) {
          if (String(row[key]) !== val.slice(3)) matches = false;
        }
      }
      return !matches;
    });

    localDb.saveTable(tableName, tableData);
    return new NextResponse(null, { status: 204 });
  } catch (err: any) {
    console.warn('[REST API DELETE Error]:', err?.message);
    return new NextResponse(null, { status: 204 });
  }
}

export async function HEAD(
  request: NextRequest,
  { params }: { params: Promise<{ table: string[] }> }
) {
  try {
    const getRes = await GET(request, { params });
    return new NextResponse(null, {
      status: getRes.status,
      headers: getRes.headers,
    });
  } catch {
    return new NextResponse(null, { status: 200 });
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      Allow: 'GET, HEAD, POST, PATCH, DELETE, OPTIONS',
    },
  });
}
