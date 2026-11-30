'use client';
import {
  Trophy, TrendingUp, Minus, Crown, Medal, Filter, Search, Loader2, Users,
} from 'lucide-react';
import { useState, useEffect, useCallback, useMemo } from 'react';
import DaylightLoader from '@/components/ui/DaylightLoader';

type TimeRange = 'today' | 'week' | 'month' | 'all';

interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  initials: string;
  points: number;
  isCurrentUser?: boolean;
  updatedAt?: string;
}

const TIME_LABELS: Record<TimeRange, string> = {
  today: 'Today',
  week: 'This Week',
  month: 'This Month',
  all: 'All Time',
};

function RankIcon({ rank }: { rank: number }) {
  if (rank === 1) return <Crown size={14} className="text-amber-400" />;
  if (rank === 2) return <Medal size={14} className="text-ink-3" />;
  if (rank === 3) return <Medal size={14} className="text-amber-600" />;
  return <span className="text-xs font-700 text-muted-foreground">#{rank}</span>;
}

export function LeaderboardContent() {
  const [timeRange, setTimeRange] = useState<TimeRange>('all');
  const [search, setSearch] = useState('');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [yourRank, setYourRank] = useState<number | null>(null);
  const [yourPoints, setYourPoints] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/leaderboard?period=${timeRange}`);
      if (res.status === 401) {
        setError('Sign in to view the leaderboard.');
        setEntries([]);
        return;
      }
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Failed to load leaderboard');
        setEntries([]);
        return;
      }
      setEntries(json.entries || []);
      setYourRank(json.yourRank ?? null);
      setYourPoints(json.yourPoints ?? 0);
    } catch {
      setError('Failed to load leaderboard');
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [timeRange]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!search.trim()) return entries;
    const q = search.toLowerCase();
    return entries.filter((e) => e.name.toLowerCase().includes(q));
  }, [entries, search]);

  const top3 = filtered.slice(0, 3);
  const currentUser = entries.find((e) => e.isCurrentUser);

  return (
    <div className="space-y-6 fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <p className="text-[14px] text-ink-2">Ranked by points earned from interviews and practice, {TIME_LABELS[timeRange].toLowerCase()}.</p>
        <div className="flex items-center gap-1 bg-muted rounded-xl p-1 self-start sm:self-auto">
          {(Object.keys(TIME_LABELS) as TimeRange[]).map((t) => (
            <button
              key={t}
              onClick={() => setTimeRange(t)}
              className={[
                'px-3 py-1.5 rounded-lg text-xs font-600 transition-all',
                timeRange === t ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
              ].join(' ')}
            >
              {TIME_LABELS[t]}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {error}
        </div>
      )}

      <div className="flex items-center gap-2 bg-card border border-border rounded-xl px-3 py-2.5 max-w-md">
        <Search size={14} className="text-muted-foreground" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search candidates..."
          className="flex-1 text-sm outline-none bg-transparent text-foreground placeholder-ink-3"
        />
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <DaylightLoader size="lg" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 border border-dashed border-border rounded-2xl">
          <Users size={36} className="text-ink-3 mx-auto mb-3" />
          <p className="text-sm font-600 text-muted-foreground">No leaderboard scores yet</p>
          <p className="text-xs text-muted-foreground mt-1">
            Scores appear here once candidates earn points on the platform.
          </p>
        </div>
      ) : (
        <>
          {top3.length >= 1 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {top3.map((entry) => (
                <div key={entry.userId} className="surface p-5 flex items-center gap-4">
                  <span className={`w-8 text-[20px] font-600 tabular-nums ${entry.rank === 1 ? 'text-primary' : 'text-ink-3'}`}>{entry.rank}</span>
                  <span className="w-10 h-10 rounded-full bg-muted text-ink-2 grid place-items-center text-[13px] font-600 shrink-0">{entry.initials}</span>
                  <span className="min-w-0">
                    <span className="block text-[14px] font-600 text-foreground truncate">{entry.name}</span>
                    <span className="block text-[13px] text-muted-foreground tabular-nums">{entry.points.toLocaleString('en-IN')} points</span>
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 bg-card border border-border rounded-2xl overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-muted text-[10px] uppercase tracking-wide text-muted-foreground">
                    <th className="text-left px-4 py-3 font-600">Rank</th>
                    <th className="text-left px-4 py-3 font-600">Candidate</th>
                    <th className="text-right px-4 py-3 font-600">Points</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((e) => (
                    <tr
                      key={e.userId}
                      className={[
                        'border-t border-border',
                        e.isCurrentUser ? 'bg-primary-soft' : '',
                      ].join(' ')}
                    >
                      <td className="px-4 py-3">
                        <RankIcon rank={e.rank} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-ink text-white text-[10px] font-700 flex items-center justify-center">
                            {e.initials}
                          </div>
                          <span className="font-600 text-foreground">
                            {e.name}
                            {e.isCurrentUser ? ' (You)' : ''}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-700 text-foreground">
                        {e.points.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-4">
              <div className="bg-card border border-border rounded-2xl p-5">
                <h3 className="text-sm font-700 text-foreground mb-3 flex items-center gap-2">
                  <TrendingUp size={14} className="text-primary" /> Your Stats
                </h3>
                {currentUser || yourRank != null ? (
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Rank</span>
                      <span className="font-700 text-foreground">
                        {yourRank != null ? `#${yourRank}` : '—'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Points</span>
                      <span className="font-700 text-foreground">{yourPoints.toLocaleString()}</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    You don&apos;t have a score for this period yet.
                  </p>
                )}
              </div>
              <div className="bg-card border border-border rounded-2xl p-5">
                <h3 className="text-sm font-700 text-foreground mb-2 flex items-center gap-2">
                  <Filter size={14} /> Period
                </h3>
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <Minus size={12} /> Showing {filtered.length} of {entries.length} ranked
                </p>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
