import React, { useCallback, useState } from 'react';
import type {
  IndexedLedger,
  PlanTrackId,
  RangeSummary,
  TrackId,
  WeekBudgetOverride,
  LedgerSettings,
} from '../core/types';
import { PERIODS, PLAN_TRACKS, TR, TRACKS, trackColor } from '../core/programData';
import { addDays, curWeek, DAY_ROLLOVER_HOUR, DOW, fh, fmtDay, fmtJ, fmtRange, hm2h, hrs, pad, sumObj, today, weekStart } from '../core/dates';
import { budgetOf, classesOn, dayTargetOf, queryRange, resolveTask } from '../core/scheduler';
import type { TaskDef } from '../core/types';

interface TooltipState {
  text: string;
  x: number;
  y: number;
}

export function useChartTooltip() {
  const [tip, setTip] = useState<TooltipState | null>(null);

  const show = useCallback((text: string, x: number, y: number) => {
    setTip({ text, x, y });
  }, []);

  const hide = useCallback(() => setTip(null), []);

  const onPointerMove = useCallback(
    (text: string) => (e: React.PointerEvent) => {
      show(text, e.clientX, e.clientY);
    },
    [show],
  );

  const onFocus = useCallback(
    (text: string) => (e: React.FocusEvent<SVGElement | HTMLElement>) => {
      const r = e.currentTarget.getBoundingClientRect();
      show(text, r.left + r.width / 2, r.top);
    },
    [show],
  );

  return { tip, hide, onPointerMove, onFocus };
}

export const ChartTooltip: React.FC<{ tip: TooltipState | null }> = ({ tip }) => {
  if (!tip) return null;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const left = Math.max(8, Math.min(vw - 248, tip.x + 12));
  const top = Math.max(8, tip.y - 68);
  return (
    <div
      role="tooltip"
      className="fixed z-50 pointer-events-none rounded-md bg-[var(--ink)] text-[var(--bg)] px-2.5 py-1.5 text-xs leading-snug max-w-[240px] whitespace-pre-line shadow-md"
      style={{ left, top }}
    >
      {tip.text}
    </div>
  );
};

export const ReadoutGrid: React.FC<{
  items: { label: string; value: React.ReactNode; sub?: string }[];
}> = ({ items }) => (
  <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-[var(--line)] border border-[var(--line)] rounded-lg overflow-hidden">
    {items.map((item) => (
      <div key={item.label} className="bg-[var(--panel)] px-3.5 py-3 flex flex-col gap-0.5 min-w-0">
        <span className="text-[11px] font-medium tracking-wide text-[var(--muted)]">
          {item.label}
        </span>
        <strong className="text-xl sm:text-[1.4rem] leading-tight font-semibold text-[var(--ink)] font-mono-num truncate">
          {item.value}
        </strong>
        <span className="text-xs text-[var(--muted)] truncate">{item.sub || '\u00A0'}</span>
      </div>
    ))}
  </div>
);

export const TrackLegend: React.FC<{
  tracks: TrackId[];
  markerLabel?: string;
}> = ({ tracks, markerLabel }) => {
  if (!tracks.length && !markerLabel) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--muted)] mt-2.5">
      {tracks.map((t) => (
        <span key={t} className="inline-flex items-center gap-1.5">
          <span
            className="inline-block w-2.5 h-2.5 rounded-[2px] shrink-0"
            style={{ backgroundColor: trackColor(t) }}
            aria-hidden="true"
          />
          {TR[t].name}
        </span>
      ))}
      {markerLabel && (
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block w-3 h-[2px] bg-[var(--ink)] shrink-0"
            aria-hidden="true"
          />
          {markerLabel}
        </span>
      )}
    </div>
  );
};

export function buildDayTip(
  d: string,
  idx: IndexedLedger,
  settings: LedgerSettings,
  budgets: Record<string, WeekBudgetOverride>,
  withTarget: boolean,
): string {
  const o = idx.byDay[d] || {};
  const lines = [`${DOW[new Date(`${d}T00:00:00Z`).getUTCDay()]} ${fmtDay(d)} · ${fmtJ(d)}`];
  TRACKS.forEach((t) => {
    const v = o[t.id];
    if (v && v > 0) lines.push(`${t.name} ${fh(hrs(v))}`);
  });
  const tot = hrs(sumObj(o));
  const tg = sumObj(dayTargetOf(d, settings, budgets));
  lines.push(`Total ${fh(tot)}${withTarget && tg ? ` · planned ${fh(tg)}` : ''}`);
  return lines.join('\n');
}

export const StackedDayBarsChart: React.FC<{
  days: string[];
  idx: IndexedLedger;
  settings: LedgerSettings;
  budgets: Record<string, WeekBudgetOverride>;
  monthMode?: boolean;
  showTarget?: boolean;
}> = ({ days, idx, settings, budgets, monthMode = false, showTarget = true }) => {
  const { tip, hide, onPointerMove, onFocus } = useChartTooltip();
  const W = 680;
  const H = 200;
  const L = 34;
  const B = 22;
  const T = 14;
  const slot = (W - L - 6) / days.length;
  const bw = Math.min(24, slot * 0.62);

  const tot = days.map((d) => hrs(sumObj(idx.byDay[d])));
  const tg = days.map((d) => (showTarget ? sumObj(dayTargetOf(d, settings, budgets)) : 0));
  const max = Math.max(1, ...tot, ...tg);
  const step = max > 8 ? 4 : max > 4 ? 2 : 1;
  const top = Math.ceil(max / step) * step;
  const y = (v: number) => T + (H - T - B) * (1 - v / top);
  const td = today();

  const ticks: number[] = [];
  for (let h = 0; h <= top; h += step) ticks.push(h);

  return (
    <div onPointerLeave={hide}>
      <svg className="block w-full h-auto overflow-visible" viewBox={`0 0 ${W} ${H}`}>
        {ticks.map((h) => (
          <g key={h}>
            <line x1={L} x2={W} y1={y(h)} y2={y(h)} stroke="var(--line)" strokeWidth="1" />
            <text
              x={L - 6}
              y={y(h) + 3}
              textAnchor="end"
              fill="var(--muted)"
              fontSize="10"
              fontFamily="var(--font-mono)"
            >
              {h}h
            </text>
          </g>
        ))}

        {days.map((d, i) => {
          const x = L + i * slot + (slot - bw) / 2;
          const tr = idx.byDay[d] || {};
          const order = TRACKS.map((t) => t.id).filter((id) => (tr[id] || 0) > 0);
          let acc = 0;
          const oh = monthMode ? 2 : 4;
          const tipText = buildDayTip(d, idx, settings, budgets, showTarget);
          const lab = monthMode
            ? i % 3 === 0
              ? String(Number(d.slice(8)))
              : ''
            : DOW[new Date(`${d}T00:00:00Z`).getUTCDay()];

          const segments = order.map((t, j) => {
            const v = hrs(tr[t] || 0);
            const y0 = y(acc);
            const hgt = Math.max(0.5, y0 - y(acc + v) - (j < order.length - 1 ? 2 : 0));
            const yt = y0 - hgt;
            acc += v;
            if (j === order.length - 1) {
              const r = Math.min(4, bw / 2, hgt);
              const pathD = `M${x},${y0}V${yt + r}Q${x},${yt} ${x + r},${yt}H${x + bw - r}Q${x + bw},${yt} ${x + bw},${yt + r}V${y0}Z`;
              return <path key={t} d={pathD} fill={trackColor(t)} />;
            }
            return <rect key={t} x={x} y={yt} width={bw} height={hgt} fill={trackColor(t)} />;
          });

          return (
            <g key={d}>
              {segments}
              {tg[i] > 0 && (
                <line
                  x1={x - oh}
                  x2={x + bw + oh}
                  y1={y(tg[i])}
                  y2={y(tg[i])}
                  stroke="var(--ink)"
                  strokeWidth="2"
                />
              )}
              {acc > 0 && !monthMode && (
                <text
                  x={x + bw / 2}
                  y={
                    (tg[i] > 0 && Math.abs(y(acc) - y(tg[i])) < 14
                      ? Math.min(y(acc), y(tg[i]))
                      : y(acc)) - 5
                  }
                  textAnchor="middle"
                  fill="var(--ink)"
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                >
                  {fh(acc)}
                </text>
              )}
              {lab && (
                <text
                  x={x + bw / 2}
                  y={H - 6}
                  textAnchor="middle"
                  fill={d === td ? 'var(--accent)' : 'var(--muted)'}
                  fontWeight={d === td ? 600 : 400}
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                >
                  {lab}
                </text>
              )}
              <rect
                x={L + i * slot}
                y={T}
                width={slot}
                height={H - T - B}
                fill="transparent"
                className="hover:fill-[color-mix(in_srgb,var(--ink)_6%,transparent)] focus:fill-[color-mix(in_srgb,var(--ink)_6%,transparent)] focus:outline-none"
                tabIndex={0}
                role="img"
                aria-label={tipText.replace(/\n/g, ', ')}
                onPointerMove={onPointerMove(tipText)}
                onFocus={onFocus(tipText)}
                onBlur={hide}
              />
            </g>
          );
        })}
      </svg>
      <ChartTooltip tip={tip} />
    </div>
  );
};

export const DayTimelineChart: React.FC<{
  day: string;
  idx: IndexedLedger;
  custom: TaskDef[];
}> = ({ day, idx, custom }) => {
  const { tip, hide, onPointerMove, onFocus } = useChartTooltip();
  const W = 680;
  const H = 104;
  const L = 6;
  const R = 6;
  const startH = DAY_ROLLOVER_HOUR;
  const endH = DAY_ROLLOVER_HOUR + 24;
  const x = (h: number) => L + ((W - L - R) * (h - startH)) / 24;
  const hours = [3, 6, 9, 12, 15, 18, 21, 24, 27];
  const cls = classesOn(day);
  const entries = idx.list[day] || [];

  return (
    <div onPointerLeave={hide}>
      <svg className="block w-full h-auto overflow-visible" viewBox={`0 0 ${W} ${H}`}>
        {hours.map((h) => (
          <g key={h}>
            <line
              x1={x(h)}
              x2={x(h)}
              y1="10"
              y2={H - 18}
              stroke="var(--line)"
              strokeDasharray={h === 24 ? '2 2' : undefined}
            />
            <text
              x={x(h)}
              y={H - 5}
              textAnchor={h === startH ? 'start' : h === endH ? 'end' : 'middle'}
              fill="var(--muted)"
              fontSize="10"
              fontFamily="var(--font-mono)"
            >
              {pad(h % 24)}:00
            </text>
          </g>
        ))}

        <text x={L} y="20" fill="var(--muted)" fontSize="10" fontFamily="var(--font-mono)">
          classes
        </text>
        <text x={L} y="56" fill="var(--muted)" fontSize="10" fontFamily="var(--font-mono)">
          focus
        </text>

        {cls.map((c, idxC) => {
          const rawA = hm2h(c.s);
          const rawB = hm2h(c.e);
          const a = rawA < startH ? rawA + 24 : rawA;
          const b = rawB < startH ? rawB + 24 : rawB;
          const tipText = `${c.n}\n${c.s} to ${c.e}\n${c.at}`;
          return (
            <rect
              key={`${c.n}-${idxC}`}
              x={x(a)}
              y="25"
              width={Math.max(2, x(b) - x(a) - 2)}
              height="14"
              rx="2"
              fill="var(--t-class)"
              tabIndex={0}
              role="img"
              aria-label={tipText.replace(/\n/g, ', ')}
              onPointerMove={onPointerMove(tipText)}
              onFocus={onFocus(tipText)}
              onBlur={hide}
            />
          );
        })}

        {entries.flatMap((e) => {
          const s = e.s;
          const tz = s.tz || 0;
          const blocks = s.blocks?.length ? s.blocks : [[s.s, s.focus || 0]];
          return blocks.map((b, bi) => {
            const Lc = new Date((b[0] + tz * 60) * 1000);
            const rawHour = Lc.getUTCHours() + Lc.getUTCMinutes() / 60;
            const a = rawHour < startH ? rawHour + 24 : rawHour;
            const dur = Math.max(0, Math.min(b[1] / 3600, endH - a));
            const t = resolveTask(s.task, custom);
            const lateSuffix = rawHour < startH ? ' (+1d)' : '';
            const tipText = `${TR[e.tr].name} · ${fh(b[1] / 3600)}\n${pad(Lc.getUTCHours())}:${pad(Lc.getUTCMinutes())}${lateSuffix}${t ? `\n${t.t}` : ''}`;
            return (
              <rect
                key={`${e.key}-${bi}`}
                x={x(a)}
                y="62"
                width={Math.max(3, x(a + dur) - x(a) - 1)}
                height="18"
                rx="2"
                fill={trackColor(e.tr)}
                tabIndex={0}
                role="img"
                aria-label={tipText.replace(/\n/g, ', ')}
                onPointerMove={onPointerMove(tipText)}
                onFocus={onFocus(tipText)}
                onBlur={hide}
              />
            );
          });
        })}
      </svg>
      <ChartTooltip tip={tip} />
    </div>
  );
};

export const HourBarsChart: React.FC<{ summary: RangeSummary }> = ({ summary }) => {
  const { tip, hide, onPointerMove, onFocus } = useChartTooltip();
  const W = 680;
  const H = 120;
  const L = 6;
  const B = 20;
  const T = 8;
  const w = (W - L * 2) / 24;
  const max = Math.max(1, ...summary.byHour);
  const best = summary.byHour.indexOf(Math.max(...summary.byHour));

  return (
    <div onPointerLeave={hide}>
      <svg className="block w-full h-auto overflow-visible" viewBox={`0 0 ${W} ${H}`}>
        <line x1={L} x2={W - L} y1={H - B} y2={H - B} stroke="var(--line)" />
        {summary.byHour.map((v, h) => {
          const bh = ((H - T - B) * v) / max;
          const bw = Math.min(18, w - 4);
          const x = L + h * w + (w - bw) / 2;
          const tipText = `${pad(h)}:00 to ${pad((h + 1) % 24)}:00\n${fh(hrs(v))} of focus`;
          return (
            <g key={h}>
              {v > 0 && (
                <rect
                  x={x}
                  y={H - B - bh}
                  width={bw}
                  height={bh}
                  rx="2"
                  fill={h === best ? 'var(--accent)' : 'var(--faint)'}
                />
              )}
              {h % 3 === 0 && (
                <text
                  x={x + bw / 2}
                  y={H - 6}
                  textAnchor="middle"
                  fill="var(--muted)"
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                >
                  {pad(h)}
                </text>
              )}
              <rect
                x={L + h * w}
                y={T}
                width={w}
                height={H - T - B}
                fill="transparent"
                className="hover:fill-[color-mix(in_srgb,var(--ink)_6%,transparent)] focus:outline-none"
                tabIndex={0}
                role="img"
                aria-label={tipText.replace(/\n/g, ', ')}
                onPointerMove={onPointerMove(tipText)}
                onFocus={onFocus(tipText)}
                onBlur={hide}
              />
            </g>
          );
        })}
      </svg>
      <ChartTooltip tip={tip} />
    </div>
  );
};

export const YearStripChart: React.FC<{
  idx: IndexedLedger;
  settings: LedgerSettings;
  budgets: Record<string, WeekBudgetOverride>;
}> = ({ idx, settings, budgets }) => {
  const { tip, hide, onPointerMove, onFocus } = useChartTooltip();
  const W = 680;
  const H = 212;
  const L = 34;
  const B = 42;
  const T = 12;
  const n = 52;
  const slot = (W - L - 6) / n;
  const bw = Math.max(4, slot - 3);
  const cw = curWeek();

  const buds: Record<PlanTrackId, number>[] = [];
  const acts: (number | null)[] = [];
  for (let w = 1; w <= n; w++) {
    buds.push(budgetOf(w, settings, budgets));
    const ws = weekStart(w);
    acts.push(w <= cw ? hrs(queryRange(idx, ws, addDays(ws, 7)).tot) : null);
  }
  const max = Math.max(5, ...buds.map(sumObj), ...acts.map((a) => a || 0));
  const step = max > 20 ? 10 : 5;
  const top = Math.ceil(max / step) * step;
  const y = (v: number) => T + (H - T - B) * (1 - v / top);

  const ticks: number[] = [];
  for (let h = 0; h <= top; h += step) ticks.push(h);

  return (
    <div onPointerLeave={hide}>
      <svg className="block w-full h-auto overflow-visible" viewBox={`0 0 ${W} ${H}`}>
        {ticks.map((h) => (
          <g key={h}>
            <line x1={L} x2={W} y1={y(h)} y2={y(h)} stroke="var(--line)" />
            <text
              x={L - 6}
              y={y(h) + 3}
              textAnchor="end"
              fill="var(--muted)"
              fontSize="10"
              fontFamily="var(--font-mono)"
            >
              {h}h
            </text>
          </g>
        ))}

        {PERIODS.map((p) => {
          const x0 = L + (p.a - 1) * slot;
          const x1 = L + p.b * slot;
          return (
            <g key={`${p.a}-${p.short}`}>
              <line x1={x0} x2={x0} y1={T} y2={H - B + 12} stroke="var(--line)" />
              {x1 - x0 > 34 && (
                <text
                  x={(x0 + x1) / 2}
                  y={H - 6}
                  textAnchor="middle"
                  fill="var(--muted)"
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                >
                  {p.short}
                </text>
              )}
            </g>
          );
        })}

        {buds.map((b, i) => {
          const w = i + 1;
          const x = L + i * slot + (slot - bw) / 2;
          const order = PLAN_TRACKS.filter((t) => b[t] > 0);
          let acc = 0;
          const ws = weekStart(w);
          const lines = [
            `Week ${w} · ${fmtRange(ws, addDays(ws, 6))}`,
            `Planned ${fh(sumObj(b))}: ${order.map((t) => `${TR[t].name} ${fh(b[t])}`).join(', ')}`,
          ];
          if (acts[i] != null) lines.push(`Done ${fh(acts[i]!)}`);
          const tipText = lines.join('\n');

          return (
            <g key={w}>
              {order.map((t, j) => {
                const y0 = y(acc);
                const hgt = Math.max(0.5, y0 - y(acc + b[t]) - (j < order.length - 1 ? 1.5 : 0));
                acc += b[t];
                return (
                  <rect
                    key={t}
                    x={x}
                    y={y0 - hgt}
                    width={bw}
                    height={hgt}
                    fill={trackColor(t)}
                    opacity={w < cw ? 0.4 : 0.85}
                  />
                );
              })}
              {acts[i] != null && (
                <line
                  x1={x - 1.5}
                  x2={x + bw + 1.5}
                  y1={y(acts[i]!)}
                  y2={y(acts[i]!)}
                  stroke="var(--ink)"
                  strokeWidth="2"
                />
              )}
              {w === cw && (
                <path d={`M${x + bw / 2 - 4},${H - B + 3}h8l-4,6z`} fill="var(--accent)" />
              )}
              {w % 4 === 1 && (
                <text
                  x={x + bw / 2}
                  y={H - B + 22}
                  textAnchor="middle"
                  fill="var(--muted)"
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                >
                  {fmtDay(ws)}
                </text>
              )}
              <rect
                x={L + i * slot}
                y={T}
                width={slot}
                height={H - T - B}
                fill="transparent"
                className="hover:fill-[color-mix(in_srgb,var(--ink)_6%,transparent)] focus:outline-none"
                tabIndex={0}
                role="img"
                aria-label={tipText.replace(/\n/g, ', ')}
                onPointerMove={onPointerMove(tipText)}
                onFocus={onFocus(tipText)}
                onBlur={hide}
              />
            </g>
          );
        })}
      </svg>
      <ChartTooltip tip={tip} />
    </div>
  );
};

export const PvaRows: React.FC<{
  actSec: Partial<Record<TrackId, number>>;
  budHours: Record<PlanTrackId, number>;
  editing?: boolean;
  draftBudgets?: Record<PlanTrackId, string>;
  onDraftChange?: (track: PlanTrackId, value: string) => void;
}> = ({ actSec, budHours, editing = false, draftBudgets, onDraftChange }) => {
  const tracks = TRACKS.map((t) => t.id).filter(
    (t) =>
      ((budHours as Record<string, number>)[t] || 0) > 0 ||
      (actSec[t] || 0) > 0 ||
      (editing && PLAN_TRACKS.includes(t as PlanTrackId)),
  );

  if (!tracks.length) {
    return <p className="text-xs text-[var(--muted)] m-0">Nothing planned and nothing logged in this week.</p>;
  }

  const mx = Math.max(
    1,
    ...tracks.map((t) =>
      Math.max((budHours as Record<string, number>)[t] || 0, hrs(actSec[t] || 0)),
    ),
  );

  return (
    <div className="space-y-2">
      {tracks.map((t) => {
        const a = hrs(actSec[t] || 0);
        const b = (budHours as Record<string, number>)[t] || 0;
        const isPlanTrack = PLAN_TRACKS.includes(t as PlanTrackId);
        return (
          <div
            key={t}
            className="grid grid-cols-[minmax(82px,104px)_1fr_minmax(88px,auto)] gap-3 items-center text-sm"
          >
            <span className="inline-flex items-center gap-2 truncate text-[var(--ink)]">
              <span
                className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                style={{ backgroundColor: trackColor(t) }}
                aria-hidden="true"
              />
              <span className="truncate">{TR[t].name}</span>
            </span>

            <div className="relative h-3 rounded-[3px] bg-[var(--soft)]">
              <div
                className="absolute inset-y-0 left-0 rounded-[3px] transition-[width] duration-200"
                style={{
                  width: `${Math.min(100, (a / mx) * 100).toFixed(1)}%`,
                  backgroundColor: trackColor(t),
                }}
              />
              {b > 0 && (
                <div
                  className="absolute -top-1 -bottom-1 w-[2px] bg-[var(--ink)]"
                  style={{ left: `calc(${Math.min(100, (b / mx) * 100).toFixed(1)}% - 1px)` }}
                />
              )}
            </div>

            {editing && isPlanTrack && draftBudgets && onDraftChange ? (
              <div className="text-right">
                <input
                  type="number"
                  min={0}
                  max={80}
                  step={0.5}
                  value={draftBudgets[t as PlanTrackId] ?? String(b)}
                  onChange={(e) => onDraftChange(t as PlanTrackId, e.target.value)}
                  aria-label={`Planned hours for ${TR[t].name}`}
                  className="w-16 px-2 py-1 text-right font-mono-num text-xs rounded border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)]"
                />
              </div>
            ) : (
              <span className="text-right font-mono-num text-xs text-[var(--muted)] whitespace-nowrap">
                {fh(a)} / {b ? fh(b) : 'none'}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
};
