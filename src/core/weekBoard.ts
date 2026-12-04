import type {
  ClassItem,
  GamificationSummary,
  IndexedLedger,
  LedgerSettings,
  PlanTrackId,
  ScheduleResult,
  TaskDef,
  TaskSlicesMap,
  WeekBudgetOverride,
  WeekDayAssignments,
  WeekDayPlansMap,
} from './types';
import { MILES, PLAN_TRACKS, TR } from './programData';
import {
  addDays,
  curWeek,
  DOW,
  dowOf,
  fh,
  fmtDay,
  fmtJ,
  hrs,
  isValidDayString,
  sumObj,
  today,
  weekNo,
  weekStart,
  weekStartOf,
} from './dates';
import {
  budgetOf,
  classHoursOn,
  classesOn,
  dayTargetOf,
  milestoneStatus,
  queryRange,
  relaxSecInRange,
  resolveTask,
  uniPlanOf,
} from './scheduler';

export interface WeekBoardTaskItem {
  id: string;
  title: string;
  track: PlanTrackId;
  hours: number;
  loggedThisWeek: number;
  done: boolean;
  sliced: boolean;
  moved: boolean;
}

export interface WeekDayColumn {
  day: string;
  dow: string;
  dateLabel: string;
  jalaliLabel: string;
  isToday: boolean;
  isPast: boolean;
  classes: ClassItem[];
  classHours: number;
  plannedTaskHours: number;
  loggedHours: number;
  tasks: WeekBoardTaskItem[];
}

export function moveTaskToDay(
  current: WeekDayAssignments | undefined,
  taskId: string,
  targetDay: string,
  validDays: string[],
): WeekDayAssignments {
  const next: WeekDayAssignments = { ...(current || {}) };
  if (!taskId || !validDays.includes(targetDay)) return next;
  next[taskId] = targetDay;
  return next;
}

/** Finds any explicitly pinned YYYY-MM-DD day for a task across all weeks. */
export function findPinnedDayForTask(
  weekPlans: WeekDayPlansMap | undefined,
  taskId: string,
): string | null {
  if (!weekPlans || !taskId) return null;
  for (const assignments of Object.values(weekPlans)) {
    const pinned = assignments?.[taskId];
    if (pinned && isValidDayString(pinned)) return pinned;
  }
  return null;
}

export interface CrossWeekMovePlan {
  changed: boolean;
  sourceDay: string;
  targetDay: string;
  sourceWs: string;
  targetWs: string;
  sourceWeek: number;
  targetWeek: number;
  isCrossWeek: boolean;
  updatedWeekPlans: Record<string, WeekDayAssignments>;
  updatedTaskSlices?: Record<number, number>;
}

/**
 * Pure planner for moving any task from its current day (or unpinned state) to ANY valid calendar day,
 * whether inside the same week or across any other week in the schedule.
 */
export function planCrossWeekTaskMove(params: {
  taskId: string;
  sourceDay?: string;
  targetDay: string;
  taskHours: number;
  taskTrack: PlanTrackId;
  weekPlans: WeekDayPlansMap;
  taskSlices: TaskSlicesMap;
}): CrossWeekMovePlan {
  const { taskId, targetDay, taskHours, taskTrack, weekPlans, taskSlices } = params;
  const fallbackSourceDay = params.sourceDay || findPinnedDayForTask(weekPlans, taskId) || '';

  if (!taskId || !isValidDayString(targetDay) || fallbackSourceDay === targetDay) {
    const ws = isValidDayString(targetDay) ? weekStartOf(targetDay) : '';
    const w = isValidDayString(targetDay) ? weekNo(targetDay) : 0;
    return {
      changed: false,
      sourceDay: fallbackSourceDay,
      targetDay,
      sourceWs: fallbackSourceDay && isValidDayString(fallbackSourceDay) ? weekStartOf(fallbackSourceDay) : ws,
      targetWs: ws,
      sourceWeek: fallbackSourceDay && isValidDayString(fallbackSourceDay) ? weekNo(fallbackSourceDay) : w,
      targetWeek: w,
      isCrossWeek: false,
      updatedWeekPlans: {},
    };
  }

  const targetWs = weekStartOf(targetDay);
  const targetWeek = weekNo(targetDay);
  const hasValidSource = isValidDayString(fallbackSourceDay);
  const sourceWs = hasValidSource ? weekStartOf(fallbackSourceDay) : targetWs;
  const sourceWeek = hasValidSource ? weekNo(fallbackSourceDay) : targetWeek;
  const isCrossWeek = hasValidSource ? sourceWs !== targetWs : false;

  const updatedWeekPlans: Record<string, WeekDayAssignments> = {};

  // Remove any stale pin of this task from other weeks so it never ghosts in two weeks at once
  for (const [wsKey, assignments] of Object.entries(weekPlans || {})) {
    if (wsKey !== targetWs && assignments && taskId in assignments) {
      const cleaned = { ...assignments };
      delete cleaned[taskId];
      updatedWeekPlans[wsKey] = cleaned;
    }
  }

  // Ensure the source week is also cleaned if it had an override
  if (isCrossWeek && weekPlans[sourceWs] && taskId in weekPlans[sourceWs]) {
    const cleaned = { ...(updatedWeekPlans[sourceWs] || weekPlans[sourceWs]) };
    delete cleaned[taskId];
    updatedWeekPlans[sourceWs] = cleaned;
  }

  // Pin task onto the exact target day in the target week
  updatedWeekPlans[targetWs] = {
    ...(weekPlans[targetWs] || {}),
    [taskId]: targetDay,
  };

  // For queue-track tasks moving across weeks (or being pinned to a specific week),
  // align taskSlices so the scheduler & week budget follow the move cleanly.
  let updatedTaskSlices: Record<number, number> | undefined;
  const existingSlices = taskSlices[taskId] ? { ...taskSlices[taskId] } : {};
  const existingSliceWeeks = Object.keys(existingSlices).map(Number);

  if (taskTrack !== 'uni') {
    const cleanHours = Math.max(0.25, Math.round((taskHours || 1) * 4) / 4);
    if (isCrossWeek) {
      const movedHours = existingSlices[sourceWeek] ?? cleanHours;
      delete existingSlices[sourceWeek];
      if (targetWeek >= 1 && targetWeek <= 160) {
        existingSlices[targetWeek] =
          Math.round(((existingSlices[targetWeek] || 0) + movedHours) * 4) / 4;
      }
      updatedTaskSlices = existingSlices;
    } else if (!hasValidSource && targetWeek >= 1 && targetWeek <= 160) {
      // Moving from the Tasks list (no specific source day): if task had a single-week slice elsewhere, shift it
      if (existingSliceWeeks.length === 1 && existingSliceWeeks[0] !== targetWeek) {
        const oldW = existingSliceWeeks[0];
        const movedHours = existingSlices[oldW] ?? cleanHours;
        delete existingSlices[oldW];
        existingSlices[targetWeek] = movedHours;
        updatedTaskSlices = existingSlices;
      } else if (existingSliceWeeks.length === 0) {
        existingSlices[targetWeek] = cleanHours;
        updatedTaskSlices = existingSlices;
      }
    }
  }

  return {
    changed: true,
    sourceDay: fallbackSourceDay,
    targetDay,
    sourceWs,
    targetWs,
    sourceWeek,
    targetWeek,
    isCrossWeek,
    updatedWeekPlans,
    updatedTaskSlices,
  };
}

export function buildWeekDayBoard(params: {
  week: number;
  schedule: ScheduleResult;
  settings: LedgerSettings;
  budgets: Record<string, WeekBudgetOverride>;
  custom: TaskDef[];
  doneMap: Record<string, number>;
  idx: IndexedLedger;
  overrides?: WeekDayAssignments;
  allWeekPlans?: WeekDayPlansMap;
  refToday?: string;
}): WeekDayColumn[] {
  const { week, schedule, settings, budgets, custom, doneMap, idx, allWeekPlans } = params;
  const ws = weekStart(week);
  const overrides = params.overrides ?? allWeekPlans?.[ws];
  const td = params.refToday || today();
  const cw = curWeek(td);
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const validDaySet = new Set(days);

  // Build set of task IDs explicitly pinned into OTHER weeks so we never duplicate an auto-placed task
  const pinnedInOtherWeek = new Set<string>();
  if (allWeekPlans) {
    for (const [otherWs, assignments] of Object.entries(allWeekPlans)) {
      if (otherWs === ws || !assignments) continue;
      for (const [tid, pinnedDay] of Object.entries(assignments)) {
        if (pinnedDay && isValidDayString(pinnedDay) && !validDaySet.has(pinnedDay)) {
          pinnedInOtherWeek.add(tid);
        }
      }
    }
  }

  const columns: WeekDayColumn[] = days.map((d) => {
    const cls = classesOn(d);
    return {
      day: d,
      dow: DOW[dowOf(d)],
      dateLabel: fmtDay(d),
      jalaliLabel: fmtJ(d),
      isToday: d === td,
      isPast: d < td,
      classes: cls,
      classHours: classHoursOn(d),
      plannedTaskHours: 0,
      loggedHours: hrs(sumObj(idx.byDay[d])),
      tasks: [],
    };
  });

  const colByDay: Record<string, WeekDayColumn> = {};
  columns.forEach((col) => {
    colByDay[col.day] = col;
  });

  // If this week already has explicit University deliverables pinned in overrides (e.g. Week 1–2 crunch),
  // skip dumping generic course placeholder buckets so tasks never double-count or spill onto past days.
  const hasPinnedUniDeliverables = Boolean(
    overrides &&
      Object.entries(overrides).some(([taskId, forcedDay]) => {
        if (!validDaySet.has(forcedDay)) return false;
        const def = resolveTask(taskId, custom);
        return Boolean(def && def.track === 'uni');
      }),
  );

  // Collect all tasks active in this week across all planned tracks
  const worked = idx.byTaskWeek[week] || {};
  const taskMap = new Map<string, WeekBoardTaskItem>();

  PLAN_TRACKS.forEach((tr) => {
    const plannedList =
      tr === 'uni'
        ? hasPinnedUniDeliverables
          ? []
          : uniPlanOf(week, settings, budgets).map((x) => ({ ...x, sliced: false }))
        : week >= cw
          ? schedule.plan[week]?.[tr] || []
          : [];

    plannedList.forEach((sl) => {
      // If the user explicitly pinned this task to a day in another week and it isn't explicitly sliced here, skip auto-placement
      if (
        pinnedInOtherWeek.has(sl.id) &&
        !overrides?.[sl.id] &&
        !sl.sliced &&
        !worked[sl.id]
      ) {
        return;
      }
      const def = resolveTask(sl.id, custom);
      if (!def) return;
      taskMap.set(sl.id, {
        id: sl.id,
        title: def.t,
        track: tr,
        hours: Number(sl.h.toFixed(2)),
        loggedThisWeek: hrs(worked[sl.id] || 0),
        done: Boolean(doneMap[sl.id]),
        sliced: Boolean(sl.sliced),
        moved: false,
      });
    });

    for (const id of Object.keys(worked)) {
      if (taskMap.has(id)) continue;
      const def = resolveTask(id, custom);
      if (!def || def.track !== tr) continue;
      taskMap.set(id, {
        id,
        title: def.t,
        track: tr,
        hours: Math.max(0.5, Number(hrs(worked[id]).toFixed(2))),
        loggedThisWeek: hrs(worked[id] || 0),
        done: Boolean(doneMap[id]),
        sliced: false,
        moved: false,
      });
    }
  });

  // Also include any valid task explicitly pinned into this week's day-plan overrides
  // (e.g. Master Plan University crunch deliverables or tasks moved from another week)
  if (overrides) {
    for (const [taskId, forcedDay] of Object.entries(overrides)) {
      if (!validDaySet.has(forcedDay) || taskMap.has(taskId)) continue;
      const def = resolveTask(taskId, custom);
      if (!def || !PLAN_TRACKS.includes(def.track as PlanTrackId)) continue;
      taskMap.set(taskId, {
        id: taskId,
        title: def.t,
        track: def.track as PlanTrackId,
        hours: Number((def.h || 0.5).toFixed(2)),
        loggedThisWeek: hrs(worked[taskId] || 0),
        done: Boolean(doneMap[taskId]),
        sliced: false,
        moved: true,
      });
    }
  }

  // Track daily capacity and assigned hours per track for deterministic auto-placement
  const trackCapacityByDay: Record<string, Partial<Record<PlanTrackId, number>>> = {};
  const assignedTrackByDay: Record<string, Partial<Record<PlanTrackId, number>>> = {};
  const assignedTotalByDay: Record<string, number> = {};

  days.forEach((d) => {
    trackCapacityByDay[d] = dayTargetOf(d, settings, budgets);
    assignedTrackByDay[d] = {};
    assignedTotalByDay[d] = 0;
  });

  const allItems = Array.from(taskMap.values());
  const autoItems: WeekBoardTaskItem[] = [];

  // Pass 1: Place explicitly moved tasks first so auto-placement balances around them.
  // In the current week, automatically roll any incomplete pinned task from a past day (d < td)
  // forward onto today (td) so unfinished work is never stranded in the past.
  for (const item of allItems) {
    const rawForcedDay = overrides?.[item.id];
    const forcedDay =
      rawForcedDay && validDaySet.has(rawForcedDay)
        ? week === cw && rawForcedDay < td && !item.done && validDaySet.has(td)
          ? td
          : rawForcedDay
        : undefined;

    if (forcedDay) {
      const placed: WeekBoardTaskItem = { ...item, moved: true };
      colByDay[forcedDay].tasks.push(placed);
      colByDay[forcedDay].plannedTaskHours = Number(
        (colByDay[forcedDay].plannedTaskHours + placed.hours).toFixed(2),
      );
      assignedTrackByDay[forcedDay][placed.track] =
        (assignedTrackByDay[forcedDay][placed.track] || 0) + placed.hours;
      assignedTotalByDay[forcedDay] += placed.hours;
    } else {
      autoItems.push(item);
    }
  }

  // Pass 2: Place remaining tasks onto the best-fitting day for their track & load.
  // In the current week, never auto-assign unpinned tasks onto past days (d < td).
  const eligibleDays = week === cw ? days.filter((d) => d >= td) : days;
  const candidateDays = eligibleDays.length > 0 ? eligibleDays : days;

  for (const item of autoItems) {
    let bestDay = candidateDays[0];
    let bestScore = -Infinity;

    for (const d of candidateDays) {
      const targetForTrack = trackCapacityByDay[d][item.track] || 0;
      const usedForTrack = assignedTrackByDay[d][item.track] || 0;
      const remainingTrackCap = targetForTrack - usedForTrack;
      const totalLoad = colByDay[d].classHours + assignedTotalByDay[d];

      // Favor days that explicitly allocate capacity for this track, then balance total load
      const score =
        (targetForTrack > 0.05 ? 20 : 0) + remainingTrackCap * 6 - totalLoad * 1.4;

      if (score > bestScore) {
        bestScore = score;
        bestDay = d;
      }
    }

    colByDay[bestDay].tasks.push(item);
    colByDay[bestDay].plannedTaskHours = Number(
      (colByDay[bestDay].plannedTaskHours + item.hours).toFixed(2),
    );
    assignedTrackByDay[bestDay][item.track] =
      (assignedTrackByDay[bestDay][item.track] || 0) + item.hours;
    assignedTotalByDay[bestDay] += item.hours;
  }

  return columns;
}

/** Formats a clean Markdown briefing for pasting into external Gemini chats or custom Gems. */
export function buildGeminiContextSnapshot(params: {
  week: number;
  schedule: ScheduleResult;
  settings: LedgerSettings;
  budgets: Record<string, WeekBudgetOverride>;
  custom: TaskDef[];
  doneMap: Record<string, number>;
  idx: IndexedLedger;
  gamification: GamificationSummary;
  overrides?: WeekDayAssignments;
}): string {
  const { week, schedule, settings, budgets, custom, doneMap, idx, gamification, overrides } = params;
  const ws = weekStart(week);
  const we = addDays(ws, 7);
  const r = queryRange(idx, ws, we);
  const b = budgetOf(week, settings, budgets);
  const bt = sumObj(b);
  const relaxMin = Math.round(relaxSecInRange(idx, ws, we) / 60);
  const board = buildWeekDayBoard({
    week,
    schedule,
    settings,
    budgets,
    custom,
    doneMap,
    idx,
    overrides,
  });

  const lines: string[] = [
    `# Program Ledger — Week ${week} Briefing (${ws} to ${addDays(ws, 6)})`,
    '',
    `- **Focus logged:** ${fh(hrs(r.tot))} / ${fh(bt)} target (${r.active}/7 active days)`,
    `- **50/10 Relax breaks:** ${relaxMin}m logged`,
    `- **Level & Streak:** Level ${gamification.level} (${gamification.rank}) · ${gamification.streakDays}-day streak`,
    '',
    '## Track Pace',
    ...PLAN_TRACKS.map(
      (tr) => `- ${TR[tr].name}: ${fh(hrs(r.byTrack[tr] || 0))} / ${fh(b[tr] || 0)}`,
    ),
    '',
    '## Week Controller (Day-by-Day Plan)',
  ];

  board.forEach((col) => {
    const classStr = col.classHours > 0 ? ` · ${fh(col.classHours)} classes` : '';
    lines.push(`### ${col.dow} ${col.dateLabel} (${fh(col.plannedTaskHours)} planned${classStr})`);
    if (col.tasks.length === 0) {
      lines.push('- *(No tasks assigned — open / rest day)*');
    } else {
      col.tasks.forEach((t) => {
        const flags = [
          t.done ? 'DONE' : null,
          t.moved ? 'moved' : null,
          t.sliced ? 'sliced' : null,
        ].filter(Boolean);
        lines.push(
          `- [${t.done ? 'x' : ' '}] **${TR[t.track].name}**: ${t.title} (${fh(t.hours)})${flags.length ? ` [${flags.join(', ')}]` : ''}`,
        );
      });
    }
  });

  const upcoming = MILES.slice(0, 5).map((m) => {
    const st = milestoneStatus(m, schedule, doneMap);
    return `- ${m.t}: ${st.done ? 'Done' : st.w ? `Projected Week ${st.w}` : 'Beyond 52-week horizon'}`;
  });
  lines.push('', '## Upcoming Milestones', ...upcoming);

  return lines.join('\n');
}
