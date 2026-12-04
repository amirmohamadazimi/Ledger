import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import type {
  ActiveTimer,
  IndexedLedger,
  LedgerSettings,
  ScheduleResult,
  TaskDef,
  WeekBudgetOverride,
  WeekDayAssignments,
  WeekDayPlansMap,
} from '../core/types';
import { TR, trackColor } from '../core/programData';
import {
  addDays,
  DOW,
  dowOf,
  fh,
  fmtDay,
  fmtJ,
  isValidDayString,
  today,
  weekNo,
  weekStart,
} from '../core/dates';
import {
  buildWeekDayBoard,
  type CrossWeekMovePlan,
  type WeekBoardTaskItem,
} from '../core/weekBoard';

interface WeekControllerProps {
  week: number;
  schedule: ScheduleResult;
  settings: LedgerSettings;
  budgets: Record<string, WeekBudgetOverride>;
  custom: TaskDef[];
  doneMap: Record<string, number>;
  idx: IndexedLedger;
  allWeekPlans: WeekDayPlansMap;
  onSaveWeekPlan: (weekStartDay: string, next: WeekDayAssignments) => Promise<void>;
  onMoveTaskToDate: (params: {
    taskId: string;
    targetDay: string;
    sourceDay?: string;
    taskHours?: number;
  }) => Promise<CrossWeekMovePlan>;
  onSelectWeek?: (week: number) => void;
  onToggleDone: (id: string, done: boolean) => Promise<void>;
  onStartTimer?: (timer: ActiveTimer) => Promise<void>;
  onJumpToFocus?: () => void;
  notify: (msg: string) => void;
}

interface PickingTaskState {
  task: WeekBoardTaskItem;
  sourceDay: string;
}

interface RecentCrossMoveNotice {
  taskTitle: string;
  targetDay: string;
  targetWeek: number;
}

export const WeekController: React.FC<WeekControllerProps> = ({
  week,
  schedule,
  settings,
  budgets,
  custom,
  doneMap,
  idx,
  allWeekPlans,
  onSaveWeekPlan,
  onMoveTaskToDate,
  onSelectWeek,
  onToggleDone,
  onStartTimer,
  onJumpToFocus,
  notify,
}) => {
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverDay, setDragOverDay] = useState<string | null>(null);
  const [pickingTask, setPickingTask] = useState<PickingTaskState | null>(null);
  const [draftDate, setDraftDate] = useState<string>('');
  const [dateError, setDateError] = useState<string>('');
  const [recentCrossMove, setRecentCrossMove] = useState<RecentCrossMoveNotice | null>(null);

  const ws = weekStart(week);
  const overrides = allWeekPlans[ws];

  const columns = useMemo(
    () =>
      buildWeekDayBoard({
        week,
        schedule,
        settings,
        budgets,
        custom,
        doneMap,
        idx,
        overrides,
        allWeekPlans,
      }),
    [week, schedule, settings, budgets, custom, doneMap, idx, overrides, allWeekPlans],
  );

  const nextWeekOptions = useMemo(() => {
    const nextWs = addDays(ws, 7);
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(nextWs, i);
      return {
        day: d,
        label: `${DOW[dowOf(d)]} ${fmtDay(d)}`,
      };
    });
  }, [ws]);

  const overrideCount = Object.keys(overrides || {}).length;
  const totalTasks = columns.reduce((s, c) => s + c.tasks.length, 0);

  const commitMove = async (
    task: Pick<WeekBoardTaskItem, 'id' | 'title' | 'hours'>,
    sourceDay: string,
    targetDay: string,
    openTargetWeek = false,
  ) => {
    if (!isValidDayString(targetDay) || sourceDay === targetDay) return;

    const plan = await onMoveTaskToDate({
      taskId: task.id,
      sourceDay,
      targetDay,
      taskHours: task.hours,
    });
    if (!plan.changed) return;

    const dayLabel = `${DOW[dowOf(targetDay)]} ${fmtDay(targetDay)}`;
    const targetW = plan.targetWeek;

    if (plan.isCrossWeek) {
      if (openTargetWeek && onSelectWeek && targetW >= 1) {
        setRecentCrossMove(null);
        onSelectWeek(targetW);
      } else {
        setRecentCrossMove({
          taskTitle: task.title,
          targetDay,
          targetWeek: targetW,
        });
      }
      notify(`Moved "${task.title}" to ${dayLabel} (Week ${targetW}).`);
    } else {
      notify(`Moved "${task.title}" to ${dayLabel}.`);
    }
  };

  const openDatePicker = (task: WeekBoardTaskItem, sourceDay: string) => {
    setPickingTask({ task, sourceDay });
    setDraftDate(sourceDay);
    setDateError('');
  };

  const handleConfirmDateModal = async (openTargetWeek: boolean) => {
    if (!pickingTask) return;
    if (!isValidDayString(draftDate)) {
      setDateError('Choose a valid calendar date.');
      return;
    }
    if (draftDate === pickingTask.sourceDay) {
      setPickingTask(null);
      return;
    }
    const current = pickingTask;
    setPickingTask(null);
    await commitMove(current.task, current.sourceDay, draftDate, openTargetWeek);
  };

  const handleReset = async () => {
    await onSaveWeekPlan(ws, {});
    setRecentCrossMove(null);
    notify(`Reset Week ${week} layout to balanced schedule.`);
  };

  const handleQuickFocus = async (task: WeekBoardTaskItem) => {
    if (!onStartTimer) return;
    await onStartTimer({
      track: task.track,
      task: task.id,
      note: '',
      start: Date.now(),
      mode: 'focus50',
      targetSec: 3000,
      pausedAt: null,
      accumulatedPausedMs: 0,
    });
    onJumpToFocus?.();
    notify(`Started 50m Focus on "${task.title}".`);
  };

  const td = today();
  const draftValid = isValidDayString(draftDate);
  const draftWeek = draftValid ? weekNo(draftDate) : week;

  return (
    <section
      aria-label="Week controller"
      className="rounded-lg border border-[var(--line)] bg-[var(--panel)] p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold m-0 text-[var(--ink)]">
            Week controller
          </h2>
          <p className="text-xs text-[var(--muted)] mt-0.5 mb-0">
            Drag tasks within this week, use arrows to cross into adjacent weeks, or click the calendar icon on any card to move it to any date.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {overrideCount > 0 && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-md border border-[var(--line)] bg-[var(--soft)] text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset layout ({overrideCount})
            </button>
          )}
        </div>
      </div>

      {recentCrossMove && (
        <div
          role="status"
          className="mb-3 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)]/50 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <span className="text-[var(--ink)]">
            Moved <strong>{recentCrossMove.taskTitle}</strong> to{' '}
            <span className="font-mono-num">
              {DOW[dowOf(recentCrossMove.targetDay)]} {fmtDay(recentCrossMove.targetDay)}
            </span>{' '}
            (Week {recentCrossMove.targetWeek}).
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {onSelectWeek && recentCrossMove.targetWeek >= 1 && (
              <button
                type="button"
                onClick={() => {
                  const targetW = recentCrossMove.targetWeek;
                  setRecentCrossMove(null);
                  onSelectWeek(targetW);
                }}
                className="inline-flex items-center gap-1 min-h-[28px] px-2.5 rounded-md bg-[var(--accent)] text-[var(--panel)] font-semibold hover:opacity-95 cursor-pointer"
              >
                Go to Week {recentCrossMove.targetWeek}
                <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setRecentCrossMove(null)}
              aria-label="Dismiss move notice"
              className="w-6 h-6 inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {totalTasks === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--line)] bg-[var(--bg)] py-6 px-4 text-center text-xs text-[var(--muted)]">
          No tasks scheduled for Week {week}. Step to another week, or move a task here from Tasks or another week.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5 xl:gap-2 items-stretch">
          {columns.map((col) => {
            const isOver = dragOverDay === col.day;
            const totalLoad = col.classHours + col.plannedTaskHours;
            const overloaded = totalLoad > 9;
            const classTooltip = col.classes.map((c) => `${c.s}–${c.e} ${c.n}`).join('\n');
            const prevDay = addDays(col.day, -1);
            const nextDay = addDays(col.day, 1);

            return (
              <div
                key={col.day}
                data-testid={`week-col-${col.day}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverDay !== col.day) setDragOverDay(col.day);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setDragOverDay((prev) => (prev === col.day ? null : prev));
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const taskId = e.dataTransfer.getData('text/plain') || draggingTaskId;
                  setDragOverDay(null);
                  setDraggingTaskId(null);
                  if (!taskId) return;
                  const sourceCol = columns.find((c) => c.tasks.some((t) => t.id === taskId));
                  const found = sourceCol?.tasks.find((t) => t.id === taskId);
                  if (!found || !sourceCol) return;
                  commitMove(found, sourceCol.day, col.day);
                }}
                className={`flex flex-col rounded-lg border p-2.5 xl:p-2 transition-colors min-h-[152px] ${
                  isOver
                    ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/30 bg-[var(--accent-soft)]/50'
                    : col.isToday
                      ? 'border-[var(--accent)]/60 bg-[var(--accent-soft)]/25'
                      : col.isPast
                        ? 'border-[var(--line)]/70 bg-[var(--soft)]/45 opacity-75'
                        : 'border-[var(--line)] bg-[var(--bg)]'
                }`}
              >
                {/* Column Header */}
                <div className="pb-2 mb-2 border-b border-[var(--line)]">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-[var(--ink)]">
                      {col.dow}{' '}
                      <span className="font-normal text-[var(--muted)]">{col.dateLabel}</span>
                    </span>
                    {col.isToday ? (
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--accent)]">
                        Today
                      </span>
                    ) : col.isPast ? (
                      <span className="text-[10px] font-medium uppercase tracking-wide text-[var(--faint)]">
                        Past
                      </span>
                    ) : null}
                  </div>

                  <div className="flex items-center justify-between gap-1 mt-1 text-[11px] font-mono-num">
                    <span
                      className={
                        overloaded
                          ? 'text-[var(--warn)] font-semibold'
                          : 'text-[var(--muted)]'
                      }
                      title={
                        col.classHours > 0
                          ? `${fh(col.plannedTaskHours)} tasks + ${fh(col.classHours)} classes`
                          : `${fh(col.plannedTaskHours)} planned tasks`
                      }
                    >
                      {fh(col.plannedTaskHours)}
                      {col.classHours > 0 && (
                        <span className="text-[var(--faint)]"> +{fh(col.classHours)}c</span>
                      )}
                    </span>
                    <span className="text-[10px] text-[var(--faint)] truncate">
                      {col.jalaliLabel}
                    </span>
                  </div>

                  {col.classes.length > 0 && (
                    <div
                      title={classTooltip}
                      className="mt-1 text-[10px] text-[var(--muted)] truncate"
                    >
                      {col.classes.length} {col.classes.length === 1 ? 'class' : 'classes'}:{' '}
                      {col.classes.map((c) => c.n).join(', ')}
                    </div>
                  )}
                </div>

                {/* Task Cards */}
                <div className="flex-1 space-y-2">
                  {col.tasks.length === 0 ? (
                    <div className="h-full min-h-[72px] rounded-md border border-dashed border-[var(--line)]/80 flex items-center justify-center px-2 text-center text-[11px] text-[var(--faint)]">
                      {col.isPast ? 'Past day' : 'Open day — drop task here'}
                    </div>
                  ) : (
                    col.tasks.map((task) => {
                      const isDragging = draggingTaskId === task.id;
                      return (
                        <article
                          key={task.id}
                          data-testid={`week-task-${task.id}`}
                          draggable
                          onDragStart={(e) => {
                            setDraggingTaskId(task.id);
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', task.id);
                          }}
                          onDragEnd={() => {
                            setDraggingTaskId(null);
                            setDragOverDay(null);
                          }}
                          className={`group rounded-md border border-[var(--line)] bg-[var(--panel)] p-2 xl:p-1.5 shadow-2xs transition-opacity cursor-grab active:cursor-grabbing ${
                            isDragging ? 'opacity-45' : 'opacity-100 hover:border-[var(--accent)]/60'
                          }`}
                        >
                          {/* Top metadata row */}
                          <div className="flex items-center justify-between gap-1 text-[10px] mb-1">
                            <span className="inline-flex items-center gap-1 min-w-0 font-semibold text-[var(--muted)]">
                              <GripVertical
                                className="w-3 h-3 text-[var(--faint)] group-hover:text-[var(--muted)] shrink-0 -ml-0.5"
                                aria-hidden="true"
                              />
                              <span
                                className="w-2 h-2 rounded-[2px] shrink-0"
                                style={{ backgroundColor: trackColor(task.track) }}
                                aria-hidden="true"
                              />
                              <span className="truncate">{TR[task.track].name}</span>
                            </span>
                            <span className="inline-flex items-center gap-1 font-mono-num text-[var(--muted)] shrink-0">
                              {task.moved && (
                                <span
                                  className="text-[var(--accent)] font-semibold"
                                  title="Moved manually in Week Controller"
                                >
                                  Moved
                                </span>
                              )}
                              <span>{fh(task.hours)}</span>
                              {onStartTimer && !task.done && (
                                <button
                                  type="button"
                                  onClick={() => handleQuickFocus(task)}
                                  aria-label={`Start 50m focus on ${task.title}`}
                                  title="Start 50m Pomodoro"
                                  className="w-5 h-5 inline-flex items-center justify-center rounded border border-[var(--line)] bg-[var(--soft)] text-[var(--accent)] hover:border-[var(--accent)] shrink-0 cursor-pointer"
                                >
                                  <Play className="w-2.5 h-2.5" aria-hidden="true" />
                                </button>
                              )}
                            </span>
                          </div>

                          {/* Task title & completion checkbox */}
                          <div className="flex items-start gap-1.5">
                            <input
                              type="checkbox"
                              checked={task.done}
                              onChange={(e) => onToggleDone(task.id, e.target.checked)}
                              aria-label={`Mark ${task.title} done`}
                              className="mt-0.5 w-3.5 h-3.5 accent-[var(--accent)] shrink-0 cursor-pointer"
                            />
                            <span
                              title={task.title}
                              className={`text-xs xl:text-[11px] leading-snug line-clamp-3 ${
                                task.done
                                  ? 'line-through text-[var(--muted)]'
                                  : 'text-[var(--ink)] font-medium'
                              }`}
                            >
                              {task.title}
                            </span>
                          </div>

                          {/* Accessible cross-week day-move toolbar */}
                          <div className="mt-2 pt-1.5 border-t border-[var(--line)]/70 flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => commitMove(task, col.day, prevDay)}
                              aria-label={`Move ${task.title} to previous day (${DOW[dowOf(prevDay)]} ${fmtDay(prevDay)})`}
                              title={`Move to ${DOW[dowOf(prevDay)]} ${fmtDay(prevDay)} (Week ${weekNo(prevDay)})`}
                              className="w-5 h-6 inline-flex items-center justify-center rounded border border-transparent hover:border-[var(--line)] hover:bg-[var(--soft)] text-[var(--muted)] hover:text-[var(--ink)] shrink-0 cursor-pointer"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>

                            <select
                              value={col.day}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === '__pick__') {
                                  openDatePicker(task, col.day);
                                  return;
                                }
                                commitMove(task, col.day, val);
                              }}
                              aria-label={`Day for ${task.title}`}
                              className="min-w-0 flex-1 h-6 px-0.5 rounded border border-[var(--line)] bg-[var(--bg)] text-[10px] font-medium text-[var(--ink)] cursor-pointer"
                            >
                              <optgroup label={`This week (W${week})`}>
                                {columns.map((opt) => (
                                  <option key={opt.day} value={opt.day}>
                                    {opt.dow}
                                  </option>
                                ))}
                              </optgroup>
                              <optgroup label={`Next week (W${week + 1})`}>
                                {nextWeekOptions.map((opt) => (
                                  <option key={opt.day} value={opt.day}>
                                    {opt.label}
                                  </option>
                                ))}
                              </optgroup>
                              <option value="__pick__">Pick any date…</option>
                            </select>

                            <button
                              type="button"
                              onClick={() => openDatePicker(task, col.day)}
                              aria-label={`Pick any date for ${task.title}`}
                              title="Pick any date across any week"
                              className="w-5 h-6 inline-flex items-center justify-center rounded border border-transparent hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] text-[var(--muted)] hover:text-[var(--accent)] shrink-0 cursor-pointer"
                            >
                              <Calendar className="w-3 h-3" aria-hidden="true" />
                            </button>

                            <button
                              type="button"
                              onClick={() => commitMove(task, col.day, nextDay)}
                              aria-label={`Move ${task.title} to next day (${DOW[dowOf(nextDay)]} ${fmtDay(nextDay)})`}
                              title={`Move to ${DOW[dowOf(nextDay)]} ${fmtDay(nextDay)} (Week ${weekNo(nextDay)})`}
                              className="w-5 h-6 inline-flex items-center justify-center rounded border border-transparent hover:border-[var(--line)] hover:bg-[var(--soft)] text-[var(--muted)] hover:text-[var(--ink)] shrink-0 cursor-pointer"
                            >
                              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Move Task to Any Date Modal */}
      {pickingTask && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPickingTask(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="move-date-modal-title"
            className="w-full max-w-md rounded-xl border border-[var(--line)] bg-[var(--panel)] p-5 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3
                  id="move-date-modal-title"
                  className="font-display text-base font-semibold m-0 text-[var(--ink)]"
                >
                  Move task to any date
                </h3>
                <div className="flex items-center gap-1.5 mt-1 text-xs text-[var(--muted)]">
                  <span
                    className="w-2 h-2 rounded-[2px] shrink-0"
                    style={{ backgroundColor: trackColor(pickingTask.task.track) }}
                    aria-hidden="true"
                  />
                  <span className="truncate font-medium text-[var(--ink)]">
                    {pickingTask.task.title}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPickingTask(null)}
                aria-label="Close date picker"
                className="w-8 h-8 inline-flex items-center justify-center rounded-md text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--soft)] shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div>
              <span className="block text-[11px] font-medium text-[var(--muted)] mb-1.5">
                Quick jump
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'Today', day: td },
                  { label: 'Tomorrow', day: addDays(td, 1) },
                  { label: `Next Sat (W${week + 1})`, day: addDays(ws, 7) },
                  { label: '+1 week', day: addDays(pickingTask.sourceDay, 7) },
                  { label: '+2 weeks', day: addDays(pickingTask.sourceDay, 14) },
                ].map((opt) => {
                  const active = draftDate === opt.day;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => {
                        setDraftDate(opt.day);
                        setDateError('');
                      }}
                      className={`min-h-[30px] px-2.5 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] hover:border-[var(--accent)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="move-task-any-date-input"
                className="block text-[11px] font-medium text-[var(--muted)] mb-1"
              >
                Any calendar date
              </label>
              <input
                id="move-task-any-date-input"
                type="date"
                value={draftDate}
                onChange={(e) => {
                  setDraftDate(e.target.value);
                  setDateError('');
                }}
                aria-label="Target date"
                className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-sm font-mono-num text-[var(--ink)]"
              />
              {draftValid && (
                <p className="text-xs text-[var(--muted)] font-mono-num mt-1.5 mb-0">
                  {DOW[dowOf(draftDate)]} {fmtDay(draftDate)} {draftDate.slice(0, 4)} · {fmtJ(draftDate)} · Week {draftWeek}
                  {draftWeek !== week && (
                    <span className="text-[var(--accent)] font-semibold"> (cross-week move)</span>
                  )}
                </p>
              )}
              {dateError && (
                <p role="alert" className="text-xs font-medium text-[var(--bad)] mt-1 mb-0">
                  {dateError}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={() => setPickingTask(null)}
                className="min-h-[36px] px-3 rounded-lg border border-[var(--line)] bg-[var(--panel)] text-xs font-medium text-[var(--ink)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleConfirmDateModal(false)}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  draftValid && draftWeek !== week && onSelectWeek
                    ? 'border border-[var(--line)] bg-[var(--soft)] text-[var(--ink)] hover:border-[var(--accent)]'
                    : 'bg-[var(--accent)] text-[var(--panel)] hover:opacity-95'
                }`}
              >
                Move task
              </button>
              {draftValid && draftWeek !== week && draftWeek >= 1 && onSelectWeek && (
                <button
                  type="button"
                  onClick={() => handleConfirmDateModal(true)}
                  className="inline-flex items-center gap-1 min-h-[36px] px-3.5 rounded-lg bg-[var(--accent)] text-[var(--panel)] text-xs font-semibold hover:opacity-95 cursor-pointer"
                >
                  Move &amp; open Week {draftWeek}
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
