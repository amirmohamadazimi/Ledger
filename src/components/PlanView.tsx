import React from 'react';
import type {
  IndexedLedger,
  LedgerSettings,
  ScheduleResult,
  TrackId,
  WeekBudgetOverride,
} from '../core/types';
import {
  BASE_DONE,
  BASE_WEEKLY,
  CLASSES,
  EVENTS,
  HORIZON,
  MASTER_PLAN_START,
  MILES,
  OVERLAPS,
  PERIODS,
  PLAN_TRACKS,
  TR,
  TRACKS,
} from '../core/programData';
import {
  addDays,
  curWeek,
  diffDays,
  DOW,
  dowOf,
  fh,
  fmtDay,
  fmtJ,
  fmtJY,
  hrs,
  sumObj,
  today,
  weekLabel,
  weekStart,
  weekStartOf,
} from '../core/dates';
import { budgetOf, milestoneStatus, queryRange, tagTrack } from '../core/scheduler';
import { TrackLegend, YearStripChart } from './Charts';

interface PlanViewProps {
  idx: IndexedLedger;
  schedule: ScheduleResult;
  baseline: ScheduleResult;
  doneMap: Record<string, number>;
  settings: LedgerSettings;
  budgets: Record<string, WeekBudgetOverride>;
  onWeeklyChange: (hours: number) => Promise<void>;
  onTagMapChange: (tag: string, track: TrackId) => Promise<void>;
}

export const PlanView: React.FC<PlanViewProps> = ({
  idx,
  schedule,
  baseline,
  doneMap,
  settings,
  budgets,
  onWeeklyChange,
  onTagMapChange,
}) => {
  const baseDoneMap = Object.fromEntries(BASE_DONE.map((id) => [id, 1]));
  const td = today();
  let best = 0;
  let bestW = '';
  for (let d = weekStartOf(addDays(td, -400)); d <= td; d = addDays(d, 7)) {
    const t = hrs(queryRange(idx, d, addDays(d, 7)).tot);
    if (t > best) {
      best = t;
      bestW = d;
    }
  }

  const wk = settings.weekly || BASE_WEEKLY;
  const cw = curWeek();
  const tags = Object.keys(idx.tags);

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-[var(--line)] bg-[var(--panel)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold m-0">
              How much time the plan uses
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5 mb-0">
              Focus hours per week outside class in a normal teaching week. Exam weeks, breaks, and summer scale proportionally.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="weekly-hours" className="text-xs font-semibold text-[var(--ink)]">
              Hours / week
            </label>
            <select
              id="weekly-hours"
              value={wk}
              onChange={(e) => onWeeklyChange(Number(e.target.value))}
              className="min-h-[40px] px-3 py-1.5 rounded-md border border-[var(--line)] bg-[var(--bg)] text-sm font-mono-num text-[var(--ink)]"
            >
              {[16, 20, 24, 28, 34, 39, 44].map((h) => (
                <option key={h} value={h}>
                  {h} hours
                </option>
              ))}
            </select>
          </div>
        </div>
        <p className="text-xs text-[var(--muted)] mt-3 mb-0 max-w-3xl leading-relaxed">
          {best > 0 && (
            <>
              Your strongest logged week so far is{' '}
              <strong className="text-[var(--ink)] font-mono-num">{fh(best)}</strong> (week of{' '}
              {fmtDay(bestW)} {bestW.slice(0, 4)}).{' '}
            </>
          )}
          Plan structure: starts clean at <strong className="text-[var(--ink)]">Week 1 (this week)</strong> with{' '}
          <strong className="text-[var(--ink)]">34.0 h/wk</strong> sustainable steady-state,{' '}
          <strong className="text-[var(--ink)]">43.5–44.0 h/wk</strong> during Weeks 2–3 to finish the entire Freund Statistics book by end of Azar (Mon Dec 21) and Research Proposal (Thu Dec 10), and a{' '}
          <strong className="text-[var(--ink)]">25 h/wk</strong> Summer German B2 surge to hit Zero-to-B2 in 8 months (Aug 2027).
        </p>
      </section>

      <section className="rounded-lg border border-[var(--line)] bg-[var(--panel)] p-4">
        <h2 className="font-display text-base font-semibold m-0">Where this leads</h2>
        <p className="text-xs text-[var(--muted)] mt-0.5 mb-3">
          Projected milestone dates update automatically as you tick tasks and log focus. Drift is compared to the initial {fmtDay(MASTER_PLAN_START)} Master Plan baseline.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {([1, 2, 3] as (1 | 2 | 3)[]).map((h) => (
            <div key={h} className="pt-3 md:pt-0 md:border-t-0 border-t border-[var(--line)] first:border-t-0 first:pt-0">
              <h3 className="font-display text-sm font-semibold m-0 text-[var(--ink)]">
                {HORIZON[h][0]}
              </h3>
              <p className="text-xs text-[var(--muted)] mt-0.5 mb-3">{HORIZON[h][1]}</p>
              <ol className="list-none m-0 p-0 space-y-3">
                {MILES.filter((m) => m.h === h).map((m) => {
                  const now = milestoneStatus(m, schedule, doneMap);
                  const was = milestoneStatus(m, baseline, baseDoneMap);
                  const slip = !m.fixed && now.w && was.w ? now.w - was.w : 0;
                  return (
                    <li key={m.t} className="text-sm leading-snug">
                      <div className="text-[var(--ink)]">{m.t}</div>
                      <div className="text-xs font-mono-num text-[var(--muted)] mt-0.5 flex flex-wrap items-center gap-x-2">
                        {now.done ? (
                          <span className="text-[var(--good)] font-medium">Done</span>
                        ) : now.late ? (
                          <span>After {weekLabel(160)}</span>
                        ) : (
                          <>
                            <span>
                              {weekLabel(now.w!)}
                              {m.fixed ? ' · fixed date' : ''}
                            </span>
                            {slip > 0 && (
                              <span className="text-[var(--warn)] font-medium">
                                +{slip}w later
                              </span>
                            )}
                            {slip < 0 && (
                              <span className="text-[var(--good)] font-medium">
                                {Math.abs(slip)}w sooner
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-lg border border-[var(--line)] bg-[var(--panel)] p-4">
        <h2 className="font-display text-base font-semibold m-0">The year, week by week</h2>
        <p className="text-xs text-[var(--muted)] mt-0.5 mb-3">
          Each bar is one week&apos;s planned hours split by track. Horizontal ticks show logged focus; the triangle marks this week.
        </p>
        <YearStripChart idx={idx} settings={settings} budgets={budgets} />
        <TrackLegend tracks={PLAN_TRACKS} markerLabel="Logged" />
      </section>

      <section className="rounded-lg border border-[var(--line)] bg-[var(--panel)] p-4">
        <h2 className="font-display text-base font-semibold m-0">Hours a week in each part of the year</h2>
        <p className="text-xs text-[var(--muted)] mt-0.5 mb-3">
          Adjust any individual week inside the Calendar tab. Parts marked estimate await final term timetables.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs min-w-[600px]">
            <thead>
              <tr className="border-b border-[var(--line)] text-[var(--muted)] text-left">
                <th className="py-2 pr-3 font-medium">Weeks</th>
                <th className="py-2 pr-3 font-medium">Dates</th>
                <th className="py-2 pr-3 font-medium">Part</th>
                {PLAN_TRACKS.map((t) => (
                  <th key={t} className="py-2 px-2 text-right font-medium font-mono-num">
                    {TR[t].name}
                  </th>
                ))}
                <th className="py-2 pl-2 text-right font-medium font-mono-num">Total</th>
              </tr>
            </thead>
            <tbody>
              {PERIODS.map((p) => {
                const b = budgetOf(p.a, settings, budgets);
                const a = weekStart(p.a);
                const e = addDays(weekStart(p.b), 6);
                const isCur = cw >= p.a && cw <= p.b;
                return (
                  <tr
                    key={`${p.a}-${p.short}`}
                    className={`border-b border-[var(--line)] last:border-b-0 ${
                      isCur ? 'bg-[var(--accent-soft)]' : ''
                    }`}
                  >
                    <td className="py-2 pr-3 font-mono-num whitespace-nowrap">
                      {p.a === p.b ? p.a : `${p.a} to ${p.b}`}
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      <div>
                        {fmtDay(a)} to {fmtDay(e)} {e.slice(0, 4)}
                      </div>
                      <div className="text-[11px] text-[var(--muted)]">
                        {fmtJ(a)} to {fmtJ(e)}
                      </div>
                    </td>
                    <td className="py-2 pr-3">
                      {p.name}
                      {p.est && <span className="text-[var(--muted)] ml-1.5">(estimate)</span>}
                    </td>
                    {PLAN_TRACKS.map((t) => (
                      <td key={t} className="py-2 px-2 text-right font-mono-num">
                        {b[t] || 0}
                      </td>
                    ))}
                    <td className="py-2 pl-2 text-right font-mono-num font-semibold">
                      {sumObj(b)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <section className="rounded-lg border border-[var(--line)] bg-[var(--panel)] p-4">
          <h2 className="font-display text-base font-semibold m-0">One hour, two goals</h2>
          <p className="text-xs text-[var(--muted)] mt-0.5 mb-3">
            Where a single block of study advances multiple goals at once.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--line)] text-[var(--muted)] text-left">
                  <th className="py-2 pr-3 font-medium">This work</th>
                  <th className="py-2 font-medium">Also serves</th>
                </tr>
              </thead>
              <tbody>
                {OVERLAPS.map(([work, serves]) => (
                  <tr key={work} className="border-b border-[var(--line)] last:border-b-0">
                    <td className="py-2 pr-3 align-top font-semibold text-[var(--ink)]">{work}</td>
                    <td className="py-2 align-top text-[var(--muted)]">{serves}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-lg border border-[var(--line)] bg-[var(--panel)] p-4">
          <h2 className="font-display text-base font-semibold m-0">Fixed this term</h2>
          <p className="text-xs text-[var(--muted)] mt-0.5 mb-3">
            Remaining Fall classes (weeks 1 to 6, through Tue Jan 5) and exam schedule. Thursday and Friday are class-free.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--line)] text-[var(--muted)] text-left">
                  <th className="py-1.5 pr-2 font-medium">Day</th>
                  <th className="py-1.5 pr-2 font-medium font-mono-num">Time</th>
                  <th className="py-1.5 pr-2 font-medium">Class</th>
                  <th className="py-1.5 font-medium">Where</th>
                </tr>
              </thead>
              <tbody>
                {[6, 0, 1, 2, 3].flatMap((d) =>
                  CLASSES.filter((c) => c.d === d).map((c, i) => (
                    <tr
                      key={`${d}-${c.s}-${c.n}`}
                      className="border-b border-[var(--line)] last:border-b-0"
                    >
                      <td className="py-1.5 pr-2 align-top font-medium whitespace-nowrap">
                        {i === 0 ? DOW[d] : ''}
                      </td>
                      <td className="py-1.5 pr-2 align-top font-mono-num whitespace-nowrap text-[var(--muted)]">
                        {c.s}–{c.e}
                      </td>
                      <td className="py-1.5 pr-2 align-top">
                        <div>{c.n}</div>
                        <div className="fa-rtl text-[11px] text-[var(--muted)]">{c.fa}</div>
                      </td>
                      <td className="py-1.5 align-top text-[var(--muted)]">{c.at}</td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>

          <h3 className="font-display text-sm font-semibold mt-4 mb-2 text-[var(--ink)]">
            Exams and dates
          </h3>
          <ul className="list-none m-0 p-0">
            {EVENTS.map((ev, i) => (
              <li
                key={`${ev.day}-${i}`}
                className="flex items-start justify-between gap-2 py-2 border-t border-[var(--line)] first:border-t-0 text-xs"
              >
                <div>
                  <div className="font-medium text-[var(--ink)]">{ev.t}</div>
                  <div className="text-[var(--muted)] font-mono-num mt-0.5">
                    {DOW[dowOf(ev.day)]} {fmtDay(ev.day)} {ev.day.slice(0, 4)} · {fmtJY(ev.day)}
                  </div>
                </div>
                <span className="font-mono-num text-[var(--muted)] whitespace-nowrap shrink-0">
                  {ev.day >= td ? `${diffDays(td, ev.day)}d` : 'past'}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-[var(--muted)] mt-2 mb-0">
            Flagged anomaly: Inventory Midterm listed on Fri Dec 11 (20 Azar, Iran weekend) — verify online / Thu 19 / Sat 21 Azar via LMS.
          </p>
        </section>
      </div>

      {tags.length > 0 && (
        <section className="rounded-lg border border-[var(--line)] bg-[var(--panel)] p-4">
          <h2 className="font-display text-base font-semibold m-0">Focusmeter tags</h2>
          <p className="text-xs text-[var(--muted)] mt-0.5 mb-3">
            Imported Focusmeter sessions carry a tag. Assign which track each tag maps into.
          </p>
          <div className="space-y-2">
            {tags.map((tag) => (
              <div
                key={tag}
                className="flex items-center justify-between gap-3 py-1.5 border-t border-[var(--line)] first:border-t-0"
              >
                <span className="text-sm text-[var(--ink)] truncate">{tag}</span>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-mono-num text-[var(--muted)]">
                    {fh(hrs(idx.tags[tag]))}
                  </span>
                  <select
                    value={tagTrack(tag, settings.tagMap)}
                    onChange={(e) => onTagMapChange(tag, e.target.value as TrackId)}
                    aria-label={`Track for Focusmeter tag ${tag}`}
                    className="min-h-[36px] px-2.5 py-1 rounded border border-[var(--line)] bg-[var(--bg)] text-xs text-[var(--ink)]"
                  >
                    {TRACKS.map((tr) => (
                      <option key={tr.id} value={tr.id}>
                        {tr.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
