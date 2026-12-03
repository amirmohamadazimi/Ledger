import type {
  CalendarEvent,
  ClassItem,
  FocusSession,
  IndexedLedger,
  LedgerSettings,
  MilestoneDef,
  PeriodDef,
  PlanTrackId,
  QueueTrackId,
  RangeSummary,
  ScheduleResult,
  TaskDef,
  TaskSlicesMap,
  TrackId,
  WeekBudgetOverride,
} from './types';
import {
  BASE_DONE,
  BASE_PRIOR,
  BASE_WEEKLY,
  CLASSES,
  DAY_W,
  DEFAULT_MASTER_SLICES,
  EVENTS,
  PERIODS,
  PLAN_TRACKS,
  QUEUE,
  QUEUE_TRACKS,
  TASKS,
  TERM1,
  TR,
  UNI,
  UNI_DELIVERABLES,
  uniShape,
} from './programData';
import {
  addDays,
  curWeek,
  dowOf,
  hm2h,
  hrs,
  r05,
  r25,
  sumObj,
  today,
  weekNo,
  weekStart,
} from './dates';

const TAG_GUESS: Record<string, TrackId> = {
  quant: 'quant',
  stats: 'quant',
  freund: 'quant',
  uni: 'uni',
  university: 'uni',
  scf: 'scf',
  planc: 'scf',
  research: 'res',
  res: 'res',
  dea: 'res',
  ai: 'ai',
  languages: 'ai',
  lang: 'ai',
  ielts: 'ai',
  german: 'ai',
  career: 'career',
  relax: 'relax',
  rest: 'relax',
  break: 'relax',
};

export function tagTrack(tag: string | undefined, tagMap: Record<string, TrackId>): TrackId {
  const raw = String(tag || '').trim();
  if (raw && tagMap[raw] && tagMap[raw] in TR) return tagMap[raw];
  return TAG_GUESS[raw.toLowerCase()] || 'other';
}

export function effectiveTrack(s: FocusSession, tagMap: Record<string, TrackId>): TrackId {
  if (s.type === 'rest' || s.track === 'relax') return 'relax';
  if (s.track && s.track in TR) return s.track as TrackId;
  return tagTrack(s.tag, tagMap);
}

export function reindexSessions(
  sessions: Record<string, FocusSession>,
  tagMap: Record<string, TrackId>,
): IndexedLedger {
  const byDay: Record<string, Partial<Record<TrackId, number>>> = {};
  const relaxByDay: Record<string, number> = {};
  let relaxTotalSec = 0;
  const byTask: Record<string, number> = {};
  const byTaskWeek: Record<number, Record<string, number>> = {};
  const list: Record<string, IndexedLedger['list'][string]> = {};
  const tags: Record<string, number> = {};
  const dayHour: Record<string, number[]> = {};
  let n = 0;
  let pomodoroCount = 0;
  let relaxCount = 0;

  for (const k in sessions) {
    const s = sessions[k];
    if (!s) continue;
    const isRelax = s.type === 'rest' || s.track === 'relax';
    const tr = effectiveTrack(s, tagMap);
    const tz = s.tz || 0;
    const day0 = new Date((s.s + tz * 60) * 1000).toISOString().slice(0, 10);

    // Always include in day list so timelines & daily logs show both focus and relaxing breaks
    (list[day0] = list[day0] || []).push({ key: k, month: s.month || day0.slice(0, 7), tr, s });

    if (isRelax) {
      const sec = Math.max(0, s.focus || 0);
      relaxByDay[day0] = (relaxByDay[day0] || 0) + sec;
      relaxTotalSec += sec;
      if (sec >= 300) relaxCount++;
      continue;
    }

    n++;
    if ((s.focus || 0) >= 2700) {
      pomodoroCount++;
    }
    if (s.tag) tags[s.tag] = (tags[s.tag] || 0) + (s.focus || 0);
    if (s.task) {
      byTask[s.task] = (byTask[s.task] || 0) + (s.focus || 0);
      const w = weekNo(day0);
      byTaskWeek[w] = byTaskWeek[w] || {};
      byTaskWeek[w][s.task] = (byTaskWeek[w][s.task] || 0) + (s.focus || 0);
    }
    const blocks: [number, number][] =
      s.blocks && s.blocks.length ? s.blocks : [[s.s, s.focus || 0]];
    blocks.forEach((b) => {
      let t = b[0];
      let left = b[1];
      while (left > 0) {
        const L = new Date((t + tz * 60) * 1000);
        const day = L.toISOString().slice(0, 10);
        const h = L.getUTCHours();
        const chunk = Math.min(left, 3600 - (L.getUTCMinutes() * 60 + L.getUTCSeconds()));
        if (chunk <= 0) break;
        const d = (byDay[day] = byDay[day] || {});
        d[tr] = (d[tr] || 0) + chunk;
        const dh = (dayHour[day] = dayHour[day] || new Array<number>(24).fill(0));
        dh[h] += chunk;
        t += chunk;
        left -= chunk;
      }
    });
  }

  return {
    byDay,
    relaxByDay,
    relaxTotalSec,
    byTask,
    byTaskWeek,
    list,
    tags,
    dayHour,
    n,
    pomodoroCount,
    relaxCount,
  };
}

export function queryRange(idx: IndexedLedger, a: string, bEx: string): RangeSummary {
  const r: RangeSummary = {
    tot: 0,
    byTrack: {},
    days: {},
    active: 0,
    byHour: new Array<number>(24).fill(0),
  };
  for (let d = a; d < bEx; d = addDays(d, 1)) {
    const o = idx.byDay[d];
    if (!o) continue;
    const t = sumObj(o);
    r.days[d] = t;
    r.tot += t;
    if (t >= 600) r.active++;
    for (const k in o) {
      const tk = k as TrackId;
      r.byTrack[tk] = (r.byTrack[tk] || 0) + (o[tk] || 0);
    }
    (idx.dayHour[d] || []).forEach((v, h) => {
      r.byHour[h] += v;
    });
  }
  return r;
}

export function relaxSecInRange(idx: IndexedLedger, a: string, bEx: string): number {
  let tot = 0;
  for (let d = a; d < bEx; d = addDays(d, 1)) {
    tot += idx.relaxByDay[d] || 0;
  }
  return tot;
}

export function periodOf(w: number): PeriodDef | null {
  if (w < 1) return null;
  for (const p of PERIODS) {
    if (w >= p.a && w <= p.b) return p;
  }
  return PERIODS[PERIODS.length - 1];
}

export function budgetOf(
  w: number,
  settings: LedgerSettings,
  budgets: Record<string, WeekBudgetOverride>,
  plain = false,
): Record<PlanTrackId, number> {
  const p = periodOf(w);
  const o = plain ? null : budgets[weekStart(w)];
  const k = plain ? 1 : (settings.weekly || BASE_WEEKLY) / BASE_WEEKLY;
  const out = {} as Record<PlanTrackId, number>;
  PLAN_TRACKS.forEach((t) => {
    out[t] = o && o[t] != null ? Number(o[t]) : p ? r05(p.bud[t] * k) : 0;
  });
  return out;
}

export function dayTargetOf(
  day: string,
  settings: LedgerSettings,
  budgets: Record<string, WeekBudgetOverride>,
): Partial<Record<PlanTrackId, number>> {
  const w = weekNo(day);
  const p = periodOf(w);
  const out: Partial<Record<PlanTrackId, number>> = {};
  if (!p) return out;
  const b = budgetOf(w, settings, budgets);
  const d = dowOf(day);
  PLAN_TRACKS.forEach((t) => {
    const wt = p.kind === 'teach' ? (DAY_W.teach[t]?.[d] ?? 0) : DAY_W.flat[d] ?? 0;
    if (b[t] * wt > 0.01) out[t] = b[t] * wt;
  });
  return out;
}

export function classesOn(day: string): ClassItem[] {
  const w = weekNo(day);
  return w >= TERM1[0] && w <= TERM1[1] ? CLASSES.filter((c) => c.d === dowOf(day)) : [];
}

export function classHoursOn(day: string): number {
  return classesOn(day).reduce((acc, c) => acc + hm2h(c.e) - hm2h(c.s), 0);
}

export function uniPlanOf(
  w: number,
  settings: LedgerSettings,
  budgets: Record<string, WeekBudgetOverride>,
): { id: string; h: number }[] {
  const sh = uniShape(w);
  const tot = sumObj(sh);
  const b = budgetOf(w, settings, budgets).uni;
  if (!b || !tot) return [];
  return Object.keys(sh)
    .map((id) => ({ id, h: r25((sh[id] * b) / tot) }))
    .filter((x) => x.h > 0);
}

export function eventsIn(a: string, bEx: string): CalendarEvent[] {
  return EVENTS.filter((e) => e.day >= a && e.day < bEx);
}

export function resolveTask(id: string, custom: TaskDef[]): TaskDef | null {
  if (!id) return null;
  return TASKS[id] || custom.find((c) => c.id === id) || null;
}

export function queueForTrack(tr: QueueTrackId, custom: TaskDef[]): string[] {
  return custom
    .filter((c) => c.track === tr)
    .map((c) => c.id)
    .concat(QUEUE[tr] || []);
}

export function loggedHoursForTask(
  id: string,
  prior: Record<string, number>,
  byTaskSec: Record<string, number>,
): number {
  return (prior[id] || 0) + hrs(byTaskSec[id] || 0);
}

export function makeSchedule(params: {
  fromW: number;
  done: Record<string, number>;
  prior: Record<string, number>;
  idx: IndexedLedger;
  settings: LedgerSettings;
  budgets: Record<string, WeekBudgetOverride>;
  custom: TaskDef[];
  taskSlices?: TaskSlicesMap;
  live: boolean;
}): ScheduleResult {
  const { fromW, done, prior, idx, settings, budgets, custom, live } = params;
  const taskSlices = live ? params.taskSlices || {} : {};
  const plan: ScheduleResult['plan'] = {};
  const fin: Record<string, number> = {};
  const first: Record<string, number> = {};

  QUEUE_TRACKS.forEach((tr) => {
    const ids = (live ? queueForTrack(tr, custom) : QUEUE[tr]).filter((id) => {
      const t = live ? resolveTask(id, custom) : TASKS[id];
      return Boolean(t && !done[id] && !t.opt);
    });

    const rem0 = (id: string): number => {
      const t = (live ? resolveTask(id, custom) : TASKS[id])!;
      const r = t.h - (prior[id] || 0) - (live ? hrs(idx.byTask[id] || 0) : 0);
      return r > 0.05 ? r : 0.5;
    };

    // Pass 1: Honor user-defined cross-week task hour slices first
    const slicedUsedByWeek: Record<number, number> = {};
    const slicedTotalByTask: Record<string, number> = {};
    const lastSliceWeekByTask: Record<string, number> = {};

    ids.forEach((id) => {
      const slices = taskSlices[id];
      if (!slices) return;
      const weekNums = Object.keys(slices)
        .map((wStr) => Number(wStr))
        .filter((wNum) => Number.isInteger(wNum) && wNum >= fromW && wNum <= 160)
        .sort((a, b) => a - b);

      for (const wNum of weekNums) {
        const h = Number(slices[wNum]);
        if (!Number.isFinite(h) || h <= 0.01) continue;
        plan[wNum] = plan[wNum] || {};
        plan[wNum][tr] = plan[wNum][tr] || [];
        plan[wNum][tr]!.push({ id, h, sliced: true });
        if (first[id] == null || wNum < first[id]) first[id] = wNum;
        lastSliceWeekByTask[id] = Math.max(lastSliceWeekByTask[id] || 0, wNum);
        slicedUsedByWeek[wNum] = (slicedUsedByWeek[wNum] || 0) + h;
        slicedTotalByTask[id] = (slicedTotalByTask[id] || 0) + h;
      }
    });

    // Determine remaining unsliced hours per task
    const remainingIds: { id: string; rem: number }[] = [];
    ids.forEach((id) => {
      const totalRem = rem0(id);
      const sliced = slicedTotalByTask[id] || 0;
      const unsliced = totalRem - sliced;
      if (unsliced > 0.05) {
        remainingIds.push({ id, rem: unsliced });
      } else if (lastSliceWeekByTask[id]) {
        fin[id] = lastSliceWeekByTask[id];
      }
    });

    // Pass 2: Greedy forward schedule for any remaining unsliced hours
    let i = 0;
    let rem = remainingIds.length ? remainingIds[0].rem : 0;

    for (let w = fromW; w <= 160 && i < remainingIds.length; w++) {
      let cap = budgetOf(w, settings, budgets, !live)[tr] || 0;
      if (live && w === fromW) {
        const ws = weekStart(w);
        cap = Math.max(0, cap - hrs(queryRange(idx, ws, addDays(ws, 7)).byTrack[tr] || 0));
      }
      cap = Math.max(0, cap - (slicedUsedByWeek[w] || 0));

      while (cap > 0.01 && i < remainingIds.length) {
        const t = (live ? resolveTask(remainingIds[i].id, custom) : TASKS[remainingIds[i].id])!;
        if ((t.minW || 0) > w) break;
        const take = Math.min(rem, cap);
        plan[w] = plan[w] || {};
        plan[w][tr] = plan[w][tr] || [];
        const existingEntry = plan[w][tr]!.find((sl) => sl.id === t.id);
        if (existingEntry) {
          existingEntry.h = Number((existingEntry.h + take).toFixed(2));
        } else {
          plan[w][tr]!.push({ id: t.id, h: take });
        }
        if (first[t.id] == null || w < first[t.id]) first[t.id] = w;
        rem -= take;
        cap -= take;
        if (rem <= 0.01) {
          fin[t.id] = Math.max(w, lastSliceWeekByTask[t.id] || 0);
          i++;
          if (i < remainingIds.length) rem = remainingIds[i].rem;
        }
      }
    }
  });

  return { plan, fin, first };
}

let cachedBaseline: ScheduleResult | null = null;
export function getBaselineSchedule(): ScheduleResult {
  if (!cachedBaseline) {
    const done = Object.fromEntries(BASE_DONE.map((id) => [id, 1]));
    const emptyIdx: IndexedLedger = {
      byDay: {},
      relaxByDay: {},
      relaxTotalSec: 0,
      byTask: {},
      byTaskWeek: {},
      list: {},
      tags: {},
      dayHour: {},
      n: 0,
      pomodoroCount: 0,
      relaxCount: 0,
    };
    cachedBaseline = makeSchedule({
      fromW: 9,
      done,
      prior: BASE_PRIOR,
      idx: emptyIdx,
      settings: { weekly: BASE_WEEKLY, tagMap: {} },
      budgets: {},
      custom: [],
      taskSlices: DEFAULT_MASTER_SLICES,
      live: true,
    });
  }
  return cachedBaseline;
}

export function milestoneStatus(
  m: MilestoneDef,
  sc: ScheduleResult,
  done: Record<string, number>,
): { done?: boolean; late?: boolean; w?: number } {
  if (m.fixed) return { w: m.fixed };
  const ids =
    m.ids || Object.keys(TASKS).filter((id) => TASKS[id].ph === m.ph && !TASKS[id].opt);
  const open = ids.filter((id) => !done[id]);
  if (!open.length) return { done: true };
  let w = 0;
  for (const id of open) {
    if (sc.fin[id] == null) return { late: true };
    w = Math.max(w, sc.fin[id]);
  }
  return { w };
}

export function taskOptionsForTrack(
  track: TrackId,
  sc: ScheduleResult,
  done: Record<string, number>,
  custom: TaskDef[],
  sel?: string,
  refDay?: string,
): TaskDef[] {
  let ids: string[] = [];
  if (track === 'uni') {
    const openDeliverables = UNI_DELIVERABLES.filter((d) => !done[d.id]).map((d) => d.id);
    ids = [...openDeliverables.slice(0, 12), ...UNI.map((u) => u[0])];
  } else if (track !== 'other' && track !== 'relax') {
    const w = Math.max(1, curWeek(refDay));
    const seen: Record<string, boolean> = {};
    [sc.plan[w]?.[track] || [], sc.plan[w + 1]?.[track] || []].forEach((arr) => {
      arr.forEach((x) => {
        if (!seen[x.id]) {
          seen[x.id] = true;
          ids.push(x.id);
        }
      });
    });
    queueForTrack(track, custom)
      .filter((id) => !done[id] && !seen[id])
      .slice(0, 14)
      .forEach((id) => ids.push(id));
  }
  if (sel && !ids.includes(sel) && resolveTask(sel, custom)) {
    ids.unshift(sel);
  }
  return ids.map((id) => resolveTask(id, custom)).filter((t): t is TaskDef => Boolean(t));
}

export function createSessionFromInput(params: {
  startMs: number;
  minutes: number;
  track: TrackId;
  task: string;
  note: string;
  src: FocusSession['src'];
  type?: 'work' | 'rest';
}): FocusSession {
  const s = Math.floor(params.startMs / 1000);
  const focus = Math.round(params.minutes * 60);
  const tz = -new Date(params.startMs).getTimezoneOffset();
  const local = new Date((s + tz * 60) * 1000).toISOString();
  const key = local.slice(0, 19).replace(/[-:]/g, '');
  const month = local.slice(0, 7);
  const resolvedType = params.type || (params.track === 'relax' ? 'rest' : 'work');
  return {
    key,
    month,
    s,
    e: s + focus,
    tz,
    type: resolvedType,
    tag: '',
    track: params.track,
    task: resolvedType === 'rest' ? '' : params.task || '',
    done: true,
    stop: false,
    target: focus,
    paused: 0,
    focus,
    blocks: [[s, focus]],
    note: params.note.trim().slice(0, 300),
    src: params.src,
  };
}

/** Deterministic starter sessions placed in the current week so charts and lists open alive. */
export function createSeedSessions(refDay = today()): Record<string, FocusSession> {
  const out: Record<string, FocusSession> = {};
  const specs: {
    dayOffset: number;
    hour: number;
    min: number;
    minutes: number;
    track: TrackId;
    task: string;
    note: string;
    type?: 'work' | 'rest';
  }[] = [
    {
      dayOffset: 0,
      hour: 16,
      min: 0,
      minutes: 50,
      track: 'res',
      task: 'res-p1-gap',
      note: 'Keshav Pass 1 on Murthi 1997, Portela 2004, Lim 2014 + Gap Matrix',
    },
    {
      dayOffset: 0,
      hour: 16,
      min: 50,
      minutes: 10,
      track: 'relax',
      task: '',
      note: 'Walk and stretch after 50m Research Pomodoro',
      type: 'rest',
    },
    {
      dayOffset: -1,
      hour: 17,
      min: 15,
      minutes: 50,
      track: 'quant',
      task: 'fr-ch6-a',
      note: 'Freund 8e Ch. 6 Gamma/Exponential/Chi-Square cross-check',
    },
    {
      dayOffset: -1,
      hour: 19,
      min: 30,
      minutes: 50,
      track: 'uni',
      task: 'uni-cf',
      note: 'Corporate Finance 20/20: NPV & WACC worked problems',
    },
    {
      dayOffset: -2,
      hour: 16,
      min: 30,
      minutes: 50,
      track: 'ai',
      task: 'ielts-d1',
      note: 'IELTS Phase I1 GRA diagnostic rewrite (EFSR tracking)',
    },
    {
      dayOffset: -3,
      hour: 18,
      min: 0,
      minutes: 45,
      track: 'scf',
      task: 'planc-draft',
      note: 'Outlined 12-question deal-scoping memo for Arash',
    },
  ];

  specs.forEach((sp) => {
    const day = addDays(refDay, sp.dayOffset);
    const d = new Date(
      Number(day.slice(0, 4)),
      Number(day.slice(5, 7)) - 1,
      Number(day.slice(8)),
      sp.hour,
      sp.min,
      0,
    );
    const sess = createSessionFromInput({
      startMs: d.getTime(),
      minutes: sp.minutes,
      track: sp.track,
      task: sp.task,
      note: sp.note,
      src: 'seed',
      type: sp.type,
    });
    let key = sess.key;
    while (out[key]) key += 'x';
    out[key] = { ...sess, key };
  });

  return out;
}

/** Validates manual hours + minutes inputs into total minutes (1..600). */
export function parseManualDurationMinutes(
  hoursRaw: string,
  minutesRaw: string,
): { totalMinutes: number; error: string | null } {
  const hTrim = String(hoursRaw || '').trim();
  const mTrim = String(minutesRaw || '').trim();
  if (!hTrim && !mTrim) {
    return { totalMinutes: 0, error: 'Enter hours or minutes to log.' };
  }
  const hVal = hTrim ? Number(hTrim) : 0;
  const mVal = mTrim ? Number(mTrim) : 0;
  if (!Number.isFinite(hVal) || !Number.isFinite(mVal) || hVal < 0 || mVal < 0) {
    return { totalMinutes: 0, error: 'Hours and minutes must be zero or positive numbers.' };
  }
  const total = Math.round(hVal * 60 + mVal);
  if (total < 1 || total > 600) {
    return { totalMinutes: 0, error: 'Total duration must be between 1 minute and 10 hours (600m).' };
  }
  return { totalMinutes: total, error: null };
}

/** Computes a local epoch timestamp for a manual session on a given YYYY-MM-DD day. */
export function computeManualStartMs(params: {
  day: string;
  startTimeHHMM?: string;
  totalMinutes: number;
  refToday: string;
  nowMs?: number;
}): number {
  const { day, startTimeHHMM, totalMinutes, refToday, nowMs = Date.now() } = params;
  const y = Number(day.slice(0, 4));
  const mo = Number(day.slice(5, 7)) - 1;
  const d = Number(day.slice(8, 10));

  const timeStr = String(startTimeHHMM || '').trim();
  if (/^\d{2}:\d{2}$/.test(timeStr)) {
    const [hh, mm] = timeStr.split(':').map(Number);
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      return new Date(y, mo, d, hh, mm, 0).getTime();
    }
  }

  if (day === refToday) {
    return nowMs - totalMinutes * 60000;
  }
  return new Date(y, mo, d, 12, 0, 0).getTime();
}

