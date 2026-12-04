import type { ClassItem, PlanTrackId } from './types';
import { MASTER_PLAN_START } from './programData';
import { addDays, diffDays, pad } from './dates';
import { classesOn } from './scheduler';

export interface OnePercentTarget {
  day: string;
  startDay: string;
  dayNumber: number;
  baseHours: number;
  maxHours: number;
  todayTargetHours: number;
  todayTargetMinutes: number;
  yesterdayTargetHours: number;
  nextDayTargetHours: number;
  deltaFromYesterdayMin: number;
  deltaToTomorrowMin: number;
  weekAheadHours: number;
  monthAheadHours: number;
  pctGainFromStart: number;
  capped: boolean;
}

export interface DeepWorkCandidateTask {
  id: string;
  title: string;
  track: PlanTrackId;
  hours: number;
  done: boolean;
}

export interface DeepWorkSessionSlot {
  id: string;
  start: string; // HH:MM
  end: string; // HH:MM
  startMin: number;
  endMin: number;
  durationMin: number;
  focusCycles: number; // 1 = 50m sprint, 2 = 2x50/10 deep block
  label: string;
  track: PlanTrackId;
  taskId: string;
  taskTitle: string;
  reason: string;
  status: 'past' | 'now' | 'upcoming';
}

export interface DailyDeepWorkPlan {
  day: string;
  dayType: 'class-free' | 'light-class' | 'heavy-class';
  classes: ClassItem[];
  blocks: DeepWorkSessionSlot[];
  totalSuggestedMinutes: number;
  totalSuggestedHours: number;
  summary: string;
}

export interface LanguageHabitDef {
  id: string;
  title: string;
  language: 'IELTS' | 'German' | 'Both';
  minutes: number;
  slotHint: string;
  detail: string;
}

export const ONE_PERCENT_BASE_OPTIONS = [3, 4, 5, 6] as const;

export const DAILY_LANGUAGE_HABITS: LanguageHabitDef[] = [
  {
    id: 'ielts-speaking',
    title: 'IELTS Speaking Drill',
    language: 'IELTS',
    minutes: 15,
    slotHint: 'Morning or midday',
    detail: 'Record 1 timed Part 2 cue card (2m) + 3 follow-ups; replay and log 2 fixes.',
  },
  {
    id: 'ielts-writing',
    title: 'IELTS Writing Error-Fix',
    language: 'IELTS',
    minutes: 15,
    slotHint: 'Desk block',
    detail: 'Write 1 timed Task 2 body paragraph or rewrite 5 recurring mistakes from your Word doc.',
  },
  {
    id: 'german-core',
    title: 'German Zero-to-B2 Core',
    language: 'German',
    minutes: 20,
    slotHint: 'Evening desk',
    detail: '1 Nicos Weg / grammar unit + 15 active der/die/das cards spoken aloud.',
  },
  {
    id: 'lang-immersion',
    title: 'Commute / Audio Shadowing',
    language: 'Both',
    minutes: 20,
    slotHint: 'Commute or walk',
    detail: '15m German audio shadowing + 5m IELTS collocations review (zero desk needed).',
  },
];

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function formatHoursMinutes(hours: number): string {
  const totalMin = Math.max(0, Math.round(hours * 60));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${pad(m)}m`;
}

/**
 * Computes the "1% Better Every Day" compounding daily study-hour target.
 * Formula: min(maxHours, baseHours * 1.01^(dayOffset))
 */
export function computeOnePercentTarget(params: {
  day: string;
  startDay?: string;
  baseHours?: number;
  maxHours?: number;
}): OnePercentTarget {
  const startDay = params.startDay || MASTER_PLAN_START;
  const baseHours = clamp(Number(params.baseHours) || 4, 1, 8);
  const maxHours = clamp(Number(params.maxHours) || 9.5, baseHours, 12);
  const rawDiff = diffDays(startDay, params.day);
  const dayOffset = Math.max(0, rawDiff);

  const rawToday = baseHours * Math.pow(1.01, dayOffset);
  const todayTargetHours = Math.min(maxHours, round2(rawToday));
  const todayTargetMinutes = Math.round(todayTargetHours * 60);

  const yesterdayTargetHours =
    dayOffset > 0
      ? Math.min(maxHours, round2(baseHours * Math.pow(1.01, dayOffset - 1)))
      : baseHours;
  const nextDayTargetHours = Math.min(maxHours, round2(baseHours * Math.pow(1.01, dayOffset + 1)));

  const deltaFromYesterdayMin = Math.max(
    0,
    Math.round((todayTargetHours - yesterdayTargetHours) * 60),
  );
  const deltaToTomorrowMin = Math.max(
    0,
    Math.round((nextDayTargetHours - todayTargetHours) * 60),
  );

  const weekAheadHours = Math.min(maxHours, round2(baseHours * Math.pow(1.01, dayOffset + 7)));
  const monthAheadHours = Math.min(maxHours, round2(baseHours * Math.pow(1.01, dayOffset + 30)));
  const pctGainFromStart = Math.round(((todayTargetHours / baseHours) - 1) * 100);

  return {
    day: params.day,
    startDay,
    dayNumber: dayOffset + 1,
    baseHours,
    maxHours,
    todayTargetHours,
    todayTargetMinutes,
    yesterdayTargetHours,
    nextDayTargetHours,
    deltaFromYesterdayMin,
    deltaToTomorrowMin,
    weekAheadHours,
    monthAheadHours,
    pctGainFromStart,
    capped: rawToday >= maxHours,
  };
}

function hhmmToMin(s: string): number {
  const [h, m] = s.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function minToHHMM(min: number): string {
  const clamped = clamp(Math.round(min), 0, 23 * 60 + 59);
  return `${pad(Math.floor(clamped / 60))}:${pad(clamped % 60)}`;
}

interface Interval {
  start: number;
  end: number;
}

function mergeIntervals(intervals: Interval[]): Interval[] {
  if (intervals.length === 0) return [];
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  const merged: Interval[] = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    const last = merged[merged.length - 1];
    if (cur.start <= last.end) {
      last.end = Math.max(last.end, cur.end);
    } else {
      merged.push({ ...cur });
    }
  }
  return merged;
}

function subtractIntervals(window: Interval, blocked: Interval[]): Interval[] {
  const merged = mergeIntervals(blocked);
  const free: Interval[] = [];
  let cursor = window.start;
  for (const b of merged) {
    if (b.end <= cursor) continue;
    if (b.start >= window.end) break;
    if (b.start > cursor) {
      free.push({ start: cursor, end: Math.min(b.start, window.end) });
    }
    cursor = Math.max(cursor, b.end);
  }
  if (cursor < window.end) {
    free.push({ start: cursor, end: window.end });
  }
  return free;
}

function slotLabelForStart(startMin: number, focusCycles: number): string {
  const prefix =
    startMin < 11 * 60
      ? 'Morning Deep Work'
      : startMin < 14 * 60
        ? 'Midday Focus Block'
        : startMin < 18 * 60
          ? 'Afternoon Deep Work'
          : 'Evening Fluency / Wrap';
  return focusCycles >= 2 ? `${prefix} (2 × 50/10)` : `${prefix} (50m)`;
}

function taskPriorityScore(task: DeepWorkCandidateTask, startMin: number): number {
  const isEvening = startMin >= 18 * 60;
  const isAfternoon = startMin >= 14 * 60 && startMin < 18 * 60;
  const isP0 = /\[P0\]|HARD CUTOFF|SUBMIT/i.test(task.title);
  const isRoutine = /\[Routine\]|IELTS|German/i.test(task.title);
  const isIndDesign = /Industrial Design/i.test(task.title);

  let score = 0;
  if (isP0) score += 30;
  if (task.track === 'res' || task.track === 'quant') {
    score += isEvening ? 5 : 22; // Heavy analytical work shines early/midday
  }
  if (task.track === 'uni') {
    score += isIndDesign ? (isAfternoon ? 28 : 10) : 20;
  }
  if (task.track === 'ai' || isRoutine) {
    score += isEvening ? 35 : 8; // Language fluency fits cleanly into evening/transition slots
  }
  if (task.track === 'scf') {
    score += isAfternoon || isEvening ? 16 : 6;
  }
  score += Math.min(8, task.hours * 2);
  return score;
}

/**
 * Generates concrete, non-overlapping Deep Work session blocks around Amir's actual
 * fixed university classes for the given day, matched to the day's scheduled tasks.
 */
export function buildDailyDeepWorkPlan(params: {
  day: string;
  classes?: ClassItem[];
  tasksForDay: DeepWorkCandidateTask[];
  targetHours: number;
  hourNow?: number;
  isToday?: boolean;
}): DailyDeepWorkPlan {
  const cls = (params.classes ?? classesOn(params.day))
    .slice()
    .sort((a, b) => hhmmToMin(a.s) - hhmmToMin(b.s));
  const classTotalMin = cls.reduce((sum, c) => sum + Math.max(0, hhmmToMin(c.e) - hhmmToMin(c.s)), 0);
  const dayType: DailyDeepWorkPlan['dayType'] =
    cls.length === 0 ? 'class-free' : classTotalMin >= 240 ? 'heavy-class' : 'light-class';

  // Productive day bounds: 08:30–22:00 on class-free days; 09:30–22:00 when an early 07:30 class runs
  const earliestClassMin = cls.length > 0 ? hhmmToMin(cls[0].s) : 9999;
  const dayWindow: Interval = {
    start: earliestClassMin <= 8 * 60 ? 7 * 60 + 30 : 8 * 60 + 30,
    end: 22 * 60,
  };

  // Block classes with realistic campus commute/transition buffers (15m before, 25m after)
  const blocked: Interval[] = cls.map((c) => ({
    start: Math.max(dayWindow.start, hhmmToMin(c.s) - 15),
    end: Math.min(dayWindow.end, hhmmToMin(c.e) + 25),
  }));

  // Add natural midday lunch/recovery (12:45–13:45) and dinner/decompress (18:30–19:30)
  // if not already covered by classes
  blocked.push({ start: 12 * 60 + 45, end: 13 * 60 + 45 });
  blocked.push({ start: 18 * 60 + 30, end: 19 * 60 + 30 });

  const openWindows = subtractIntervals(dayWindow, blocked).filter((w) => w.end - w.start >= 50);

  // Carve concrete 110m (2x50/10) or 50m Deep Work sessions out of open windows
  const rawSlots: { startMin: number; endMin: number; focusCycles: number; focusMin: number }[] = [];
  const desiredFocusMin = clamp(Math.round((params.targetHours || 4) * 60), 150, 480);
  let plannedFocusMin = 0;

  for (const w of openWindows) {
    let cursor = w.start;
    // Align cleanly to 5-minute boundaries
    const rem = cursor % 5;
    if (rem !== 0) cursor += 5 - rem;

    while (w.end - cursor >= 50 && rawSlots.length < 5) {
      const remainingNeed = desiredFocusMin - plannedFocusMin;
      if (rawSlots.length >= 3 && remainingNeed < 35) break;

      const avail = w.end - cursor;
      const isEvening = cursor >= 19 * 60;
      const useDouble = !isEvening && avail >= 110 && remainingNeed >= 80;
      const slotSpan = useDouble ? 110 : 50;
      const focusCycles = useDouble ? 2 : 1;
      const focusMin = useDouble ? 100 : 50;

      rawSlots.push({
        startMin: cursor,
        endMin: cursor + slotSpan,
        focusCycles,
        focusMin,
      });
      plannedFocusMin += focusMin;
      // 20-minute recovery gap between consecutive deep blocks
      cursor += slotSpan + 20;
    }
  }

  // Pair each deep-work slot with the best-fitting open task for today
  const openTasks = params.tasksForDay.filter((t) => !t.done);
  const usedTaskCounts: Record<string, number> = {};
  const nowMin =
    params.isToday && typeof params.hourNow === 'number' ? Math.round(params.hourNow * 60) : null;

  const blocks: DeepWorkSessionSlot[] = rawSlots.map((slot, index) => {
    let picked: DeepWorkCandidateTask | null = null;
    let bestScore = -Infinity;

    for (const t of openTasks) {
      const used = usedTaskCounts[t.id] || 0;
      // Avoid repeating a short task before other open tasks have a slot
      const repeatPenalty = used > 0 ? used * (t.hours <= 1.25 ? 60 : 24) : 0;
      const score = taskPriorityScore(t, slot.startMin) - repeatPenalty;
      if (score > bestScore) {
        bestScore = score;
        picked = t;
      }
    }

    if (picked) {
      usedTaskCounts[picked.id] = (usedTaskCounts[picked.id] || 0) + 1;
    }

    const fallbackTrack: PlanTrackId =
      slot.startMin >= 19 * 60 ? 'ai' : index === 0 ? 'quant' : 'res';
    const fallbackTitle =
      slot.startMin >= 19 * 60
        ? 'Daily Language Fluency Routine (IELTS + German)'
        : index === 0
          ? 'Freund Statistics / Quant Deep Study'
          : 'Research / University Core Deliverable';

    const status: DeepWorkSessionSlot['status'] =
      nowMin === null
        ? 'upcoming'
        : nowMin >= slot.endMin
          ? 'past'
          : nowMin >= slot.startMin
            ? 'now'
            : 'upcoming';

    const reason =
      slot.startMin < 11 * 60
        ? cls.length > 0
          ? 'Open window after early class — high cognitive focus'
          : 'Peak morning clarity before midday distractions'
        : slot.startMin < 14 * 60
          ? 'Clean pre-lunch / post-class focus gap'
          : slot.startMin < 18 * 60
            ? 'Dedicated afternoon execution block'
            : 'Low-friction evening fluency & daily routine wrap';

    return {
      id: `dw-${params.day}-${index + 1}`,
      start: minToHHMM(slot.startMin),
      end: minToHHMM(slot.endMin),
      startMin: slot.startMin,
      endMin: slot.endMin,
      durationMin: slot.focusMin,
      focusCycles: slot.focusCycles,
      label: slotLabelForStart(slot.startMin, slot.focusCycles),
      track: picked ? picked.track : fallbackTrack,
      taskId: picked ? picked.id : '',
      taskTitle: picked ? picked.title : fallbackTitle,
      reason,
      status,
    };
  });

  const totalSuggestedMinutes = blocks.reduce((s, b) => s + b.durationMin, 0);
  const totalSuggestedHours = round2(totalSuggestedMinutes / 60);

  const summary =
    dayType === 'class-free'
      ? `Class-free deep work day — ${blocks.length} structured blocks (${formatHoursMinutes(totalSuggestedHours)} net focus).`
      : dayType === 'light-class'
        ? `${cls.length} ${cls.length === 1 ? 'class' : 'classes'} today — ${blocks.length} deep work windows carved around campus hours (${formatHoursMinutes(totalSuggestedHours)} net focus).`
        : `Heavy campus day (${cls.length} classes) — ${blocks.length} protected focus blocks around classes (${formatHoursMinutes(totalSuggestedHours)} net focus).`;

  return {
    day: params.day,
    dayType,
    classes: cls,
    blocks,
    totalSuggestedMinutes,
    totalSuggestedHours,
    summary,
  };
}

export function languageRoutineCompletion(doneHabitIds: string[]): {
  doneCount: number;
  totalCount: number;
  doneMinutes: number;
  totalMinutes: number;
  pct: number;
  fluencyFloorMet: boolean;
} {
  const validSet = new Set(doneHabitIds);
  const totalCount = DAILY_LANGUAGE_HABITS.length;
  const totalMinutes = DAILY_LANGUAGE_HABITS.reduce((s, h) => s + h.minutes, 0);
  let doneCount = 0;
  let doneMinutes = 0;

  for (const h of DAILY_LANGUAGE_HABITS) {
    if (validSet.has(h.id)) {
      doneCount += 1;
      doneMinutes += h.minutes;
    }
  }

  return {
    doneCount,
    totalCount,
    doneMinutes,
    totalMinutes,
    pct: totalMinutes > 0 ? Math.round((doneMinutes / totalMinutes) * 100) : 0,
    fluencyFloorMet: doneCount >= 2 || doneMinutes >= 30,
  };
}

/**
 * Counts consecutive days with >= minHabitsPerDay language routine items completed,
 * ending on refDay (or yesterday if today is still in progress).
 */
export function computeLanguageRoutineStreak(
  history: Record<string, string[]>,
  refDay: string,
  minHabitsPerDay = 2,
): number {
  const qualifies = (d: string) =>
    languageRoutineCompletion(history[d] || []).doneCount >= minHabitsPerDay;

  let cursor = qualifies(refDay) ? refDay : addDays(refDay, -1);
  let streak = 0;
  while (streak < 365 && qualifies(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}
