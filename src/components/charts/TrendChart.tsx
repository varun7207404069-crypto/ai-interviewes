'use client';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Table2, LineChart as LineIcon } from 'lucide-react';

/**
 * Trend chart used across the app. Four forms share one frame:
 *  - area:    one measure with a target zone, average reference and the latest value called out
 *  - lines:   up to four measures, direct end labels, legend toggles, hover focus
 *  - columns: one bar per event plus a rolling average line
 *  - range:   the spread between several measures as a band, with the headline measure on top
 * Every form has a crosshair tooltip (pointer and keyboard) and a table view.
 */

export interface TrendSeries {
  key: string;
  label: string;
  values: (number | null)[];
  /** CSS colour; defaults to the categorical slot for its position */
  color?: string;
}

export interface TrendChartProps {
  labels: string[];
  series: TrendSeries[];
  variant?: 'area' | 'lines' | 'columns' | 'range';
  height?: number;
  yDomain?: [number, number];
  yTicks?: number[];
  target?: { from: number; to?: number; label: string } | null;
  average?: number | null;
  /** columns: window for the rolling average line */
  rollingWindow?: number;
  format?: (v: number) => string;
  ariaLabel: string;
  /** hide the legend/table toolbar (for very small charts) */
  bare?: boolean;
  /** join the line across missing values (default) instead of breaking it */
  connectGaps?: boolean;
}

const SLOT = (i: number) => `rgb(var(--series-${(i % 4) + 1}-c))`;
const fmtDefault = (v: number) =>
  Math.abs(v - Math.round(v)) < 0.05 ? Math.round(v).toLocaleString('en-IN') : v.toFixed(1);

function smooth(pts: { x: number; y: number }[]) {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  // monotone cubic (Fritsch–Carlson) so curves never overshoot the data
  const n = pts.length;
  const dx: number[] = [], dy: number[] = [], m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1].x - pts[i].x);
    dy.push(pts[i + 1].y - pts[i].y);
    m.push(dy[i] / (dx[i] || 1));
  }
  const t: number[] = [m[0]];
  for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2);
  t.push(m[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
  }
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C ${pts[i].x + h} ${pts[i].y + t[i] * h}, ${pts[i + 1].x - h} ${pts[i + 1].y - t[i + 1] * h}, ${pts[i + 1].x} ${pts[i + 1].y}`;
  }
  return d;
}

/** Split a series into runs of consecutive non-null points */
function runs(values: (number | null)[]) {
  const out: number[][] = [];
  let cur: number[] = [];
  values.forEach((v, i) => {
    if (v == null) { if (cur.length) out.push(cur); cur = []; } else cur.push(i);
  });
  if (cur.length) out.push(cur);
  return out;
}

export default function TrendChart({
  labels,
  series,
  variant = 'area',
  height = 260,
  yDomain,
  yTicks,
  target = null,
  average = null,
  rollingWindow = 3,
  format = fmtDefault,
  ariaLabel,
  bare = false,
  connectGaps = true,
}: TrendChartProps) {
  const segs = (vals: (number | null)[]) => {
    const r = runs(vals);
    return connectGaps && r.length > 1 ? [r.flat()] : r;
  };
  const uid = useId().replace(/:/g, '');
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState<number | null>(null);
  const [hidden, setHidden] = useState<string[]>([]);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [table, setTable] = useState(false);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const colored = useMemo(() => series.map((s, i) => ({ ...s, color: s.color ?? SLOT(i) })), [series]);
  const visible = colored.filter((s) => !hidden.includes(s.key));
  const head = colored[0];
  const n = labels.length;

  // Rolling average for the columns form
  const rolling = useMemo(() => {
    if (variant !== 'columns' || !head) return [] as (number | null)[];
    return head.values.map((_, i) => {
      const win = head.values.slice(Math.max(0, i - rollingWindow + 1), i + 1).filter((v): v is number => v != null);
      return win.length >= Math.min(rollingWindow, i + 1) && win.length ? win.reduce((a, b) => a + b, 0) / win.length : null;
    });
  }, [variant, head, rollingWindow]);

  // Spread band for the range form
  const band = useMemo(() => {
    if (variant !== 'range') return [] as { lo: number; hi: number }[];
    return labels.map((_, i) => {
      const vals = colored.slice(1).map((s) => s.values[i]).filter((v): v is number => v != null);
      return vals.length ? { lo: Math.min(...vals), hi: Math.max(...vals) } : { lo: NaN, hi: NaN };
    });
  }, [variant, labels, colored]);

  // Scale: given, or a clean 0-based scale from the data
  const autoScale = useMemo(() => {
    if (yDomain && yTicks) return { domain: yDomain, ticks: yTicks };
    if (yDomain) {
      const [a, b] = yDomain; const k = (b - a) / 4;
      return { domain: yDomain, ticks: [0, 1, 2, 3, 4].map((i) => a + k * i) };
    }
    const all = series.flatMap((x) => x.values).filter((v): v is number => v != null);
    const max = all.length ? Math.max(...all) : 1;
    const raw = max / 4;
    const mag = Math.pow(10, Math.floor(Math.log10(raw || 1)));
    const stepN = [1, 2, 2.5, 5, 10].map((f) => f * mag).find((f) => f >= raw) ?? 10 * mag;
    const top = stepN * 4;
    return { domain: [0, top] as [number, number], ticks: [0, 1, 2, 3, 4].map((i) => i * stepN) };
  }, [yDomain, yTicks, series]);

  const endLabels = variant === 'lines';
  const M = { top: 18, right: endLabels ? 132 : 20, bottom: 30, left: 40 };
  const W = width;
  const H = height + M.top + M.bottom;
  const plotW = Math.max(40, W - M.left - M.right);
  const plotH = height;
  const [y0, y1] = autoScale.domain;
  const y = (v: number) => M.top + plotH * (1 - (v - y0) / (y1 - y0 || 1));
  const step = n > 0 ? plotW / n : plotW;
  const x = (i: number) =>
    variant === 'columns' ? M.left + step * (i + 0.5) : n <= 1 ? M.left + plotW / 2 : M.left + (plotW * i) / (n - 1);

  const pointsOf = (vals: (number | null)[]) => vals.map((v, i) => (v == null ? null : { x: x(i), y: y(v), i }));

  // X labels: first, last and evenly spaced in between
  const maxLabels = Math.max(2, Math.floor(plotW / 80));
  const xLabelIdx = useMemo(() => {
    if (n <= maxLabels) return labels.map((_, i) => i);
    const out = new Set<number>([0, n - 1]);
    const gap = (n - 1) / (maxLabels - 1);
    for (let k = 1; k < maxLabels - 1; k++) out.add(Math.round(k * gap));
    return Array.from(out).sort((a, b) => a - b);
  }, [n, maxLabels, labels]);

  // End labels with simple collision relaxation
  const ends = useMemo(() => {
    if (!endLabels) return [];
    const items = visible
      .map((s) => {
        let li = -1;
        for (let i = s.values.length - 1; i >= 0; i--) if (s.values[i] != null) { li = i; break; }
        return li < 0 ? null : { s, i: li, v: s.values[li] as number, ly: y(s.values[li] as number), ty: y(s.values[li] as number) };
      })
      .filter(Boolean) as { s: (typeof visible)[number]; i: number; v: number; ly: number; ty: number }[];
    items.sort((a, b) => a.ty - b.ty);
    const gap = 18;
    for (let pass = 0; pass < 6; pass++) {
      for (let k = 1; k < items.length; k++) {
        if (items[k].ty - items[k - 1].ty < gap) {
          const mid = (items[k].ty + items[k - 1].ty) / 2;
          items[k - 1].ty = mid - gap / 2;
          items[k].ty = mid + gap / 2;
        }
      }
    }
    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endLabels, visible, width, height]);

  const lastIdx = head ? (() => { for (let i = head.values.length - 1; i >= 0; i--) if (head.values[i] != null) return i; return -1; })() : -1;

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    if (!n) return;
    const rect = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
    const px = e.clientX - rect.left;
    let best = 0, bd = Infinity;
    for (let i = 0; i < n; i++) { const d = Math.abs(x(i) - px); if (d < bd) { bd = d; best = i; } }
    setActive(best);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (!n) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); setActive((a) => (a == null ? 0 : Math.min(n - 1, a + 1))); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); setActive((a) => (a == null ? n - 1 : Math.max(0, a - 1))); }
    else if (e.key === 'Escape') setActive(null);
  };

  const dim = (key: string) => (focusKey && focusKey !== key ? 0.18 : 1);
  const showLegend = !bare && (colored.length >= 2 || variant === 'columns' || variant === 'range');

  const legendItems =
    variant === 'columns'
      ? [{ key: head?.key, label: head?.label, color: head?.color, kind: 'rect' as const }, { key: '__avg', label: `${rollingWindow}-interview average`, color: 'rgb(var(--foreground-c))', kind: 'line' as const }]
      : variant === 'range'
        ? [{ key: head?.key, label: head?.label, color: head?.color, kind: 'line' as const }, { key: '__band', label: 'Range across skills', color: 'rgb(var(--series-1-c) / 0.25)', kind: 'rect' as const }]
        : colored.map((s) => ({ key: s.key, label: s.label, color: s.color, kind: 'line' as const }));

  const tooltipRows = active == null ? [] :
    variant === 'columns'
      ? [{ key: head.key, label: head.label, color: head.color, v: head.values[active] }, { key: '__avg', label: `${rollingWindow}-interview average`, color: 'rgb(var(--foreground-c))', v: rolling[active] }]
      : variant === 'range'
        ? [...colored.map((s) => ({ key: s.key, label: s.label, color: s.color, v: s.values[active] }))]
        : visible.map((s) => ({ key: s.key, label: s.label, color: s.color, v: s.values[active] }));

  if (!n || !head) {
    return <div className="h-[200px] grid place-items-center text-sm text-muted-foreground">No data for this period yet.</div>;
  }

  return (
    <div className="w-full" ref={wrapRef}>
      {!bare && showLegend && (
        <div className="flex items-center justify-between gap-4 mb-3 min-h-[28px]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            {showLegend && legendItems.map((l) => {
              const toggleable = variant === 'lines' || variant === 'area';
              const off = hidden.includes(l.key as string);
              const Tag = toggleable ? 'button' : 'span';
              return (
                <Tag
                  key={l.key}
                  {...(toggleable
                    ? {
                        type: 'button' as const,
                        onClick: () => setHidden((h) => (h.includes(l.key as string) ? h.filter((k) => k !== l.key) : visible.length > 1 ? [...h, l.key as string] : h)),
                        onMouseEnter: () => setFocusKey(l.key as string),
                        onMouseLeave: () => setFocusKey(null),
                        'aria-pressed': !off,
                      }
                    : {})}
                  className={`flex items-center gap-2 text-[12.5px] ${off ? 'text-ink-3 line-through' : 'text-ink-2'} ${toggleable ? 'hover:text-foreground' : ''}`}
                >
                  {l.kind === 'line' ? (
                    <span className="w-3.5 h-[3px] rounded-full" style={{ background: off ? 'rgb(var(--border-strong-c))' : l.color }} />
                  ) : (
                    <span className="w-2.5 h-2.5 rounded-[3px]" style={{ background: l.color }} />
                  )}
                  {l.label}
                </Tag>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setTable((t) => !t)}
            className="flex items-center gap-1.5 text-[12.5px] text-muted-foreground hover:text-foreground shrink-0"
            aria-pressed={table}
          >
            {table ? <LineIcon size={14} /> : <Table2 size={14} />}
            {table ? 'Chart view' : 'Table view'}
          </button>
        </div>
      )}

      {table ? (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-[13px]">
            <caption className="sr-only">{ariaLabel}</caption>
            <thead>
              <tr className="bg-muted/60 text-muted-foreground">
                <th className="text-left font-500 px-3 py-2">Date</th>
                {colored.map((s) => <th key={s.key} className="text-right font-500 px-3 py-2">{s.label}</th>)}
                {variant === 'columns' && <th className="text-right font-500 px-3 py-2">{rollingWindow}-interview average</th>}
              </tr>
            </thead>
            <tbody>
              {labels.map((lb, i) => (
                <tr key={i} className="border-t border-border">
                  <td className="px-3 py-2 text-ink-2">{lb}</td>
                  {colored.map((s) => (
                    <td key={s.key} className="px-3 py-2 text-right tabular-nums text-foreground">{s.values[i] == null ? '—' : format(s.values[i] as number)}</td>
                  ))}
                  {variant === 'columns' && <td className="px-3 py-2 text-right tabular-nums text-ink-2">{rolling[i] == null ? '—' : format(rolling[i] as number)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative" onMouseLeave={() => setActive(null)}>
          <svg
            width={W}
            height={H}
            role="img"
            aria-label={ariaLabel}
            tabIndex={0}
            onKeyDown={onKey}
            onBlur={() => setActive(null)}
            className="block outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md overflow-visible"
          >
            <defs>
              <linearGradient id={`wash-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={head.color} stopOpacity={0.14} />
                <stop offset="100%" stopColor={head.color} stopOpacity={0} />
              </linearGradient>
            </defs>

            {/* Target zone */}
            {target && (
              <g>
                <rect
                  x={M.left}
                  width={plotW}
                  y={y(target.to ?? y1)}
                  height={Math.max(0, y(target.from) - y(target.to ?? y1))}
                  fill="rgb(var(--success-c) / 0.06)"
                />
                <line x1={M.left} x2={M.left + plotW} y1={y(target.from)} y2={y(target.from)} stroke="rgb(var(--success-c) / 0.45)" strokeWidth={1} />
                <text x={M.left + 8} y={y(target.to ?? y1) + 16} textAnchor="start" fontSize={11.5} fill="rgb(var(--success-c))" fontWeight={500}>
                  {target.label}
                </text>
              </g>
            )}

            {/* Grid and y axis */}
            {autoScale.ticks.map((t) => (
              <g key={t}>
                <line x1={M.left} x2={M.left + plotW} y1={y(t)} y2={y(t)} stroke="rgb(var(--border-c))" strokeWidth={1} />
                <text x={M.left - 10} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11.5} fill="rgb(var(--muted-foreground-c))" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {format(t)}
                </text>
              </g>
            ))}

            {/* X labels */}
            {xLabelIdx.map((i) => (
              <text key={i} x={x(i)} y={M.top + plotH + 20} textAnchor={variant !== 'columns' && i === 0 ? 'start' : variant !== 'columns' && i === n - 1 ? 'end' : 'middle'} fontSize={11.5} fill="rgb(var(--muted-foreground-c))">
                {labels[i]}
              </text>
            ))}

            {/* Average reference */}
            {average != null && variant !== 'columns' && (
              <g>
                <line x1={M.left} x2={M.left + plotW} y1={y(average)} y2={y(average)} stroke="rgb(var(--ink-3-c))" strokeWidth={1} strokeDasharray="3 4" />
                <text x={M.left + plotW - 4} y={y(average) + 15} textAnchor="end" fontSize={11.5} fill="rgb(var(--muted-foreground-c))">Average {format(average)}</text>
              </g>
            )}

            {/* Columns */}
            {variant === 'columns' && (() => {
              const bw = Math.min(20, step * 0.5);
              return head.values.map((v, i) => {
                if (v == null) return null;
                const top = y(v), base = y(y0), h = Math.max(2, base - top), r = Math.min(4, h, bw / 2);
                const cx = x(i), lx = cx - bw / 2;
                const isLast = i === lastIdx;
                const isActive = active === i;
                return (
                  <path
                    key={i}
                    d={`M ${lx} ${base} V ${top + r} Q ${lx} ${top} ${lx + r} ${top} H ${lx + bw - r} Q ${lx + bw} ${top} ${lx + bw} ${top + r} V ${base} Z`}
                    fill={head.color}
                    fillOpacity={isActive || isLast ? 1 : active != null ? 0.22 : 0.32}
                  />
                );
              });
            })()}
            {variant === 'columns' && segs(rolling).map((r, k) => {
              const pts = r.map((i) => ({ x: x(i), y: y(rolling[i] as number) }));
              return <path key={k} d={smooth(pts)} fill="none" stroke="rgb(var(--foreground-c))" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />;
            })}

            {/* Range band */}
            {variant === 'range' && (() => {
              const idx = band.map((b, i) => (Number.isFinite(b.lo) ? i : -1)).filter((i) => i >= 0);
              if (idx.length < 2) return null;
              const hi = idx.map((i) => ({ x: x(i), y: y(band[i].hi) }));
              const lo = idx.map((i) => ({ x: x(i), y: y(band[i].lo) })).reverse();
              const loPath = smooth(lo).replace(/^M/, 'L');
              return (
                <g>
                  <path d={`${smooth(hi)} ${loPath} Z`} fill="rgb(var(--series-1-c) / 0.13)" />
                  <path d={smooth(hi)} fill="none" stroke="rgb(var(--series-1-c) / 0.35)" strokeWidth={1} />
                  <path d={smooth(idx.map((i) => ({ x: x(i), y: y(band[i].lo) })))} fill="none" stroke="rgb(var(--series-1-c) / 0.35)" strokeWidth={1} />
                </g>
              );
            })()}

            {/* Area wash for the headline series */}
            {variant === 'area' && !hidden.includes(head.key) && segs(head.values).map((r, k) => {
              const pts = r.map((i) => ({ x: x(i), y: y(head.values[i] as number) }));
              if (pts.length < 2) return null;
              return <path key={k} d={`${smooth(pts)} L ${pts[pts.length - 1].x} ${y(y0)} L ${pts[0].x} ${y(y0)} Z`} fill={`url(#wash-${uid})`} />;
            })}

            {/* Lines */}
            {(variant === 'lines' ? visible : variant === 'columns' ? [] : variant === 'area' ? [...visible].reverse() : [head]).map((s) => (
              <g key={s.key} style={{ opacity: dim(s.key), transition: 'opacity 150ms' }}>
                {segs(s.values).map((r, k) => (
                  <path
                    key={k}
                    d={smooth(r.map((i) => ({ x: x(i), y: y(s.values[i] as number) })))}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={s.key === head.key ? 2.75 : 1.75}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
              </g>
            ))}

            {/* Crosshair */}
            {active != null && (
              <line x1={x(active)} x2={x(active)} y1={M.top} y2={M.top + plotH} stroke="rgb(var(--ink-3-c))" strokeWidth={1} />
            )}

            {/* Markers */}
            {(variant === 'lines' || variant === 'area' ? visible : variant === 'columns' ? [] : [head]).map((s) =>
              pointsOf(s.values).map((p) => {
                if (!p) return null;
                const isLast = p.i === lastIdx && s.key === head.key && variant !== 'lines';
                const on = active === p.i;
                const quiet = variant === 'lines' || s.key !== head.key || n > 16;
                const r = isLast ? 5.5 : on ? 5 : quiet ? 0 : 4;
                if (r === 0 && !on) return null;
                return (
                  <g key={`${s.key}-${p.i}`} style={{ opacity: dim(s.key) }}>
                    {isLast && <circle cx={p.x} cy={p.y} r={11} fill={s.color} opacity={0.14} />}
                    <circle cx={p.x} cy={p.y} r={r} fill={isLast || on ? s.color : 'rgb(var(--card-c))'} stroke={isLast || on ? 'rgb(var(--card-c))' : s.color} strokeWidth={2} />
                  </g>
                );
              }),
            )}
            {variant === 'columns' && active != null && rolling[active] != null && (
              <circle cx={x(active)} cy={y(rolling[active] as number)} r={4.5} fill="rgb(var(--foreground-c))" stroke="rgb(var(--card-c))" strokeWidth={2} />
            )}

            {/* Latest value label (area / range / columns) */}
            {variant !== 'lines' && lastIdx >= 0 && active == null && (
              <g>
                <text
                  x={x(lastIdx)}
                  y={y(head.values[lastIdx] as number) - (variant === 'columns' ? 8 : 16)}
                  textAnchor={variant === 'columns' ? 'middle' : 'end'}
                  dx={variant === 'columns' ? 0 : -4}
                  fontSize={13}
                  fontWeight={600}
                  fill="rgb(var(--foreground-c))"
                >
                  {format(head.values[lastIdx] as number)}
                </text>
              </g>
            )}

            {/* End labels (lines) */}
            {ends.map((e) => (
              <g key={e.s.key} style={{ opacity: dim(e.s.key) }}>
                {Math.abs(e.ty - e.ly) > 3 && (
                  <path d={`M ${x(e.i) + 6} ${e.ly} L ${M.left + plotW + 10} ${e.ty}`} stroke="rgb(var(--border-strong-c))" fill="none" strokeWidth={1} />
                )}
                <circle cx={x(e.i)} cy={e.ly} r={4} fill={e.s.color} stroke="rgb(var(--card-c))" strokeWidth={2} />
                <rect x={M.left + plotW + 14} y={e.ty - 1.5} width={10} height={3} rx={1.5} fill={e.s.color} />
                <text x={M.left + plotW + 30} y={e.ty} dy="0.32em" fontSize={12} fill="rgb(var(--ink-2-c))">
                  {e.s.label} <tspan fontWeight={600} fill="rgb(var(--foreground-c))">{format(e.v)}</tspan>
                </text>
              </g>
            ))}

            {/* Pointer layer */}
            <rect
              x={M.left - 8}
              y={M.top}
              width={plotW + 16}
              height={plotH}
              fill="transparent"
              onPointerMove={onMove}
              onPointerDown={onMove}
            />
          </svg>

          {active != null && (
            <div
              className="pointer-events-none absolute z-10 min-w-[170px] rounded-lg border border-border bg-card shadow-lg px-3 py-2.5"
              style={{
                top: 4,
                left: x(active) > W - 220 ? undefined : x(active) + 14,
                right: x(active) > W - 220 ? W - x(active) + 14 : undefined,
              }}
            >
              <p className="text-[12px] text-muted-foreground mb-1.5">{labels[active]}</p>
              <ul className="space-y-1">
                {tooltipRows.map((r) => (
                  <li key={r.key} className="flex items-center gap-2 text-[12.5px]">
                    <span className="w-3 h-[3px] rounded-full shrink-0" style={{ background: r.color }} />
                    <span className="font-600 text-foreground tabular-nums w-8">{r.v == null ? '—' : format(r.v as number)}</span>
                    <span className="text-ink-2">{r.label}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      {!bare && !showLegend && (
        <div className="flex justify-end mt-1">
          <button
            type="button"
            onClick={() => setTable((t) => !t)}
            className="flex items-center gap-1.5 text-[12px] text-muted-foreground hover:text-foreground"
            aria-pressed={table}
          >
            {table ? <LineIcon size={13} /> : <Table2 size={13} />}
            {table ? 'Chart view' : 'Table view'}
          </button>
        </div>
      )}
    </div>
  );
}
