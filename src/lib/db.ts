/**
 * PostgreSQL Database Client & Connection Pool
 */
import postgres from 'postgres';

const connectionString =
  process.env.DATABASE_URL || 'postgresql://postgres:postgres@127.0.0.1:5432/ai_smart_interviewer';

export const sql = postgres(connectionString, {
  max: 10,
  idle_timeout: 20,
  connect_timeout: 10,
  onnotice: () => {},
});

export async function checkDatabaseConnection(): Promise<{ ok: boolean; version?: string; error?: string }> {
  try {
    const [result] = await sql`SELECT version()`;
    return { ok: true, version: result?.version };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Database connection failed' };
  }
}
