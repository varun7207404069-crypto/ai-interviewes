import { NextRequest, NextResponse } from 'next/server';
import { localDb } from '@/lib/localDb';
import crypto from 'crypto';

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

    // Apply sorting
    const order = searchParams.get('order');
    if (order) {
      const parts = order.split(',')[0].split('.');
      const col = parts[0];
      const desc = parts[1] === 'desc';
      rows.sort((a, b) => {
        const va = a[col] ?? '';
        const vb = b[col] ?? '';
        if (va < vb) return desc ? 1 : -1;
        if (va > vb) return desc ? -1 : 1;
        return 0;
      });
    }

    // Apply joins if requested in select
    const select = searchParams.get('select') || '*';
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
