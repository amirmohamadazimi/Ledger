import type {
  GamificationBadge,
  GamificationSummary,
  IndexedLedger,
  LedgerSettings,
  QueueTrackId,
  RecommendedTask,
  ScheduleResult,
  TaskDef,
  TaskSlicesMap,
  WeekBudgetOverride,
  WeekDayAssignments,
} from './types';
import { BASE_DONE, PLAN_TRACKS, TR } from './programData';
import { addDays, curWeek, fh, hm2h, hrs, sumObj, today, weekNo } from './dates';
import { classesOn, dayTargetOf, loggedHoursForTask, resolveTask } from './scheduler';

const RANKS = [
  'Cadet',
  'Apprentice',
  'Analyst',
  'Practitioner',
  'Strategist',
  'Quantitative Builder',
  'Research Fellow',
  'Principal',
  'Polymath',
  'Master',
];

export function xpRequiredForLevel(level: number): number {
  if (level <= 1) return 0;
  // Smooth progressive curve: L2=250, L3=600, L4=1050, L5=1600...
  let total = 0;
  for (let l = 1; l < level; l++) {
    total += 250 + (l - 1) * 100;
  }
  return total;
}

export function computeGamification(params: {
  idx: IndexedLedger;
  doneMap: Record<string, number>;
  taskSlices: TaskSlicesMap;
  refDay?: string;
}): GamificationSummary {
  const { idx, doneMap, taskSlices } = params;
  const ref = params.refDay || today();

  let totalFocusSec = 0;
  let maxWeekSec = 0;
  const weekTotals: Record<number, number> = {};
  const activeDaysSet = new Set<string>();

  for (const day of Object.keys(idx.byDay)) {
    const sec = sumObj(idx.byDay[day]);
    totalFocusSec += sec;
    if (sec >= 1500) {
      // 25+ minutes counts toward a real daily focus streak
      activeDaysSet.add(day);
    }
    const w = weekNo(day);
    weekTotals[w] = (weekTotals[w] || 0) + sec;
    if (weekTotals[w] > maxWeekSec) maxWeekSec = weekTotals[w];
  }

  // Current streak (allowing today or yesterday to keep streak alive)
  let streakDays = 0;
  let cursor = activeDaysSet.has(ref) ? ref : addDays(ref, -1);
  while (activeDaysSet.has(cursor)) {
    streakDays++;
    cursor = addDays(cursor, -1);
  }

  // Best streak across recorded history
  const sortedDays = Array.from(activeDaysSet).sort();
  let bestStreakDays = 0;
  let run = 0;
  let prevDay = '';
  for (const d of sortedDays) {
    if (prevDay && addDays(prevDay, 1) === d) {
      run++;
    } else {
      run = 1;
    }
    if (run > bestStreakDays) bestStreakDays = run;
    prevDay = d;
  }

  // Today's Pomodoro & Relax counts
  const todayList = idx.list[ref] || [];
  let pomodorosToday = 0;
  let relaxBreaksToday = 0;
  for (const entry of todayList) {
    if (entry.s.type === 'rest' || entry.tr === 'relax') {
      if ((entry.s.focus || 0) >= 300) relaxBreaksToday++;
    } else if ((entry.s.focus || 0) >= 2700) {
      // 45m+ counts as a completed 50m Pomodoro cycle
      pomodorosToday++;
    }
  }

  // Tasks completed beyond the initial baseline
  const baseDoneSet = new Set(BASE_DONE);
  const completedBeyondBase = Object.keys(doneMap).filter((id) => !baseDoneSet.has(id)).length;
  const tasksCompleted = Object.keys(doneMap).length;

  const focusMinutes = Math.floor(totalFocusSec / 60);
  const xp =
    focusMinutes * 2 +
    idx.pomodoroCount * 25 +
    idx.relaxCount * 15 +
    completedBeyondBase * 40 +
    Math.min(streakDays, 30) * 15;

  let level = 1;
  while (xp >= xpRequiredForLevel(level + 1) && level < 50) {
    level++;
  }
  const floorXp = xpRequiredForLevel(level);
  const ceilXp = xpRequiredForLevel(level + 1);
  const currentLevelXp = xp - floorXp;
  const nextLevelXp = Math.max(1, ceilXp - floorXp);
  const levelProgressPct = Math.min(100, Math.round((currentLevelXp / nextLevelXp) * 100));
  const rank = RANKS[Math.min(RANKS.length - 1, Math.floor((level - 1) / 2))];

  const hasSlice = Object.values(taskSlices).some((m) =>
    Object.values(m || {}).some((h) => Number(h) > 0),
  );

  const badges: GamificationBadge[] = [
    {
      id: 'first-pomo',
      title: 'Deep 50',
      desc: 'Finish a 50-minute focus block',
      unlocked: idx.pomodoroCount >= 1,
    },
    {
      id: 'balanced-mind',
      title: '50/10 Balance',
      desc: 'Log an intentional relaxing break',
      unlocked: idx.relaxCount >= 1,
    },
    {
      id: 'streak-3',
      title: '3-Day Cadence',
      desc: 'Focus 25m+ for 3 days straight',
      unlocked: bestStreakDays >= 3,
    },
    {
      id: 'week-10',
      title: '10-Hour Week',
      desc: 'Log at least 10 hours in one week',
      unlocked: hrs(maxWeekSec) >= 10,
    },
    {
      id: 'task-finisher',
      title: 'Shipper',
      desc: 'Complete 5+ roadmap or custom tasks',
      unlocked: completedBeyondBase >= 5 || tasksCompleted >= 7,
    },
    {
      id: 'cross-week',
      title: 'Week Slicer',
      desc: 'Slice a task across multiple weeks',
      unlocked: hasSlice,
    },
  ];

  return {
    xp,
    level,
    rank,
    currentLevelXp,
    nextLevelXp,
    levelProgressPct,
    streakDays,
    bestStreakDays,
    pomodorosToday,
    pomodorosTotal: idx.pomodoroCount,
    relaxBreaksToday,
    tasksCompleted,
    badges,
  };
}

/** Deterministic, instant time-of-day task ranker used immediately and as context for Gemini */
export function computeLocalRecommendations(params: {
  day: string;
  hourNow: number;
  idx: IndexedLedger;
  schedule: ScheduleResult;
  doneMap: Record<string, number>;
  priorMap: Record<string, number>;
  settings: LedgerSettings;
  budgets: Record<string, WeekBudgetOverride>;
  custom: TaskDef[];
  weekDayAssignments?: WeekDayAssignments;
}): {
  windowSummary: string;
  suggestRelax: boolean;
  recommendations: RecommendedTask[];
} {
  const {
    day,
    hourNow,
    idx,
    schedule,
    doneMap,
    priorMap,
    settings,
    budgets,
    custom,
    weekDayAssignments,
  } = params;
  const w = Math.max(1, curWeek(day));
  const cls = classesOn(day);
  const tgt = dayTargetOf(day, settings, budgets);
  const act = idx.byDay[day] || {};

  const inClassNow = cls.find((c) => hourNow >= hm2h(c.s) && hourNow < hm2h(c.e));
  const nextClass = cls.find((c) => hm2h(c.s) > hourNow);

  let windowSummary = '';
  if (inClassNow) {
    windowSummary = `${inClassNow.n} is scheduled until ${inClassNow.e}. Prep notes or queue your next 50m block for right after.`;
  } else if (nextClass && hm2h(nextClass.s) - hourNow <= 1.25) {
    windowSummary = `${nextClass.n} starts at ${nextClass.s}. Good slot for one focused 50m block or lighter prep.`;
  } else if (hourNow < 12) {
    windowSummary = 'Morning window — ideal for your highest-leverage Quant or analytical block.';
  } else if (hourNow < 17) {
    windowSummary = 'Afternoon focus window — match a 50/10 cycle to your remaining target tracks today.';
  } else if (hourNow < 21) {
    windowSummary = 'Evening window — wrap up today’s target tracks or make steady headway on SCF and Research.';
  } else if (hourNow >= 24) {
    windowSummary = 'Late night (study day runs until 03:00 AM) — wrap up focused tasks or log a 10m relax reset before sleep.';
  } else {
    windowSummary = 'Late evening — keep blocks concise, review notes, or take a 10m relax reset before wrapping up.';
  }

  const loggedTodayMin = Math.round(sumObj(act) / 60);
  const relaxTodayMin = Math.round((idx.relaxByDay[day] || 0) / 60);
  const suggestRelax = loggedTodayMin >= 50 && relaxTodayMin < Math.floor(loggedTodayMin / 50) * 10;

  // Score tracks by remaining target today, then current week plan
  const scored: { task: TaskDef; score: number; reason: string; pomos: number }[] = [];
  const seen = new Set<string>();

  const preferredOrder: QueueTrackId[] =
    hourNow < 13
      ? ['quant', 'res', 'ai', 'scf', 'career']
      : hourNow < 19
        ? ['quant', 'scf', 'res', 'ai', 'career']
        : ['scf', 'career', 'res', 'quant', 'ai'];

  const trackDeficits = PLAN_TRACKS.map((tr) => ({
    tr,
    deficit: Math.max(0, (tgt[tr] || 0) - hrs(act[tr] || 0)),
  })).sort((a, b) => b.deficit - a.deficit);

  // Pull scheduled tasks for this week (and next week if needed)
  for (const tr of preferredOrder) {
    const weekSlices = [
      ...(schedule.plan[w]?.[tr] || []),
      ...(schedule.plan[w + 1]?.[tr] || []),
    ];
    for (const sl of weekSlices) {
      if (seen.has(sl.id) || doneMap[sl.id]) continue;
      const t = resolveTask(sl.id, custom);
      if (!t || t.opt) continue;
      seen.add(sl.id);
      const rem = Math.max(0.5, (t.h || 1) - loggedHoursForTask(t.id, priorMap, idx.byTask));
      const td = trackDeficits.find((x) => x.tr === tr)?.deficit || 0;
      const orderBoost = (5 - preferredOrder.indexOf(tr)) * 1.5;
      const sliceBoost = sl.sliced ? 4 : 0;
      const customBoost = t.custom ? 2 : 0;
      const pinnedToday = weekDayAssignments?.[sl.id] === day;
      const pinnedOtherDay =
        Boolean(weekDayAssignments?.[sl.id]) && weekDayAssignments?.[sl.id] !== day;
      const dayPlanBoost = pinnedToday ? 12 : pinnedOtherDay ? -4 : 0;
      const score = td * 3 + orderBoost + sliceBoost + customBoost + dayPlanBoost;
      const reason = pinnedToday
        ? `Planned for today in Week Controller · ${TR[tr].name}`
        : sl.sliced
          ? `Sliced ${fh(sl.h)} for week ${w} · ${TR[tr].name}`
          : td > 0.25
            ? `${fh(td)} remaining on today's ${TR[tr].name} target`
            : `Next in your week ${w} ${TR[tr].name} queue (${fh(rem)} left)`;
      scored.push({
        task: t,
        score,
        reason,
        pomos: Math.max(1, Math.min(3, Math.ceil(Math.min(sl.h, rem) / (50 / 60)))),
      });
      if (scored.filter((x) => x.task.track === tr).length >= 2) break;
    }
  }

  // Also include any task explicitly pinned to today in the Week Controller (including University courses)
  if (weekDayAssignments) {
    for (const [taskId, assignedDay] of Object.entries(weekDayAssignments)) {
      if (assignedDay !== day || seen.has(taskId) || doneMap[taskId]) continue;
      const t = resolveTask(taskId, custom);
      if (!t) continue;
      seen.add(taskId);
      const td = trackDeficits.find((x) => x.tr === t.track)?.deficit || 0;
      const rem = Math.max(0.5, (t.h || 1) - loggedHoursForTask(t.id, priorMap, idx.byTask));
      scored.push({
        task: t,
        score: td * 3 + 18,
        reason: `Planned for today in Week Controller · ${TR[t.track].name}`,
        pomos: Math.max(1, Math.min(3, Math.ceil(Math.min(t.h || 1, rem) / (50 / 60)))),
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  const recommendations: RecommendedTask[] = scored.slice(0, 3).map((item) => ({
    taskId: item.task.id,
    title: item.task.t,
    track: item.task.track,
    reason: item.reason,
    suggestedPomodoros: item.pomos,
    source: 'schedule',
  }));

  return { windowSummary, suggestRelax, recommendations };
}
