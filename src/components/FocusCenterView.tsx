import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Coffee,
  Flame,
  Pause,
  PictureInPicture2,
  Play,
  RefreshCw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ActiveTimer,
  GamificationSummary,
  GeminiRecommendationResponse,
  IndexedLedger,
  LedgerSettings,
  RecommendedTask,
  ScheduleResult,
  TaskDef,
  TimerMode,
  TrackId,
  WeekBudgetOverride,
  WeekDayPlansMap,
} from '../core/types';
import { PLAN_TRACKS, TASKS, TR, TRACKS, trackColor } from '../core/programData';
import {
  addDays,
  curWeek,
  DOW,
  dowOf,
  fh,
  fmtDay,
  hrs,
  pad,
  sumObj,
  today,
  weekNo,
  weekStartOf,
} from '../core/dates';
import {
  budgetOf,
  classHoursOn,
  classesOn,
  createSessionFromInput,
  dayTargetOf,
  loggedHoursForTask,
  queryRange,
  resolveTask,
  taskOptionsForTrack,
  uniPlanOf,
} from '../core/scheduler';
import { computeLocalRecommendations } from '../core/gamification';
import { fetchGeminiRecommendations } from '../services/geminiApi';
import { formatCountdown, playGentleChime, useFloatingTimer } from '../hooks/useFloatingTimer';
import { DayTimelineChart, ReadoutGrid, TrackLegend } from './Charts';

interface FocusCenterViewProps {
  day: string;
  idx: IndexedLedger;
  schedule: ScheduleResult;
  doneMap: Record<string, number>;
  priorMap: Record<string, number>;
  settings: LedgerSettings;
  budgets: Record<string, WeekBudgetOverride>;
  custom: TaskDef[];
  weekPlans: WeekDayPlansMap;
  timer: ActiveTimer | null;
  gamification: GamificationSummary;
  onAddSession: (sess: ReturnType<typeof createSessionFromInput>) => Promise<void>;
  onUpdateSession: (key: string, patch: { track?: TrackId; task?: string }) => Promise<void>;
  onDeleteSession: (key: string) => Promise<void>;
  onStartTimer: (timer: ActiveTimer) => Promise<void>;
  onTogglePauseTimer: () => Promise<void>;
  onClearTimer: () => Promise<void>;
  notify: (msg: string) => void;
}

const FOCUS_SEC = 50 * 60;
const RELAX_SEC = 10 * 60;

function computeElapsedSec(timer: ActiveTimer | null, nowMs: number): number {
  if (!timer) return 0;
  const effectiveNow = timer.pausedAt && timer.pausedAt > 0 ? timer.pausedAt : nowMs;
  const elapsedMs = Math.max(0, effectiveNow - timer.start - (timer.accumulatedPausedMs || 0));
  return Math.floor(elapsedMs / 1000);
}

export const FocusCenterView: React.FC<FocusCenterViewProps> = ({
  day,
  idx,
  schedule,
  doneMap,
  priorMap,
  settings,
  budgets,
  custom,
  weekPlans,
  timer,
  gamification,
  onAddSession,
  onUpdateSession,
  onDeleteSession,
  onStartTimer,
  onTogglePauseTimer,
  onClearTimer,
  notify,
}) => {
  const [selectedMode, setSelectedMode] = useState<TimerMode>('focus50');
  const [track, setTrack] = useState<TrackId>('quant');
  const [taskId, setTaskId] = useState<string>('');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [showAnalytics, setShowAnalytics] = useState<boolean>(false);
  const [showBadges, setShowBadges] = useState<boolean>(false);
  const [geminiRecs, setGeminiRecs] = useState<GeminiRecommendationResponse | null>(null);
  const [loadingGemini, setLoadingGemini] = useState<boolean>(false);
  const [geminiErr, setGeminiErr] = useState<string>('');

  // Manual entry controls inside on-demand analytics drawer
  const [minutes, setMinutes] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [formError, setFormError] = useState<string>('');
  const [confirmDelKey, setConfirmDelKey] = useState<string | null>(null);

  const autoCompletedRef = useRef<number>(0);

  // Sync mode selector when an active timer is running
  const activeMode: TimerMode = timer ? timer.mode : selectedMode;
  const isRelax = activeMode === 'relax10';
  const isPaused = Boolean(timer?.pausedAt && timer.pausedAt > 0);

  // Tick timer every second while active
  useEffect(() => {
    if (!timer) return;
    setNowMs(Date.now());
    if (timer.pausedAt && timer.pausedAt > 0) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [timer]);

  const elapsedSec = computeElapsedSec(timer, nowMs);
  const targetSec = timer
    ? timer.targetSec
    : selectedMode === 'focus50'
      ? FOCUS_SEC
      : selectedMode === 'relax10'
        ? RELAX_SEC
        : 0;
  const remainingSec = targetSec > 0 ? Math.max(0, targetSec - elapsedSec) : elapsedSec;
  const displayText = timer
    ? formatCountdown(targetSec > 0 ? remainingSec : elapsedSec)
    : selectedMode === 'focus50'
      ? '50:00'
      : selectedMode === 'relax10'
        ? '10:00'
        : '00:00';

  const progressPct = timer
    ? targetSec > 0
      ? Math.min(100, Math.round((elapsedSec / targetSec) * 100))
      : Math.min(100, Math.round(((elapsedSec % 3000) / 3000) * 100))
    : 0;

  // Derived daily & weekly metrics
  const w = weekNo(day);
  const tgt = useMemo(() => dayTargetOf(day, settings, budgets), [day, settings, budgets]);
  const act = idx.byDay[day] || {};
  const studyHoursToday = hrs(sumObj(act));
  const relaxMinToday = Math.round((idx.relaxByDay[day] || 0) / 60);
  const tg = sumObj(tgt);
  const ws = weekStartOf(day);
  const wk = useMemo(() => queryRange(idx, ws, addDays(ws, 7)), [idx, ws]);
  const wb = sumObj(budgetOf(w, settings, budgets));
  const cls = useMemo(() => classesOn(day), [day]);
  const ch = classHoursOn(day);
  const cw = Math.max(1, curWeek());

  const taskOptions = useMemo(
    () => taskOptionsForTrack(track, schedule, doneMap, custom, taskId),
    [track, schedule, doneMap, custom, taskId],
  );

  // Instant time-of-day local recommendations
  const currentHour = new Date().getHours() + new Date().getMinutes() / 60;
  const localRecs = useMemo(
    () =>
      computeLocalRecommendations({
        day,
        hourNow: currentHour,
        idx,
        schedule,
        doneMap,
        priorMap,
        settings,
        budgets,
        custom,
        weekDayAssignments: weekPlans[ws],
      }),
    [day, currentHour, idx, schedule, doneMap, priorMap, settings, budgets, custom, weekPlans, ws],
  );

  const activeRecs = geminiRecs && geminiRecs.recommendations.length > 0 ? geminiRecs : localRecs;
  const timerTask = timer ? resolveTask(timer.task, custom) : resolveTask(taskId, custom);

  const completeActiveTimer = useCallback(
    async (autoFinished = false) => {
      if (!timer) return;
      const elapsed = computeElapsedSec(timer, Date.now());
      const minutesLogged = Math.min(
        600,
        Math.max(
          autoFinished && timer.targetSec > 0 ? Math.round(timer.targetSec / 60) : 0,
          Math.round(elapsed / 60),
        ),
      );
      const wasRelax = timer.mode === 'relax10' || timer.track === 'relax';
      const wasFocus50 = timer.mode === 'focus50';
      const savedTrack = wasRelax ? 'relax' : timer.track;
      const savedTask = wasRelax ? '' : timer.task;
      const savedStart = timer.start;
      const savedNote = timer.note;

      await onClearTimer();

      if (minutesLogged < 1) {
        notify('Under one minute elapsed — nothing saved.');
        return;
      }

      const sess = createSessionFromInput({
        startMs: savedStart,
        minutes: minutesLogged,
        track: savedTrack,
        task: savedTask,
        note:
          savedNote ||
          (wasRelax ? '10m Pomodoro relax break' : wasFocus50 ? '50m Pomodoro focus block' : ''),
        src: wasFocus50 || wasRelax ? 'pomodoro' : 'timer',
        type: wasRelax ? 'rest' : 'work',
      });
      await onAddSession(sess);

      if (wasRelax) {
        setSelectedMode('focus50');
        notify(`Logged ${minutesLogged}m Relax (+15 XP). Ready for your next 50m focus block.`);
      } else {
        setSelectedMode('relax10');
        const xpGain = minutesLogged * 2 + (minutesLogged >= 45 ? 25 : 0);
        notify(`Logged ${minutesLogged}m on ${TR[savedTrack].name} (+${xpGain} XP). Time for a 10m Relax break!`);
      }
    },
    [timer, onClearTimer, onAddSession, notify],
  );

  // Auto-complete countdown when 50m or 10m hits 00:00
  useEffect(() => {
    if (!timer || isPaused || timer.targetSec <= 0) return;
    if (elapsedSec >= timer.targetSec && autoCompletedRef.current !== timer.start) {
      autoCompletedRef.current = timer.start;
      playGentleChime(timer.mode === 'relax10');
      completeActiveTimer(true);
    }
  }, [timer, isPaused, elapsedSec, completeActiveTimer]);

  const handleStart = async (override?: { mode?: TimerMode; track?: TrackId; task?: string }) => {
    const modeToRun = override?.mode || selectedMode;
    const trackToRun =
      modeToRun === 'relax10' ? 'relax' : override?.track || (track === 'relax' ? 'quant' : track);
    const taskToRun = modeToRun === 'relax10' ? '' : override?.task ?? taskId;
    const tgtSec = modeToRun === 'focus50' ? FOCUS_SEC : modeToRun === 'relax10' ? RELAX_SEC : 0;

    setSelectedMode(modeToRun);
    if (modeToRun !== 'relax10') {
      setTrack(trackToRun);
      setTaskId(taskToRun);
    }
    await onStartTimer({
      track: trackToRun,
      task: taskToRun,
      note: '',
      start: Date.now(),
      mode: modeToRun,
      targetSec: tgtSec,
      pausedAt: null,
      accumulatedPausedMs: 0,
    });
    notify(
      modeToRun === 'relax10'
        ? '10-minute Relax break started.'
        : modeToRun === 'focus50'
          ? `50-minute Focus started on ${TR[trackToRun].name}.`
          : `Stopwatch started on ${TR[trackToRun].name}.`,
    );
  };

  const handleSwitchToRelax = useCallback(async () => {
    if (timer && timer.mode !== 'relax10') {
      await completeActiveTimer(false);
    }
    await handleStart({ mode: 'relax10', track: 'relax', task: '' });
  }, [timer, completeActiveTimer]);

  const floating = useFloatingTimer({
    snapshot: {
      timer,
      displayText,
      modeLabel: isRelax ? 'Relax · 10m' : activeMode === 'focus50' ? 'Focus · 50m' : 'Stopwatch',
      taskTitle: isRelax
        ? 'Step away, stretch, hydrate'
        : timerTask
          ? `${TR[timer?.track || track].name} · ${timerTask.t}`
          : TR[timer?.track || track].name,
      accentHex: isRelax ? '#0d9488' : '#2557d6',
      isPaused,
      progressPct,
    },
    onTogglePause: onTogglePauseTimer,
    onComplete: () => completeActiveTimer(false),
    onSwitchRelax: handleSwitchToRelax,
    notify,
  });

  const handleAskGemini = async () => {
    setLoadingGemini(true);
    setGeminiErr('');
    try {
      const now = new Date();
      const localTime = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
      const dayLabel = `${DOW[dowOf(day)]} ${fmtDay(day)} (week ${w})`;

      // Build candidate tasks from current + next week schedule
      const seen = new Set<string>();
      const candidateTasks: {
        id: string;
        title: string;
        track: string;
        remainingHours: number;
        slicedThisWeek?: boolean;
      }[] = [];

      (['quant', 'scf', 'res', 'ai', 'career'] as const).forEach((tr) => {
        [...(schedule.plan[cw]?.[tr] || []), ...(schedule.plan[cw + 1]?.[tr] || [])].forEach((sl) => {
          if (seen.has(sl.id) || doneMap[sl.id]) return;
          const t = resolveTask(sl.id, custom);
          if (!t || t.opt) return;
          seen.add(sl.id);
          candidateTasks.push({
            id: t.id,
            title: t.t,
            track: tr,
            remainingHours: Math.max(
              0.5,
              Number(((t.h || 1) - loggedHoursForTask(t.id, priorMap, idx.byTask)).toFixed(1)),
            ),
            slicedThisWeek: Boolean(sl.sliced),
          });
        });
      });

      const hourTotals = wk.byHour
        .map((sec, hr) => ({ hr, sec }))
        .filter((x) => x.sec > 0)
        .sort((a, b) => b.sec - a.sec)
        .slice(0, 4)
        .map((x) => x.hr);

      const res = await fetchGeminiRecommendations({
        localTime,
        dayLabel,
        classesToday: cls.map((c) => ({ title: c.n, start: c.s, end: c.e })),
        dayTargets: tgt as Record<string, number>,
        loggedTodayMin: Math.round(studyHoursToday * 60),
        relaxTodayMin: relaxMinToday,
        recentPeakHours: hourTotals,
        candidateTasks: candidateTasks.slice(0, 18),
      });

      const normalized: GeminiRecommendationResponse = {
        ...res,
        recommendations: (res.recommendations || []).slice(0, 3).map((r) => ({
          ...r,
          track: (r.track in TR ? r.track : 'quant') as TrackId,
          source: 'gemini',
        })),
      };
      setGeminiRecs(normalized);
      notify('Updated top priorities with Gemini.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not reach Gemini.';
      setGeminiErr(msg);
      notify(msg);
    } finally {
      setLoadingGemini(false);
    }
  };

  const handleLoadRecommended = (rec: RecommendedTask) => {
    const resolved = resolveTask(rec.taskId, custom);
    const nextTrack = resolved ? resolved.track : rec.track;
    setSelectedMode('focus50');
    setTrack(nextTrack);
    setTaskId(resolved ? resolved.id : '');
    if (!timer) {
      handleStart({ mode: 'focus50', track: nextTrack, task: resolved ? resolved.id : '' });
    } else {
      notify(`Queued "${rec.title}" for your next 50m block.`);
    }
  };

  const submitManualMinutes = async (rawMin: number | string, forceRelax = false) => {
    const min = Number(rawMin);
    if (!Number.isFinite(min) || min < 1 || min > 600) {
      setFormError('Enter minutes between 1 and 600.');
      return;
    }
    setFormError('');
    const useTrack: TrackId = forceRelax ? 'relax' : track;
    const startMs =
      day === today()
        ? Date.now() - min * 60000
        : new Date(
            Number(day.slice(0, 4)),
            Number(day.slice(5, 7)) - 1,
            Number(day.slice(8)),
            12,
            0,
            0,
          ).getTime();

    const sess = createSessionFromInput({
      startMs,
      minutes: min,
      track: useTrack,
      task: useTrack === 'relax' ? '' : taskId,
      note: note || (useTrack === 'relax' ? 'Relaxing break' : ''),
      src: 'typed',
      type: useTrack === 'relax' ? 'rest' : 'work',
    });
    setMinutes('');
    setNote('');
    await onAddSession(sess);
    notify(`Logged ${min}m to ${TR[useTrack].name}.`);
  };

  // Ring geometry
  const ringR = 96;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC * (1 - progressPct / 100);
  const ringStroke = isRelax ? 'var(--relax)' : 'var(--accent)';

  const entries = (idx.list[day] || []).slice().sort((x, y) => x.s.s - y.s.s);
  const activeTracks = TRACKS.map((t) => t.id).filter(
    (id) => (act[id] || 0) > 0 || (id === 'relax' && relaxMinToday > 0),
  );

  return (
    <div className="space-y-6">
      {/* Compact Gamification Progress Strip */}
      <section
        aria-label="Study advancement progress"
        className="rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center font-display font-bold text-sm shrink-0">
              L{gamification.level}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
                <span className="truncate">{gamification.rank}</span>
                <span aria-hidden="true" className="text-[var(--faint)]">·</span>
                <span className="font-mono-num text-xs text-[var(--muted)]">
                  {gamification.xp} XP
                </span>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <div className="w-28 sm:w-40 h-1.5 rounded-full bg-[var(--soft)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                    style={{ width: `${gamification.levelProgressPct}%` }}
                  />
                </div>
                <span className="text-[11px] font-mono-num text-[var(--muted)]">
                  {gamification.currentLevelXp}/{gamification.nextLevelXp} to L{gamification.level + 1}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs text-[var(--muted)]">
            <span className="inline-flex items-center gap-1 font-mono-num text-[var(--ink)] font-medium">
              <Flame className="w-3.5 h-3.5 text-[var(--xp)]" aria-hidden="true" />
              {gamification.streakDays}d streak
            </span>
            <span className="font-mono-num hidden sm:inline">
              {gamification.pomodorosToday} × 50m today
            </span>
            <button
              type="button"
              onClick={() => setShowBadges((v) => !v)}
              aria-expanded={showBadges}
              className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-md border border-[var(--line)] bg-[var(--soft)] text-[var(--ink)] font-medium hover:border-[var(--accent)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Award className="w-3.5 h-3.5 text-[var(--xp)]" aria-hidden="true" />
              Badges ({gamification.badges.filter((b) => b.unlocked).length}/{gamification.badges.length})
            </button>
          </div>
        </div>

        {showBadges && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-3 mt-3 border-t border-[var(--line)]">
            {gamification.badges.map((b) => (
              <div
                key={b.id}
                className={`p-2.5 rounded-lg border text-xs ${
                  b.unlocked
                    ? 'border-[var(--line)] bg-[var(--soft)] text-[var(--ink)]'
                    : 'border-dashed border-[var(--line)] text-[var(--muted)] opacity-65'
                }`}
              >
                <div className="font-semibold flex items-center justify-between gap-1">
                  <span>{b.title}</span>
                  <span className="font-mono-num text-[11px] text-[var(--accent)]">
                    {b.unlocked ? 'Unlocked' : 'Locked'}
                  </span>
                </div>
                <div className="text-[11px] text-[var(--muted)] mt-0.5">{b.desc}</div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ZEN CENTERPIECE: Simple 50/10 Pomodoro & Relax Studio */}
      <section
        aria-label="Pomodoro 50/10 focus timer"
        className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] px-5 py-7 sm:px-8 sm:py-9 flex flex-col items-center text-center"
      >
        {/* Clean Mode Switcher */}
        <div
          role="group"
          aria-label="Timer mode"
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--soft)] border border-[var(--line)] mb-6"
        >
          {(
            [
              { id: 'focus50', label: 'Focus 50m' },
              { id: 'relax10', label: 'Relax 10m' },
              { id: 'stopwatch', label: 'Stopwatch' },
            ] as const
          ).map((m) => {
            const active = activeMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                disabled={Boolean(timer)}
                aria-pressed={active}
                onClick={() => setSelectedMode(m.id)}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default ${
                  active
                    ? m.id === 'relax10'
                      ? 'bg-[var(--relax)] text-[var(--panel)] shadow-xs'
                      : 'bg-[var(--panel)] text-[var(--ink)] shadow-xs'
                    : 'text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-50'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Circular Progress Timer */}
        <div className="relative w-56 h-56 sm:w-60 sm:h-60 flex items-center justify-center">
          <svg
            viewBox="0 0 220 220"
            className="w-full h-full -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="110"
              cy="110"
              r={ringR}
              fill="none"
              stroke="var(--soft)"
              strokeWidth="8"
            />
            <circle
              cx="110"
              cy="110"
              r={ringR}
              fill="none"
              stroke={ringStroke}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={ringC}
              strokeDashoffset={ringOffset}
              style={{ transition: 'stroke-dashoffset 0.35s linear' }}
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center px-6">
            <span
              className="text-xs font-medium mb-1"
              style={{ color: isRelax ? 'var(--relax)' : 'var(--muted)' }}
            >
              {isRelax
                ? isPaused
                  ? 'Relax paused'
                  : 'Relaxing break'
                : isPaused
                  ? 'Focus paused'
                  : timer
                    ? TR[timer.track].name
                    : '50 / 10 cycle'}
            </span>
            <strong
              data-testid="pomodoro-display"
              className="font-mono-num text-5xl sm:text-[52px] font-bold tracking-tight text-[var(--ink)] leading-none"
            >
              {displayText}
            </strong>
            <span className="text-xs text-[var(--muted)] mt-2 line-clamp-1 max-w-[175px]">
              {isRelax
                ? 'Rest your eyes, stretch, breathe'
                : timerTask
                  ? timerTask.t
                  : `${TR[track === 'relax' ? 'quant' : track].name} session`}
            </span>
          </div>
        </div>

        {/* Minimal Focus Controls */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 mt-6">
          {!timer ? (
            <button
              type="button"
              onClick={() => handleStart()}
              className={`inline-flex items-center gap-2 min-h-[46px] px-7 py-2.5 rounded-xl text-sm font-semibold text-[var(--panel)] transition-opacity hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer ${
                isRelax ? 'bg-[var(--relax)]' : 'bg-[var(--accent)]'
              }`}
            >
              {isRelax ? <Coffee className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}
              {isRelax ? 'Start 10m Relax' : selectedMode === 'focus50' ? 'Start 50m Focus' : 'Start Stopwatch'}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onTogglePauseTimer}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl border border-[var(--line)] bg-[var(--soft)] text-sm font-semibold text-[var(--ink)] hover:border-[var(--accent)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isPaused ? <Play className="w-4 h-4" aria-hidden="true" /> : <Pause className="w-4 h-4" aria-hidden="true" />}
                {isPaused ? 'Resume' : 'Pause'}
              </button>

              <button
                type="button"
                onClick={() => completeActiveTimer(false)}
                className={`inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold text-[var(--panel)] whitespace-nowrap shrink-0 cursor-pointer ${
                  isRelax ? 'bg-[var(--relax)]' : 'bg-[var(--accent)]'
                }`}
              >
                <Square className="w-3.5 h-3.5" aria-hidden="true" />
                Finish &amp; log
              </button>

              <button
                type="button"
                onClick={async () => {
                  await onClearTimer();
                  notify('Timer discarded.');
                }}
                aria-label="Discard timer"
                className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl border border-[var(--line)] bg-[var(--panel)] text-[var(--muted)] hover:text-[var(--bad)] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={floating.isFloating ? floating.closeFloating : floating.openFloating}
            title="Keep this timer floating above other desktop apps"
            className={`inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              floating.isFloating
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--line)] bg-[var(--panel)] text-[var(--muted)] hover:text-[var(--ink)] hover:border-[var(--accent)]'
            }`}
          >
            <PictureInPicture2 className="w-4 h-4" aria-hidden="true" />
            {floating.isFloating ? 'Pinned on top' : 'Float timer'}
          </button>
        </div>

        {/* Quiet Track & Task Picker (hidden during Relax mode) */}
        {!isRelax && !timer && (
          <div className="w-full max-w-lg grid grid-cols-1 sm:grid-cols-[140px_minmax(0,1fr)] gap-2 mt-6 pt-5 border-t border-[var(--line)]">
            <select
              value={track === 'relax' ? 'quant' : track}
              onChange={(e) => {
                setTrack(e.target.value as TrackId);
                setTaskId('');
              }}
              aria-label="Focus track"
              className="w-full min-w-0 min-h-[40px] px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-sm text-[var(--ink)]"
            >
              {TRACKS.filter((t) => t.id !== 'relax').map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>

            <select
              value={taskId}
              onChange={(e) => setTaskId(e.target.value)}
              aria-label="Focus task"
              className="w-full min-w-0 min-h-[40px] px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-sm text-[var(--ink)] truncate"
            >
              <option value="">Track only (no specific task)</option>
              {taskOptions.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.t}
                </option>
              ))}
            </select>
          </div>
        )}

        <p className="text-[11px] text-[var(--muted)] mt-4 mb-0 max-w-md">
          On Windows Chrome/Edge, click <strong>Float timer</strong> to pin a mini always-on-top timer over other apps while you minimize this window.
        </p>
      </section>

      {/* MOST IMPORTANT TASKS RIGHT NOW (Time-of-day + Gemini) */}
      <section
        aria-label="Priority tasks for right now"
        className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold m-0 text-[var(--ink)]">
              Up next right now
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5 mb-0">
              {activeRecs.windowSummary}
            </p>
          </div>

          <button
            type="button"
            onClick={handleAskGemini}
            disabled={loadingGemini}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--soft)] text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingGemini ? 'animate-spin' : ''}`} aria-hidden="true" />
            {loadingGemini ? 'Asking Gemini…' : geminiRecs ? 'Refresh Gemini' : 'Ask Gemini'}
          </button>
        </div>

        {geminiErr && (
          <p role="alert" className="text-xs text-[var(--warn)] mb-3 m-0">
            {geminiErr} Showing your live schedule priorities below.
          </p>
        )}

        {activeRecs.suggestRelax && !timer && (
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 mb-3 rounded-xl border border-[var(--relax)]/30 bg-[var(--relax-soft)] text-xs">
            <span className="text-[var(--ink)]">
              You have logged <strong>{fh(studyHoursToday)}</strong> today with{' '}
              <strong>{relaxMinToday}m</strong> relaxing. A 10m break keeps retention sharp.
            </span>
            <button
              type="button"
              onClick={() => handleStart({ mode: 'relax10', track: 'relax', task: '' })}
              className="min-h-[34px] px-3 rounded-lg bg-[var(--relax)] text-[var(--panel)] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Take 10m Relax
            </button>
          </div>
        )}

        {activeRecs.recommendations.length === 0 ? (
          <div className="py-5 text-center text-sm text-[var(--muted)]">
            All scheduled tasks for this week are checked off. Open Tasks or Coach to add or slice new work.
          </div>
        ) : (
          <ul className="list-none m-0 p-0 divide-y divide-[var(--line)]">
            {activeRecs.recommendations.map((rec, idxNum) => (
              <li
                key={`${rec.taskId}-${idxNum}`}
                className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-sm font-medium text-[var(--ink)]">
                    <span
                      className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                      style={{ backgroundColor: trackColor(rec.track) }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{rec.title}</span>
                  </div>
                  <div className="text-xs text-[var(--muted)] mt-0.5 flex flex-wrap items-center gap-x-2">
                    <span>{TR[rec.track]?.name || 'Focus'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{rec.reason}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">
                      {rec.suggestedPomodoros} × 50m
                    </span>
                    {rec.source === 'gemini' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[var(--accent)] font-medium">Gemini pick</span>
                      </>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleLoadRecommended(rec)}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--panel)] text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-3 h-3" aria-hidden="true" />
                  Focus
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ON-DEMAND ANALYTICS & DAILY LOG TOGGLE */}
      <div>
        <button
          type="button"
          onClick={() => setShowAnalytics((v) => !v)}
          aria-expanded={showAnalytics}
          className="w-full flex items-center justify-between gap-3 px-4 min-h-[46px] rounded-xl border border-[var(--line)] bg-[var(--panel)] text-sm font-medium text-[var(--ink)] hover:border-[var(--accent)] transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2.5">
            <BarChart3 className="w-4 h-4 text-[var(--muted)]" aria-hidden="true" />
            <span>{showAnalytics ? 'Hide analytics & daily log' : 'Show analytics & daily log'}</span>
          </span>
          <span className="inline-flex items-center gap-3 text-xs font-mono-num text-[var(--muted)]">
            <span>{fh(studyHoursToday)} focus</span>
            <span aria-hidden="true">·</span>
            <span>{relaxMinToday}m relax</span>
            {showAnalytics ? (
              <ChevronUp className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            )}
          </span>
        </button>

        {showAnalytics && (
          <div className="space-y-4 mt-4">
            <ReadoutGrid
              items={[
                {
                  label: 'Focus today',
                  value: (
                    <>
                      {fh(studyHoursToday)}
                      {tg > 0 && <span className="text-sm font-normal text-[var(--muted)]"> / {fh(tg)}</span>}
                    </>
                  ),
                  sub: tg > 0 ? (studyHoursToday >= tg ? 'Day plan met' : `${fh(tg - studyHoursToday)} to go`) : 'Open day',
                },
                {
                  label: 'Relax today',
                  value: relaxMinToday > 0 ? `${relaxMinToday}m` : '0m',
                  sub: `${gamification.relaxBreaksToday} recovery ${gamification.relaxBreaksToday === 1 ? 'break' : 'breaks'}`,
                },
                {
                  label: 'This week',
                  value: (
                    <>
                      {fh(hrs(wk.tot))}
                      {wb > 0 && <span className="text-sm font-normal text-[var(--muted)]"> / {fh(wb)}</span>}
                    </>
                  ),
                  sub: `${wk.active} active ${wk.active === 1 ? 'day' : 'days'}`,
                },
                {
                  label: 'In class',
                  value: ch ? fh(ch) : 'None',
                  sub: cls.length ? `${cls.length} ${cls.length === 1 ? 'class' : 'classes'}` : 'Free day',
                },
              ]}
            />

            {/* 24h Day Timeline */}
            <section className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
              <h3 className="font-display text-sm font-semibold m-0">The day</h3>
              <p className="text-xs text-[var(--muted)] mt-0.5 mb-3">
                Classes on top, focus and relaxing breaks below, placed by clock time.
              </p>
              <DayTimelineChart day={day} idx={idx} custom={custom} />
              <TrackLegend tracks={activeTracks} />
            </section>

            {/* Quick Manual Log */}
            <section className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
              <h3 className="font-display text-sm font-semibold m-0">Manual log</h3>
              <p className="text-xs text-[var(--muted)] mt-0.5 mb-3">
                Add completed focus or relaxing minutes directly to this day.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitManualMinutes(minutes);
                }}
                className="space-y-2.5"
                noValidate
              >
                <div className="grid grid-cols-1 sm:grid-cols-[136px_minmax(0,1fr)_108px] gap-2">
                  <select
                    value={track}
                    onChange={(e) => {
                      setTrack(e.target.value as TrackId);
                      setTaskId('');
                    }}
                    aria-label="Manual log track"
                    className="w-full min-w-0 min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-sm text-[var(--ink)]"
                  >
                    {TRACKS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={taskId}
                    disabled={track === 'relax'}
                    onChange={(e) => setTaskId(e.target.value)}
                    aria-label="Manual log task"
                    className="w-full min-w-0 min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-sm text-[var(--ink)] truncate disabled:opacity-50"
                  >
                    <option value="">{track === 'relax' ? 'Relaxing break' : 'No task, track only'}</option>
                    {taskOptions.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.t}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={600}
                    step={1}
                    placeholder="Minutes"
                    value={minutes}
                    onChange={(e) => {
                      setMinutes(e.target.value);
                      if (formError) setFormError('');
                    }}
                    aria-label="Minutes"
                    className="w-full min-w-0 min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-sm font-mono-num text-[var(--ink)]"
                  />
                </div>
                <input
                  type="text"
                  maxLength={300}
                  placeholder="Note (optional)"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  aria-label="Session note"
                  className="w-full min-w-0 min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-sm text-[var(--ink)]"
                />
                {formError && (
                  <p role="alert" className="text-xs font-medium text-[var(--bad)] m-0">
                    {formError}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-[var(--muted)]">Quick:</span>
                    {[25, 50, 90].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => submitManualMinutes(m)}
                        className="min-h-[34px] px-2.5 rounded-md border border-[var(--line)] bg-[var(--soft)] text-xs font-mono-num text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                      >
                        {m}m
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => submitManualMinutes(10, true)}
                      className="min-h-[34px] px-2.5 rounded-md border border-[var(--relax)]/40 bg-[var(--relax-soft)] text-xs font-mono-num text-[var(--relax)] font-medium cursor-pointer"
                    >
                      +10m Relax
                    </button>
                  </div>
                  <button
                    type="submit"
                    className="min-h-[38px] px-4 rounded-lg bg-[var(--accent)] text-[var(--panel)] text-xs font-semibold cursor-pointer"
                  >
                    Add entry
                  </button>
                </div>
              </form>
            </section>

            {/* Classes + Logged Entries */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
              <section className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
                <h3 className="font-display text-sm font-semibold m-0 mb-2">Classes &amp; day targets</h3>
                {cls.length === 0 && Object.keys(tgt).length === 0 ? (
                  <p className="text-xs text-[var(--muted)] m-0 py-3">No classes or targets on this day.</p>
                ) : (
                  <ul className="list-none m-0 p-0 divide-y divide-[var(--line)]">
                    {cls.map((c, i) => (
                      <li key={`${c.n}-${i}`} className="py-2 flex items-start justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-medium text-sm text-[var(--ink)]">{c.n}</div>
                          <div className="text-[var(--muted)] mt-0.5">
                            <span className="font-mono-num">{c.s}–{c.e}</span> · <span className="fa-rtl">{c.fa}</span> · {c.at}
                          </div>
                        </div>
                        <span className="font-mono-num text-[var(--muted)] shrink-0">Class</span>
                      </li>
                    ))}
                    {PLAN_TRACKS.filter((t) => (tgt[t] || 0) > 0).map((t) => {
                      let ids: string[] = [];
                      if (t === 'uni') {
                        const up = uniPlanOf(w, settings, budgets);
                        const matched = up
                          .filter((x) => !cls.length || cls.some((c) => TASKS[x.id]?.t === c.n))
                          .map((x) => x.id);
                        ids = matched.length ? matched : up.map((x) => x.id);
                      } else {
                        ids = (schedule.plan[Math.max(w, cw)]?.[t] || []).map((x) => x.id);
                      }
                      const names = ids
                        .slice(0, 2)
                        .map((id) => resolveTask(id, custom)?.t || '')
                        .filter(Boolean)
                        .join(' · ');
                      return (
                        <li key={t} className="py-2 flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-medium inline-flex items-center gap-2">
                              <span
                                className="w-2 h-2 rounded-[2px] shrink-0"
                                style={{ backgroundColor: trackColor(t) }}
                                aria-hidden="true"
                              />
                              {TR[t].name}
                            </div>
                            <div className="text-xs text-[var(--muted)] mt-0.5 truncate">{names || 'Queue complete'}</div>
                          </div>
                          <span className="text-xs font-mono-num text-[var(--muted)] shrink-0">
                            {fh(hrs(act[t] || 0))} / {fh(tgt[t] || 0)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
                <div className="flex items-baseline justify-between gap-2 mb-2">
                  <h3 className="font-display text-sm font-semibold m-0">Entries</h3>
                  <span className="text-xs font-mono-num text-[var(--muted)]">
                    {entries.length} {entries.length === 1 ? 'session' : 'sessions'}
                  </span>
                </div>
                {entries.length === 0 ? (
                  <p className="text-xs text-[var(--muted)] m-0 py-3">No entries logged on this day yet.</p>
                ) : (
                  <ul className="list-none m-0 p-0 divide-y divide-[var(--line)]">
                    {entries.map((e) => {
                      const s = e.s;
                      const L = new Date((s.s + (s.tz || 0) * 60) * 1000);
                      const t = resolveTask(s.task, custom);
                      const isConfirming = confirmDelKey === e.key;
                      const unassigned = !s.task && e.tr !== 'relax';
                      const entryOptions = unassigned
                        ? taskOptionsForTrack(e.tr, schedule, doneMap, custom)
                        : [];
                      return (
                        <li key={e.key} className="py-2 flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium text-[var(--ink)] break-words">
                              <span
                                className="inline-block w-2 h-2 rounded-[2px] mr-2 align-middle"
                                style={{ backgroundColor: trackColor(e.tr) }}
                                aria-hidden="true"
                              />
                              {TR[e.tr].name}
                              {t ? ` · ${t.t}` : ''}
                            </div>
                            <div className="text-xs text-[var(--muted)] mt-0.5">
                              <span className="font-mono-num">
                                {pad(L.getUTCHours())}:{pad(L.getUTCMinutes())}
                              </span>
                              {' · '}
                              <span>{s.src === 'seed' ? 'Starter' : s.src}</span>
                              {s.note ? ` · ${s.note}` : ''}
                            </div>
                            {unassigned && (
                              <div className="flex flex-wrap gap-1.5 mt-1.5">
                                <select
                                  value=""
                                  onChange={(ev) => {
                                    const picked = resolveTask(ev.target.value, custom);
                                    onUpdateSession(e.key, {
                                      task: ev.target.value,
                                      track: picked ? picked.track : e.tr,
                                    });
                                  }}
                                  aria-label={`Assign task for ${pad(L.getUTCHours())}:${pad(L.getUTCMinutes())} entry`}
                                  className="text-xs px-2 py-1 rounded border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] max-w-[200px]"
                                >
                                  <option value="">Assign task…</option>
                                  {entryOptions.map((opt) => (
                                    <option key={opt.id} value={opt.id}>
                                      {opt.t}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-xs font-mono-num font-medium">
                              {fh(hrs(s.focus || 0))}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                if (!isConfirming) {
                                  setConfirmDelKey(e.key);
                                  setTimeout(
                                    () => setConfirmDelKey((cur) => (cur === e.key ? null : cur)),
                                    3500,
                                  );
                                  return;
                                }
                                setConfirmDelKey(null);
                                onDeleteSession(e.key);
                              }}
                              aria-label={isConfirming ? 'Confirm delete entry' : 'Delete entry'}
                              className={`min-h-[30px] px-1.5 rounded text-xs cursor-pointer ${
                                isConfirming ? 'text-[var(--bad)] font-semibold' : 'text-[var(--faint)] hover:text-[var(--bad)]'
                              }`}
                            >
                              {isConfirming ? 'Delete?' : <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />}
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
