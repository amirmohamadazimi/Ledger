import React, { useState } from 'react';
import type {
  ActiveTimer,
  CalendarMode,
  IndexedLedger,
  LedgerSettings,
  PlanTrackId,
  ScheduleResult,
  TaskDef,
  TaskSlicesMap,
  TrackId,
  WeekBudgetOverride,
  WeekDayAssignments,
  WeekDayPlansMap,
  WeekReviewEntry,
} from '../core/types';
import { PLAN_TRACKS, TR, TRACKS, trackColor } from '../core/programData';
import {
  addDays,
  curWeek,
  DOW,
  dowOf,
  fh,
  fmtDay,
  fmtJ,
  hrs,
  KIND_LABEL,
  sumObj,
  today,
  weekNo,
  weekStart,
  weekStartOf,
} from '../core/dates';
import {
  budgetOf,
  classHoursOn,
  classesOn,
  dayTargetOf,
  eventsIn,
  loggedHoursForTask,
  periodOf,
  queryRange,
  relaxSecInRange,
  resolveTask,
  uniPlanOf,
} from '../core/scheduler';
import {
  buildDayTip,
  ChartTooltip,
  HourBarsChart,
  PvaRows,
  ReadoutGrid,
  StackedDayBarsChart,
  TrackLegend,
  useChartTooltip,
} from './Charts';
import { TaskRow } from './TaskRow';
import { ReviewView } from './ReviewView';
import { WeekController } from './WeekController';
import { findPinnedDayForTask, type CrossWeekMovePlan } from '../core/weekBoard';

interface CalendarViewProps {
  mode: CalendarMode;
  onModeChange: (m: CalendarMode) => void;
  week: number;
  onSelectWeek: (w: number) => void;
  month: string; // YYYY-MM
  idx: IndexedLedger;
  schedule: ScheduleResult;
  doneMap: Record<string, number>;
  priorMap: Record<string, number>;
  settings: LedgerSettings;
  budgets: Record<string, WeekBudgetOverride>;
  reviews: Record<string, WeekReviewEntry>;
  custom: TaskDef[];
  taskSlices: TaskSlicesMap;
  weekPlans: WeekDayPlansMap;
  onToggleDone: (id: string, done: boolean) => Promise<void>;
  onSaveTaskSlices: (taskId: string, weeks: Record<number, number>) => Promise<void>;
  onSaveWeekPlan: (weekStartDay: string, next: WeekDayAssignments) => Promise<void>;
  onMoveTaskToDate: (params: {
    taskId: string;
    targetDay: string;
    sourceDay?: string;
    taskHours?: number;
  }) => Promise<CrossWeekMovePlan>;
  onDeleteCustom: (id: string) => Promise<void>;
  onSaveWeekBudget: (weekStartDay: string, next: WeekBudgetOverride) => Promise<void>;
  onSaveReview: (
    weekStartDay: string,
    fields: { done: string; slipped: string; mistakes: string; recs: string },
  ) => Promise<void>;
  onStartTimer?: (timer: ActiveTimer) => Promise<void>;
  onJumpToFocus?: () => void;
  notify: (msg: string) => void;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  mode,
  onModeChange,
  week,
  onSelectWeek,
  month,
  idx,
  schedule,
  doneMap,
  priorMap,
  settings,
  budgets,
  reviews,
  custom,
  taskSlices,
  weekPlans,
  onToggleDone,
  onSaveTaskSlices,
  onSaveWeekPlan,
  onMoveTaskToDate,
  onDeleteCustom,
  onSaveWeekBudget,
  onSaveReview,
  onStartTimer,
  onJumpToFocus,
  notify,
}) => {
  const [editingBudgets, setEditingBudgets] = useState(false);
  const [draftBudgets, setDraftBudgets] = useState<Record<PlanTrackId, string>>({
    quant: '0',
    uni: '0',
    scf: '0',
    res: '0',
    ai: '0',
    career: '0',
  });
  const { tip, hide, onPointerMove, onFocus } = useChartTooltip();

  const toggleControl = (
    <div className="flex items-center justify-between gap-3 flex-wrap">
      <div
        role="group"
        aria-label="Calendar span"
        className="inline-flex p-1 rounded-lg bg-[var(--soft)] border border-[var(--line)]"
      >
        {(['week', 'month', 'review'] as CalendarMode[]).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => {
              setEditingBudgets(false);
              onModeChange(m);
            }}
            className={`min-h-[34px] px-4 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === m
                ? 'bg-[var(--panel)] text-[var(--ink)] shadow-xs'
                : 'text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
          >
            {m === 'week' ? 'Week' : m === 'month' ? 'Month' : 'Review'}
          </button>
        ))}
      </div>
      <span className="text-xs text-[var(--muted)]">
        Weeks start on Saturday · days run until 03:00 AM · dual Gregorian &amp; Jalali dates
      </span>
    </div>
  );

  if (mode === 'review') {
    return (
      <div className="space-y-4">
        {toggleControl}
        <ReviewView
          week={week}
          idx={idx}
          settings={settings}
          budgets={budgets}
          reviews={reviews}
          onSaveReview={onSaveReview}
          notify={notify}
        />
      </div>
    );
  }

  if (mode === 'week') {
    const ws = weekStart(week);
    const we = addDays(ws, 7);
    const p = periodOf(week);
    const r = queryRange(idx, ws, we);
    const b = budgetOf(week, settings, budgets);
    const bt = sumObj(b);
    const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
    const onPlan = bt
      ? Math.round(
          (PLAN_TRACKS.reduce((s, t) => s + Math.min(hrs(r.byTrack[t] || 0), b[t]), 0) / bt) * 100,
        )
      : 0;
    const clsHours = days.reduce((s, d) => s + classHoursOn(d), 0);
    const relaxMin = Math.round(relaxSecInRange(idx, ws, we) / 60);
    let bigTrack: TrackId | '' = '';
    let bigVal = 0;
    for (const t in r.byTrack) {
      const v = r.byTrack[t as TrackId] || 0;
      if (v > bigVal) {
        bigVal = v;
        bigTrack = t as TrackId;
      }
    }

    const startEditing = () => {
      const next = {} as Record<PlanTrackId, string>;
      PLAN_TRACKS.forEach((t) => {
        next[t] = String(b[t]);
      });
      setDraftBudgets(next);
      setEditingBudgets(true);
    };

    const commitEditing = async () => {
      const body = {} as WeekBudgetOverride;
      PLAN_TRACKS.forEach((t) => {
        const val = Number(draftBudgets[t]);
        body[t] = Number.isFinite(val) && val >= 0 ? val : 0;
      });
      setEditingBudgets(false);
      await onSaveWeekBudget(ws, body);
      notify(`Saved custom hours for week ${week}.`);
    };

    const cw = curWeek();
    const worked = idx.byTaskWeek[week] || {};
    const weekEvents = eventsIn(ws, we);
    const activeTracks = TRACKS.map((t) => t.id).filter((t) => (r.byTrack[t] || 0) > 0);

    return (
      <div className="space-y-4">
        {toggleControl}

        <ReadoutGrid
          items={[
            {
              label: 'Focus',
              value: (
                <>
                  {fh(hrs(r.tot))}
                  {bt > 0 && <span className="text-sm font-normal text-[var(--muted)]"> / {fh(bt)}</span>}
                </>
              ),
              sub: bt ? (hrs(r.tot) >= bt ? 'Week plan met' : `${fh(bt - hrs(r.tot))} to go`) : 'No plan',
            },
            {
              label: 'On plan',
              value: bt ? `${onPlan}%` : 'None',
              sub: relaxMin > 0 ? `${relaxMin}m relaxing logged` : 'Hours aligned to target',
            },
            {
              label: 'Active days',
              value: (
                <>
                  {r.active} <span className="text-sm font-normal text-[var(--muted)]">/ 7</span>
                </>
              ),
              sub: bigTrack ? `Most time: ${TR[bigTrack].name}` : 'No focus yet',
            },
            {
              label: 'In class',
              value: clsHours ? fh(clsHours) : 'None',
              sub: p ? KIND_LABEL[p.kind] : '',
            },
          ]}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <section className="lg:col-span-7 rounded-lg border border-[var(--line)] bg-[var(--panel)] p-4">
            <h2 className="font-display text-base font-semibold m-0">Focus per day</h2>
            <p className="text-xs text-[var(--muted)] mt-0.5 mb-3">
              Bars show logged focus split by track. The horizontal tick marks each day&apos;s plan.
            </p>
            <StackedDayBarsChart days={days} idx={idx} settings={settings} budgets={budgets} />
            <TrackLegend tracks={activeTracks} markerLabel="Planned" />
          </section>

          <section className="lg:col-span-5 rounded-lg border border-[var(--line)] bg-[var(--panel)] p-4">
            <div className="flex items-center justify-between gap-2 mb-1">
              <h2 className="font-display text-base font-semibold m-0">Planned &amp; done</h2>
              {p && (
                <button
                  type="button"
                  onClick={editingBudgets ? commitEditing : startEditing}
                  className="min-h-[34px] px-3 py-1 rounded-md text-xs font-medium bg-[var(--accent-soft)] text-[var(--accent)] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {editingBudgets ? 'Save hours' : 'Change hours'}
                </button>
              )}
            </div>
            <p className="text-xs text-[var(--muted)] mt-0.5 mb-3">
              Bar: logged hours. Upright tick: planned target.
              {budgets[ws] ? ' Custom override active.' : ''}
            </p>
            <PvaRows
              actSec={r.byTrack}
              budHours={b}
              editing={editingBudgets}
              draftBudgets={draftBudgets}
              onDraftChange={(tr, val) => setDraftBudgets((prev) => ({ ...prev, [tr]: val }))}
            />
          </section>
        </div>

        <WeekController
          week={week}
          schedule={schedule}
          settings={settings}
          budgets={budgets}
          custom={custom}
          doneMap={doneMap}
          idx={idx}
          allWeekPlans={weekPlans}
          onSaveWeekPlan={onSaveWeekPlan}
          onMoveTaskToDate={onMoveTaskToDate}
          onSelectWeek={onSelectWeek}
          onToggleDone={onToggleDone}
          onStartTimer={onStartTimer}
          onJumpToFocus={onJumpToFocus}
          notify={notify}
        />

        <section className="rounded-lg border border-[var(--line)] bg-[var(--panel)] p-4">
          <h2 className="font-display text-base font-semibold m-0">What to work on</h2>
          <p className="text-xs text-[var(--muted)] mt-0.5 mb-3">
            The next tasks in each track, scheduled up to this week&apos;s hours. Updates live as you tick tasks or log time.
          </p>

          {weekEvents.length > 0 && (
            <ul className="list-none m-0 p-0 mb-3">
              {weekEvents.map((ev, i) => (
                <li
                  key={`${ev.day}-${i}`}
                  className="flex items-start justify-between gap-3 py-2 border-b border-[var(--line)]"
                >
                  <div>
                    <div className="text-sm font-medium text-[var(--ink)]">{ev.t}</div>
                    <div className="text-xs text-[var(--muted)] font-mono-num">
                      {DOW[dowOf(ev.day)]} {fmtDay(ev.day)} · {fmtJ(ev.day)}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-mono-num font-medium shrink-0 ${
                      ev.k === 'exam' ? 'text-[var(--bad)]' : 'text-[var(--accent)]'
                    }`}
                  >
                    {ev.k}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {PLAN_TRACKS.map((tr) => {
            const items: Record<string, { plan: number; did: number; sliced?: boolean }> = {};
            const plannedList =
              tr === 'uni'
                ? uniPlanOf(week, settings, budgets).map((x) => ({ ...x, sliced: false }))
                : week >= cw
                  ? schedule.plan[week]?.[tr] || []
                  : [];
            plannedList.forEach((x) => {
              items[x.id] = { plan: x.h, did: 0, sliced: Boolean(x.sliced) };
            });
            for (const id in worked) {
              const t = resolveTask(id, custom);
              if (t && t.track === tr) {
                items[id] = items[id] || { plan: 0, did: 0 };
                items[id].did = hrs(worked[id]);
              }
            }
            const ids = Object.keys(items);
            if (!ids.length && !(b[tr] > 0)) return null;

            return (
              <div key={tr} className="mt-4 first:mt-0">
                <div className="flex items-center justify-between gap-2 pb-1.5 text-xs font-semibold text-[var(--muted)]">
                  <span className="inline-flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-[2px]"
                      style={{ backgroundColor: trackColor(tr) }}
                      aria-hidden="true"
                    />
                    {TR[tr].long}
                  </span>
                  <span className="font-mono-num font-normal">
                    {fh(hrs(r.byTrack[tr] || 0))} of {fh(b[tr] || 0)}
                  </span>
                </div>
                {ids.length > 0 ? (
                  <ul className="list-none m-0 p-0">
                    {ids.map((id) => {
                      const task = resolveTask(id, custom);
                      if (!task) return null;
                      return (
                        <TaskRow
                          key={id}
                          task={task}
                          done={Boolean(doneMap[id])}
                          loggedHours={loggedHoursForTask(id, priorMap, idx.byTask)}
                          planThisWeek={items[id].plan}
                          didThisWeek={items[id].did}
                          pinnedDay={findPinnedDayForTask(weekPlans, id)}
                          isSlicedThisWeek={items[id].sliced}
                          slices={taskSlices[id]}
                          onMoveToDate={async (taskId, targetDay) => {
                            const plan = await onMoveTaskToDate({
                              taskId,
                              targetDay,
                              taskHours: items[id].plan || task.h,
                            });
                            if (plan.changed) {
                              notify(
                                `Moved "${task.t}" to ${DOW[dowOf(targetDay)]} ${fmtDay(targetDay)} (Week ${weekNo(targetDay)}).`,
                              );
                            }
                          }}
                          onSaveSlices={async (taskId, weeks) => {
                            await onSaveTaskSlices(taskId, weeks);
                            notify(`Updated week slices for "${task.t}".`);
                          }}
                          onToggleDone={onToggleDone}
                          onDeleteCustom={onDeleteCustom}
                        />
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-xs text-[var(--muted)] m-0 py-1">
                    {week < cw
                      ? 'No time was logged on a specific task in this track.'
                      : b[tr] > 0 && hrs(r.byTrack[tr] || 0) >= b[tr]
                        ? 'This week’s hours are complete. Assign a task name to view it here.'
                        : 'Nothing is waiting in this track.'}
                  </p>
                )}
              </div>
            );
          })}
        </section>

        <section className="rounded-lg border border-[var(--line)] bg-[var(--panel)] p-4">
          <h2 className="font-display text-base font-semibold m-0">Shape of the week</h2>
          <p className="text-xs text-[var(--muted)] mt-0.5 mb-3">
            Which track sits on which day. Lighter class days carry the deeper blocks.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs min-w-[520px]">
              <thead>
                <tr className="border-b border-[var(--line)] text-[var(--muted)] text-left">
                  <th className="py-2 pr-3 font-medium">Day</th>
                  <th className="py-2 pr-3 font-medium">Classes</th>
                  <th className="py-2 pr-3 font-medium">Focus plan</th>
                  <th className="py-2 text-right font-medium font-mono-num">Done / plan</th>
                </tr>
              </thead>
              <tbody>
                {days.map((d) => {
                  const c = classesOn(d);
                  const t = dayTargetOf(d, settings, budgets);
                  const a = hrs(sumObj(idx.byDay[d]));
                  const isToday = d === today();
                  return (
                    <tr
                      key={d}
                      className={`border-b border-[var(--line)] last:border-b-0 ${
                        isToday ? 'bg-[var(--accent-soft)]' : ''
                      }`}
                    >
                      <td className="py-2 pr-3 align-top whitespace-nowrap font-medium">
                        {DOW[dowOf(d)]} {fmtDay(d)}
                      </td>
                      <td className="py-2 pr-3 align-top text-[var(--muted)]">
                        {c.length
                          ? c.map((x, i) => (
                              <div key={i}>
                                <span className="font-mono-num">{x.s}</span> {x.n}
                              </div>
                            ))
                          : 'None'}
                      </td>
                      <td className="py-2 pr-3 align-top">
                        {Object.keys(t).length ? (
                          Object.entries(t).map(([k, val]) => (
                            <div key={k} className="inline-flex items-center gap-1.5 mr-3">
                              <span
                                className="w-2 h-2 rounded-[2px] shrink-0"
                                style={{ backgroundColor: trackColor(k as TrackId) }}
                                aria-hidden="true"
                              />
                              <span>
                                {TR[k as TrackId].name}{' '}
                                <span className="font-mono-num">{fh(val || 0)}</span>
                              </span>
                            </div>
                          ))
                        ) : (
                          <span className="text-[var(--muted)]">Rest</span>
                        )}
                      </td>
                      <td className="py-2 text-right align-top font-mono-num whitespace-nowrap">
                        {fh(a)} / {fh(sumObj(t))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  // Month mode
  const y = Number(month.slice(0, 4));
  const mo = Number(month.slice(5));
  const first = `${month}-01`;
  const nd = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const end = addDays(first, nd);
  const prevMonthStr = new Date(Date.UTC(y, mo - 2, 1)).toISOString().slice(0, 7);
  const r = queryRange(idx, first, end);
  const pv = queryRange(idx, `${prevMonthStr}-01`, first);
  const days = Array.from({ length: nd }, (_, i) => addDays(first, i));
  let bud = 0;
  days.forEach((d) => {
    bud += sumObj(dayTargetOf(d, settings, budgets));
  });
  const delta = hrs(r.tot - pv.tot);

  let bigT: TrackId | '' = '';
  let bigV = 0;
  let bestD = '';
  let bestV = 0;
  for (const t in r.byTrack) {
    const v = r.byTrack[t as TrackId] || 0;
    if (v > bigV) {
      bigV = v;
      bigT = t as TrackId;
    }
  }
  for (const d in r.days) {
    if (r.days[d] > bestV) {
      bestV = r.days[d];
      bestD = d;
    }
  }

  const maxDaySec = Math.max(1, ...days.map((d) => r.days[d] || 0));
  const leadBlanks = (dowOf(first) - 6 + 7) % 7;
  const weekRows: { start: string; doneH: number; budH: number }[] = [];
  for (let w0 = weekStartOf(first); w0 < end; w0 = addDays(w0, 7)) {
    const s2 = queryRange(idx, w0, addDays(w0, 7));
    weekRows.push({
      start: w0,
      doneH: hrs(s2.tot),
      budH: sumObj(budgetOf(weekNo(w0), settings, budgets)),
    });
  }
  const activeTracks = TRACKS.map((t) => t.id).filter((t) => (r.byTrack[t] || 0) > 0);

  return (
    <div className="space-y-4" onPointerLeave={hide}>
      {toggleControl}

      <ReadoutGrid
        items={[
          {
            label: 'Focus',
            value: (
              <>
                {fh(hrs(r.tot))}
                {bud > 0 && <span className="text-sm font-normal text-[var(--muted)]"> / {fh(bud)}</span>}
              </>
            ),
            sub: pv.tot
              ? `${delta >= 0 ? 'Up' : 'Down'} ${fh(Math.abs(delta))} vs prior month`
              : 'First month with logged time',
          },
          {
            label: 'Active days',
            value: (
              <>
                {r.active} <span className="text-sm font-normal text-[var(--muted)]">/ {nd}</span>
              </>
            ),
            sub: r.active ? `${fh(hrs(r.tot) / r.active)} per active day` : 'No days over 10m',
          },
          {
            label: 'Biggest track',
            value: bigT ? TR[bigT].name : 'None',
            sub: bigT && r.tot ? `${Math.round((bigV / r.tot) * 100)}% of month` : '',
          },
          {
            label: 'Best day',
            value: bestD ? fh(hrs(bestV)) : 'None',
            sub: bestD ? `${DOW[dowOf(bestD)]} ${fmtDay(bestD)}` : '',
          },
        ]}
      />

      <section className="rounded-lg border border-[var(--line)] bg-[var(--panel)] p-4">
        <h2 className="font-display text-base font-semibold m-0">Focus per day</h2>
        <p className="text-xs text-[var(--muted)] mt-0.5 mb-3">
          Every day of the month split by track.{bud > 0 ? ' Short horizontal ticks mark the daily plan.' : ''}
        </p>
        <StackedDayBarsChart
          days={days}
          idx={idx}
          settings={settings}
          budgets={budgets}
          monthMode
        />
        <TrackLegend tracks={activeTracks} markerLabel={bud > 0 ? 'Planned' : undefined} />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <section className="rounded-lg border border-[var(--line)] bg-[var(--panel)] p-4">
          <h2 className="font-display text-base font-semibold m-0">Calendar</h2>
          <p className="text-xs text-[var(--muted)] mt-0.5 mb-3">
            Stronger shading indicates more logged focus. Weeks start on Saturday.
          </p>
          <div className="grid grid-cols-7 gap-1 max-w-[380px]">
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={`h-${i}`}
                className="text-center text-[11px] font-mono-num font-medium text-[var(--muted)] pb-1"
              >
                {DOW[(6 + i) % 7][0]}
              </div>
            ))}
            {Array.from({ length: leadBlanks }, (_, i) => (
              <div key={`b-${i}`} />
            ))}
            {days.map((d) => {
              const v = r.days[d] || 0;
              const q = v / maxDaySec;
              const tipText = buildDayTip(d, idx, settings, budgets, true);
              return (
                <div
                  key={d}
                  tabIndex={0}
                  role="img"
                  aria-label={tipText.replace(/\n/g, ', ')}
                  onPointerMove={onPointerMove(tipText)}
                  onFocus={onFocus(tipText)}
                  onBlur={hide}
                  className="aspect-square rounded flex items-end justify-end p-1 text-[10px] font-mono-num select-none"
                  style={{
                    backgroundColor: v
                      ? `color-mix(in srgb, var(--accent) ${Math.round(14 + q * 76)}%, var(--panel))`
                      : 'var(--soft)',
                    color: q > 0.5 ? 'var(--panel)' : 'var(--muted)',
                  }}
                >
                  {Number(d.slice(8))}
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-lg border border-[var(--line)] bg-[var(--panel)] p-4 space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold m-0">Where the month went</h2>
            <p className="text-xs text-[var(--muted)] mt-0.5 mb-3">Share of logged focus by track.</p>
            {r.tot > 0 ? (
              <div className="space-y-2">
                {TRACKS.filter((t) => (r.byTrack[t.id] || 0) > 0)
                  .sort((a, b) => (r.byTrack[b.id] || 0) - (r.byTrack[a.id] || 0))
                  .map((t) => {
                    const sec = r.byTrack[t.id] || 0;
                    const pct = Math.round((sec / r.tot) * 100);
                    return (
                      <div
                        key={t.id}
                        className="grid grid-cols-[minmax(82px,100px)_1fr_minmax(88px,auto)] gap-3 items-center text-sm"
                      >
                        <span className="inline-flex items-center gap-2 truncate">
                          <span
                            className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                            style={{ backgroundColor: trackColor(t.id) }}
                            aria-hidden="true"
                          />
                          {t.name}
                        </span>
                        <div className="relative h-3 rounded-[3px] bg-[var(--soft)]">
                          <div
                            className="absolute inset-y-0 left-0 rounded-[3px]"
                            style={{
                              width: `${((sec / r.tot) * 100).toFixed(1)}%`,
                              backgroundColor: trackColor(t.id),
                            }}
                          />
                        </div>
                        <span className="text-right font-mono-num text-xs text-[var(--muted)] whitespace-nowrap">
                          {fh(hrs(sec))} · {pct}%
                        </span>
                      </div>
                    );
                  })}
              </div>
            ) : (
              <p className="text-xs text-[var(--muted)] m-0">Nothing logged in this month yet.</p>
            )}
          </div>

          <div className="pt-4 border-t border-[var(--line)]">
            <h3 className="font-display text-sm font-semibold m-0">Week totals</h3>
            <p className="text-xs text-[var(--muted)] mt-0.5 mb-2.5">
              Bar: logged. Upright line: planned week target.
            </p>
            <div className="space-y-2">
              {weekRows.map((wk) => {
                const mx = Math.max(wk.budH, wk.doneH, 20);
                return (
                  <div
                    key={wk.start}
                    className="grid grid-cols-[72px_1fr_88px] gap-3 items-center text-xs"
                  >
                    <span className="font-mono-num text-[var(--ink)]">{fmtDay(wk.start)}</span>
                    <div className="relative h-3 rounded-[3px] bg-[var(--soft)]">
                      <div
                        className="absolute inset-y-0 left-0 rounded-[3px] bg-[var(--accent)]"
                        style={{ width: `${((wk.doneH / mx) * 100).toFixed(1)}%` }}
                      />
                      {wk.budH > 0 && (
                        <div
                          className="absolute -top-1 -bottom-1 w-[2px] bg-[var(--ink)]"
                          style={{ left: `calc(${((wk.budH / mx) * 100).toFixed(1)}% - 1px)` }}
                        />
                      )}
                    </div>
                    <span className="text-right font-mono-num text-[var(--muted)] whitespace-nowrap">
                      {fh(wk.doneH)} / {wk.budH ? fh(wk.budH) : 'none'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      <section className="rounded-lg border border-[var(--line)] bg-[var(--panel)] p-4">
        <h2 className="font-display text-base font-semibold m-0">When you focus</h2>
        <p className="text-xs text-[var(--muted)] mt-0.5 mb-3">
          Focus by hour of day in this month. Your peak focus hour is highlighted.
        </p>
        <HourBarsChart summary={r} />
      </section>

      <ChartTooltip tip={tip} />
    </div>
  );
};
