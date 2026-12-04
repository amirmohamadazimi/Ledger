import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, GripVertical, Play, RotateCcw } from 'lucide-react';
import type {
  ActiveTimer,
  IndexedLedger,
  LedgerSettings,
  ScheduleResult,
  TaskDef,
  WeekBudgetOverride,
  WeekDayAssignments,
} from '../core/types';
import { TR, trackColor } from '../core/programData';
import { fh, weekStart } from '../core/dates';
import { buildWeekDayBoard, moveTaskToDay, type WeekBoardTaskItem } from '../core/weekBoard';

interface WeekControllerProps {
  week: number;
  schedule: ScheduleResult;
  settings: LedgerSettings;
  budgets: Record<string, WeekBudgetOverride>;
  custom: TaskDef[];
  doneMap: Record<string, number>;
  idx: IndexedLedger;
  overrides?: WeekDayAssignments;
  onSaveWeekPlan: (weekStartDay: string, next: WeekDayAssignments) => Promise<void>;
  onToggleDone: (id: string, done: boolean) => Promise<void>;
  onStartTimer?: (timer: ActiveTimer) => Promise<void>;
  onJumpToFocus?: () => void;
  notify: (msg: string) => void;
}

export const WeekController: React.FC<WeekControllerProps> = ({
  week,
  schedule,
  settings,
  budgets,
  custom,
  doneMap,
  idx,
  overrides,
  onSaveWeekPlan,
  onToggleDone,
  onStartTimer,
  onJumpToFocus,
  notify,
}) => {
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverDay, setDragOverDay] = useState<string | null>(null);

  const ws = weekStart(week);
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
      }),
    [week, schedule, settings, budgets, custom, doneMap, idx, overrides],
  );

  const validDays = useMemo(() => columns.map((c) => c.day), [columns]);
  const overrideCount = Object.keys(overrides || {}).length;
  const totalTasks = columns.reduce((s, c) => s + c.tasks.length, 0);

  const commitMove = async (taskId: string, targetDay: string, taskTitle?: string) => {
    const targetCol = columns.find((c) => c.day === targetDay);
    if (!targetCol) return;
    const currentCol = columns.find((c) => c.tasks.some((t) => t.id === taskId));
    if (currentCol?.day === targetDay) return;

    const next = moveTaskToDay(overrides, taskId, targetDay, validDays);
    await onSaveWeekPlan(ws, next);
    notify(
      taskTitle
        ? `Moved "${taskTitle}" to ${targetCol.dow} ${targetCol.dateLabel}.`
        : `Moved task to ${targetCol.dow} ${targetCol.dateLabel}.`,
    );
  };

  const handleReset = async () => {
    await onSaveWeekPlan(ws, {});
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
            Drag tasks between days (or use the day picker &amp; arrows on mobile) to restructure this week. Tasks on today rise to the top in Focus.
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

      {totalTasks === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--line)] bg-[var(--bg)] py-6 px-4 text-center text-xs text-[var(--muted)]">
          No tasks scheduled for Week {week}. Step to the current or upcoming week, or add a task in Tasks or Coach.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5 xl:gap-2 items-stretch">
          {columns.map((col, colIdx) => {
            const isOver = dragOverDay === col.day;
            const totalLoad = col.classHours + col.plannedTaskHours;
            const overloaded = totalLoad > 9;
            const classTooltip = col.classes.map((c) => `${c.s}–${c.e} ${c.n}`).join('\n');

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
                  const found = columns.flatMap((c) => c.tasks).find((t) => t.id === taskId);
                  commitMove(taskId, col.day, found?.title);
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

                          {/* Accessible day-move toolbar (full card width so day name never clips) */}
                          <div className="mt-2 pt-1.5 border-t border-[var(--line)]/70 flex items-center gap-0.5">
                            <button
                              type="button"
                              disabled={colIdx === 0}
                              onClick={() =>
                                colIdx > 0 && commitMove(task.id, columns[colIdx - 1].day, task.title)
                              }
                              aria-label={`Move ${task.title} to previous day`}
                              title="Move one day earlier"
                              className="w-6 h-6 inline-flex items-center justify-center rounded border border-transparent hover:border-[var(--line)] hover:bg-[var(--soft)] text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-30 disabled:pointer-events-none shrink-0 cursor-pointer"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>

                            <select
                              value={col.day}
                              onChange={(e) => commitMove(task.id, e.target.value, task.title)}
                              aria-label={`Day for ${task.title}`}
                              className="min-w-0 flex-1 h-6 px-1 rounded border border-[var(--line)] bg-[var(--bg)] text-[11px] font-medium text-[var(--ink)] cursor-pointer"
                            >
                              {columns.map((opt) => (
                                <option key={opt.day} value={opt.day}>
                                  {opt.dow}
                                </option>
                              ))}
                            </select>

                            <button
                              type="button"
                              disabled={colIdx === columns.length - 1}
                              onClick={() =>
                                colIdx < columns.length - 1 &&
                                commitMove(task.id, columns[colIdx + 1].day, task.title)
                              }
                              aria-label={`Move ${task.title} to next day`}
                              title="Move one day later"
                              className="w-6 h-6 inline-flex items-center justify-center rounded border border-transparent hover:border-[var(--line)] hover:bg-[var(--soft)] text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-30 disabled:pointer-events-none shrink-0 cursor-pointer"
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
    </section>
  );
};
