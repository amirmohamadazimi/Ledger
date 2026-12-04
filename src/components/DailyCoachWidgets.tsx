import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, Flame, Languages, Play, Plus, TrendingUp } from 'lucide-react';
import type {
  ActiveTimer,
  ClassItem,
  PlanTrackId,
  TimerMode,
  TrackId,
} from '../core/types';
import { TR, trackColor } from '../core/programData';
import { today } from '../core/dates';
import { createSessionFromInput } from '../core/scheduler';
import {
  buildDailyDeepWorkPlan,
  computeLanguageRoutineStreak,
  computeOnePercentTarget,
  DAILY_LANGUAGE_HABITS,
  formatHoursMinutes,
  languageRoutineCompletion,
  ONE_PERCENT_BASE_OPTIONS,
  type DeepWorkCandidateTask,
  type DeepWorkSessionSlot,
  type LanguageHabitDef,
} from '../core/dailyRoutine';

const ONE_PCT_BASE_KEY = 'pl-one-pct-base-hours';
const LANG_ROUTINE_KEY = 'pl-lang-routine-v1';

type LanguageRoutineHistory = Record<string, string[]>;

function loadOnePercentBase(): number {
  try {
    const raw = Number(localStorage.getItem(ONE_PCT_BASE_KEY));
    if (ONE_PERCENT_BASE_OPTIONS.includes(raw as (typeof ONE_PERCENT_BASE_OPTIONS)[number])) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 4;
}

function loadLanguageHistory(): LanguageRoutineHistory {
  try {
    const raw = localStorage.getItem(LANG_ROUTINE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object') {
      return parsed as LanguageRoutineHistory;
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

interface DailyCoachWidgetsProps {
  day: string;
  classes: ClassItem[];
  tasksForDay: DeepWorkCandidateTask[];
  studyHoursToday: number;
  timer: ActiveTimer | null;
  onStartFocus: (override: { mode?: TimerMode; track?: TrackId; task?: string }) => Promise<void>;
  onAddSession: (sess: ReturnType<typeof createSessionFromInput>) => Promise<void>;
  notify: (msg: string) => void;
}

export const DailyCoachWidgets: React.FC<DailyCoachWidgetsProps> = ({
  day,
  classes,
  tasksForDay,
  studyHoursToday,
  timer,
  onStartFocus,
  onAddSession,
  notify,
}) => {
  const [baseHours, setBaseHours] = useState<number>(() => loadOnePercentBase());
  const [langHistory, setLangHistory] = useState<LanguageRoutineHistory>(() =>
    loadLanguageHistory(),
  );

  useEffect(() => {
    try {
      localStorage.setItem(ONE_PCT_BASE_KEY, String(baseHours));
    } catch {
      // ignore
    }
  }, [baseHours]);

  useEffect(() => {
    try {
      localStorage.setItem(LANG_ROUTINE_KEY, JSON.stringify(langHistory));
    } catch {
      // ignore
    }
  }, [langHistory]);

  const isToday = day === today();
  const currentHour = new Date().getHours() + new Date().getMinutes() / 60;

  const onePct = useMemo(
    () => computeOnePercentTarget({ day, baseHours }),
    [day, baseHours],
  );

  const studyMinToday = Math.round(studyHoursToday * 60);
  const onePctProgress = Math.min(
    100,
    onePct.todayTargetMinutes > 0
      ? Math.round((studyMinToday / onePct.todayTargetMinutes) * 100)
      : 0,
  );
  const remainingMinToday = Math.max(0, onePct.todayTargetMinutes - studyMinToday);

  const deepWorkPlan = useMemo(
    () =>
      buildDailyDeepWorkPlan({
        day,
        classes,
        tasksForDay,
        targetHours: onePct.todayTargetHours,
        hourNow: currentHour,
        isToday,
      }),
    [day, classes, tasksForDay, onePct.todayTargetHours, currentHour, isToday],
  );

  const doneLangIds = langHistory[day] || [];
  const langStats = useMemo(() => languageRoutineCompletion(doneLangIds), [doneLangIds]);
  const langStreak = useMemo(
    () => computeLanguageRoutineStreak(langHistory, day),
    [langHistory, day],
  );

  const toggleLanguageHabit = (habitId: string) => {
    setLangHistory((prev) => {
      const cur = new Set(prev[day] || []);
      if (cur.has(habitId)) cur.delete(habitId);
      else cur.add(habitId);
      return { ...prev, [day]: Array.from(cur) };
    });
  };

  const handleLogLanguageHabit = async (habit: LanguageHabitDef) => {
    const startMs = Date.now() - habit.minutes * 60000;
    const sess = createSessionFromInput({
      startMs,
      minutes: habit.minutes,
      track: 'ai',
      task: '',
      note: `${habit.title} (${habit.language} daily routine)`,
      src: 'typed',
      type: 'work',
    });
    await onAddSession(sess);
    setLangHistory((prev) => {
      const cur = new Set(prev[day] || []);
      cur.add(habit.id);
      return { ...prev, [day]: Array.from(cur) };
    });
    notify(`Logged ${habit.minutes}m ${habit.title} into Languages.`);
  };

  const handleStartDeepWorkBlock = async (block: DeepWorkSessionSlot) => {
    if (timer) {
      notify('Finish or discard your active timer first to launch this Deep Work block.');
      return;
    }
    await onStartFocus({
      mode: 'focus50',
      track: block.track as PlanTrackId,
      task: block.taskId,
    });
  };

  return (
    <div className="space-y-6">
      {/* 1. 1% BETTER EVERY DAY — COMPOUNDING STUDY HOURS TARGET */}
      <section
        aria-label="1 percent better every day study target"
        data-testid="one-percent-card"
        className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold m-0 text-[var(--ink)]">
                1% better every day
              </h2>
              <span className="text-[11px] font-mono-num text-[var(--muted)]">
                Day {onePct.dayNumber}
              </span>
            </div>
            <p className="text-xs text-[var(--muted)] mt-1 mb-0">
              {onePct.capped
                ? `Compounding ceiling reached (${formatHoursMinutes(onePct.maxHours)}/day max for sustainable recovery).`
                : onePct.dayNumber === 1
                  ? `Start at ${formatHoursMinutes(onePct.todayTargetHours)} today. Tomorrow steps up +${onePct.deltaToTomorrowMin}m (${formatHoursMinutes(onePct.nextDayTargetHours)}).`
                  : `+${onePct.deltaFromYesterdayMin}m vs yesterday (+${onePct.pctGainFromStart}% since Day 1). Tomorrow: ${formatHoursMinutes(onePct.nextDayTargetHours)}.`}
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Starting daily study baseline">
            <span className="text-[11px] text-[var(--muted)] mr-1">Base:</span>
            {ONE_PERCENT_BASE_OPTIONS.map((opt) => {
              const active = baseHours === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setBaseHours(opt)}
                  aria-pressed={active}
                  className={`min-h-[30px] px-2.5 rounded-md text-xs font-mono-num font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                      : 'border-[var(--line)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {opt}h
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4">
          <div className="flex items-baseline justify-between gap-2 text-xs mb-1.5">
            <span className="font-mono-num text-[var(--ink)] font-semibold">
              {formatHoursMinutes(studyHoursToday)}{' '}
              <span className="font-normal text-[var(--muted)]">
                / {formatHoursMinutes(onePct.todayTargetHours)} target
              </span>
            </span>
            <span className="font-mono-num text-[var(--muted)]">
              {remainingMinToday === 0
                ? '1% target met'
                : `${formatHoursMinutes(remainingMinToday / 60)} to go (${onePctProgress}%)`}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-[var(--soft)] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${onePctProgress}%`,
                backgroundColor: remainingMinToday === 0 ? 'var(--good)' : 'var(--accent)',
              }}
            />
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num text-[var(--muted)]">
            <span>In 7 days: {formatHoursMinutes(onePct.weekAheadHours)}/day</span>
            <span>In 30 days: {formatHoursMinutes(onePct.monthAheadHours)}/day</span>
            <span>Healthy cap: {formatHoursMinutes(onePct.maxHours)}/day</span>
          </div>
        </div>
      </section>

      {/* 2. SUGGESTED DEEP WORK SESSIONS BASED ON TODAY'S SCHEDULE */}
      <section
        aria-label="Suggested deep work sessions today"
        data-testid="deep-work-card"
        className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold m-0 text-[var(--ink)]">
                Deep work sessions for your day
              </h2>
            </div>
            <p className="text-xs text-[var(--muted)] mt-1 mb-0">{deepWorkPlan.summary}</p>
          </div>
          <span className="text-xs font-mono-num text-[var(--muted)] shrink-0">
            {formatHoursMinutes(deepWorkPlan.totalSuggestedHours)} planned
          </span>
        </div>

        {/* Fixed classes bar (if today has campus classes) */}
        {deepWorkPlan.classes.length > 0 && (
          <div className="mb-3 rounded-lg border border-[var(--line)] bg-[var(--soft)]/60 px-3 py-2 text-xs text-[var(--muted)]">
            <span className="font-semibold text-[var(--ink)] mr-2">Fixed classes:</span>
            {deepWorkPlan.classes.map((c, i) => (
              <span key={`${c.s}-${c.n}`} className="inline-block mr-3">
                <span className="font-mono-num text-[var(--ink)]">
                  {c.s}–{c.e}
                </span>{' '}
                {c.n}
                {i < deepWorkPlan.classes.length - 1 ? ' ·' : ''}
              </span>
            ))}
          </div>
        )}

        <ol className="list-none m-0 p-0 divide-y divide-[var(--line)]">
          {deepWorkPlan.blocks.map((block) => (
            <li
              key={block.id}
              data-testid={`deep-work-slot-${block.id}`}
              className="py-3 first:pt-1 last:pb-1 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono-num font-semibold text-[var(--ink)]">
                    {block.start}–{block.end}
                  </span>
                  <span className="text-[var(--muted)]">{block.label}</span>
                  {block.status === 'now' && (
                    <span className="text-[11px] font-semibold text-[var(--accent)]">
                      Now
                    </span>
                  )}
                </div>

                <div className="mt-1 flex items-center gap-2 text-sm font-medium text-[var(--ink)]">
                  <span
                    className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                    style={{ backgroundColor: trackColor(block.track) }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{block.taskTitle}</span>
                </div>

                <div className="text-xs text-[var(--muted)] mt-0.5">
                  {TR[block.track].name} · {block.reason}
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleStartDeepWorkBlock(block)}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-lg border border-[var(--line)] bg-[var(--panel)] text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-3 h-3" aria-hidden="true" />
                Start 50m
              </button>
            </li>
          ))}
        </ol>
      </section>

      {/* 3. DAILY LANGUAGE FLUENCY ROUTINE (IELTS + GERMAN ZERO-TO-B2) */}
      <section
        aria-label="Daily language fluency routine"
        data-testid="language-routine-card"
        className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Languages className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold m-0 text-[var(--ink)]">
                Daily language fluency routine
              </h2>
            </div>
            <p className="text-xs text-[var(--muted)] mt-1 mb-0">
              Fluency comes from daily reps, not weekend cramming. Complete 2+ micro-habits daily (30–70m) to push IELTS Writing/Speaking to 7.0+ and German 0→B2.
            </p>
          </div>

          <div className="flex items-center gap-3 text-xs font-mono-num shrink-0">
            <span className="inline-flex items-center gap-1 text-[var(--ink)] font-semibold">
              <Flame className="w-3.5 h-3.5 text-[var(--xp)]" aria-hidden="true" />
              {langStreak}d routine
            </span>
            <span className="text-[var(--muted)]">
              {langStats.doneMinutes}/{langStats.totalMinutes}m
            </span>
          </div>
        </div>

        <div className="w-full h-1.5 rounded-full bg-[var(--soft)] overflow-hidden mb-3">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${langStats.pct}%`,
              backgroundColor: langStats.fluencyFloorMet ? 'var(--good)' : 'var(--t-ai)',
            }}
          />
        </div>

        <ul className="list-none m-0 p-0 divide-y divide-[var(--line)]">
          {DAILY_LANGUAGE_HABITS.map((habit) => {
            const checked = doneLangIds.includes(habit.id);
            return (
              <li
                key={habit.id}
                data-testid={`lang-habit-${habit.id}`}
                className="py-2.5 first:pt-1 last:pb-1 flex flex-wrap sm:flex-nowrap items-start justify-between gap-3"
              >
                <label className="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleLanguageHabit(habit.id)}
                    aria-label={`Mark ${habit.title} done for today`}
                    className="mt-1 w-4 h-4 accent-[var(--accent)] shrink-0 cursor-pointer"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span
                        className={
                          checked
                            ? 'line-through text-[var(--muted)] font-medium'
                            : 'text-[var(--ink)] font-medium'
                        }
                      >
                        {habit.title}
                      </span>
                      <span className="text-[11px] font-mono-num text-[var(--muted)]">
                        {habit.minutes}m · {habit.language} · {habit.slotHint}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--muted)] mt-0.5 mb-0">{habit.detail}</p>
                  </div>
                </label>

                <div className="flex items-center gap-1.5 shrink-0 pl-6 sm:pl-0">
                  <button
                    type="button"
                    onClick={() => handleLogLanguageHabit(habit)}
                    className="inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded-md border border-[var(--line)] bg-[var(--soft)] text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] whitespace-nowrap cursor-pointer"
                    title={`Log ${habit.minutes}m directly to Languages track`}
                  >
                    {checked ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--good)]" aria-hidden="true" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    +{habit.minutes}m
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (timer) {
                        notify('Finish or discard your active timer first.');
                        return;
                      }
                      onStartFocus({ mode: 'focus50', track: 'ai', task: '' });
                    }}
                    className="inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded-md border border-[var(--line)] bg-[var(--panel)] text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)] hover:border-[var(--accent)] whitespace-nowrap cursor-pointer"
                  >
                    <Play className="w-3 h-3" aria-hidden="true" />
                    Focus
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
};
