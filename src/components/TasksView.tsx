import React, { useMemo, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import type {
  IndexedLedger,
  PlanTrackId,
  QueueTrackId,
  ScheduleResult,
  TaskDef,
  TaskSlicesMap,
  WeekDayPlansMap,
} from '../core/types';
import { PLAN_TRACKS, TR, trackColor, UNI, UNI_DELIVERABLES } from '../core/programData';
import { DOW, dowOf, fh, fmtDay, hrs, weekNo, weekStart } from '../core/dates';
import { loggedHoursForTask, queueForTrack, resolveTask } from '../core/scheduler';
import { findPinnedDayForTask, type CrossWeekMovePlan } from '../core/weekBoard';
import { ReadoutGrid } from './Charts';
import { TaskRow } from './TaskRow';

interface TasksViewProps {
  filter: PlanTrackId;
  onFilterChange: (f: PlanTrackId) => void;
  idx: IndexedLedger;
  schedule: ScheduleResult;
  doneMap: Record<string, number>;
  priorMap: Record<string, number>;
  custom: TaskDef[];
  taskSlices: TaskSlicesMap;
  weekPlans: WeekDayPlansMap;
  onToggleDone: (id: string, done: boolean) => Promise<void>;
  onSaveTaskSlices: (taskId: string, weeks: Record<number, number>) => Promise<void>;
  onMoveTaskToDate: (params: {
    taskId: string;
    targetDay: string;
    sourceDay?: string;
    taskHours?: number;
  }) => Promise<CrossWeekMovePlan>;
  onAddCustomTask: (track: QueueTrackId, title: string, hours: number) => Promise<TaskDef | void>;
  onDeleteCustom: (id: string) => Promise<void>;
  notify: (msg: string) => void;
}

export const TasksView: React.FC<TasksViewProps> = ({
  filter,
  onFilterChange,
  idx,
  schedule,
  doneMap,
  priorMap,
  custom,
  taskSlices,
  weekPlans,
  onToggleDone,
  onSaveTaskSlices,
  onMoveTaskToDate,
  onAddCustomTask,
  onDeleteCustom,
  notify,
}) => {
  const [search, setSearch] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newHours, setNewHours] = useState('');
  const [addError, setAddError] = useState('');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  const allIds = useMemo(
    () =>
      filter === 'uni'
        ? [...UNI_DELIVERABLES.map((d) => d.id), ...UNI.map((u) => u[0])]
        : queueForTrack(filter, custom),
    [filter, custom],
  );

  const stats = useMemo(() => {
    let est = 0;
    let left = 0;
    let nd = 0;
    let totalCount = 0;
    allIds.forEach((id) => {
      const t = resolveTask(id, custom);
      if (!t || t.opt) return;
      totalCount++;
      est += t.h || 0;
      if (doneMap[id]) nd++;
      else left += Math.max((t.h || 0) - loggedHoursForTask(id, priorMap, idx.byTask), 0);
    });
    const totLogged = hrs(
      Object.keys(idx.byDay).reduce((s, d) => s + (idx.byDay[d]?.[filter] || 0), 0),
    );
    return { est, left, nd, totalCount, totLogged };
  }, [allIds, custom, doneMap, priorMap, idx, filter]);

  const query = search.trim().toLowerCase();

  const groups = useMemo(() => {
    const out: { name: string; ids: string[] }[] = [];
    const map: Record<string, { name: string; ids: string[] }> = {};
    allIds.forEach((id) => {
      const t = resolveTask(id, custom);
      if (!t) return;
      if (query) {
        const hay = `${t.t} ${t.grp} ${t.fa || ''} ${t.note || ''}`.toLowerCase();
        if (!hay.includes(query)) return;
      }
      const g = t.grp || 'Yours';
      if (!map[g]) {
        map[g] = { name: g, ids: [] };
        out.push(map[g]);
      }
      map[g].ids.push(id);
    });
    return out;
  }, [allIds, custom, query]);

  const firstOpenName = useMemo(() => {
    const found = groups.find((g) =>
      g.ids.some((id) => !doneMap[id] && !resolveTask(id, custom)?.opt),
    );
    return found?.name || groups[0]?.name || '';
  }, [groups, doneMap, custom]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (filter === 'uni') return;
    const title = newTitle.trim();
    const h = Number(newHours);
    if (!title) {
      setAddError('Enter a task title.');
      return;
    }
    if (!Number.isFinite(h) || h <= 0 || h > 500) {
      setAddError('Enter estimated hours between 0.5 and 500.');
      return;
    }
    setAddError('');
    setNewTitle('');
    setNewHours('');
    setOpenGroups((prev) => ({ ...prev, [`${filter}|Yours`]: true }));
    await onAddCustomTask(filter, title, h);
    notify(`Added "${title}" to ${TR[filter].name}.`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Track filter" className="flex flex-wrap gap-1.5">
          {PLAN_TRACKS.map((t) => {
            const active = t === filter;
            return (
              <button
                key={t}
                type="button"
                aria-pressed={active}
                onClick={() => onFilterChange(t)}
                className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[var(--ink)] text-[var(--panel)] border-[var(--ink)]'
                    : 'bg-[var(--panel)] text-[var(--muted)] border-[var(--line)] hover:text-[var(--ink)]'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-[2px] shrink-0"
                  style={{ backgroundColor: trackColor(t) }}
                  aria-hidden="true"
                />
                {TR[t].name}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-60">
          <Search
            className="w-4 h-4 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter tasks…"
            aria-label="Filter tasks in track"
            className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-md border border-[var(--line)] bg-[var(--panel)] text-sm text-[var(--ink)]"
          />
        </div>
      </div>

      <ReadoutGrid
        items={[
          {
            label: 'Tasks done',
            value:
              filter === 'uni' && stats.est === 0 ? (
                'By course'
              ) : (
                <>
                  {stats.nd}{' '}
                  <span className="text-sm font-normal text-[var(--muted)]">/ {stats.totalCount}</span>
                </>
              ),
            sub: TR[filter].long,
          },
          {
            label: 'Whole track',
            value: stats.est ? fh(stats.est) : 'By week',
            sub: stats.est ? 'Planned hours across tasks' : 'Hours are set per week',
          },
          {
            label: 'Still to do',
            value: stats.est ? fh(stats.left) : 'By week',
            sub: stats.est ? 'Hours remaining on open tasks' : '',
          },
          {
            label: 'Logged here',
            value: fh(stats.totLogged),
            sub: 'Total logged on this track',
          },
        ]}
      />

      {filter !== 'uni' && (
        <section className="rounded-lg border border-[var(--line)] bg-[var(--panel)] p-4">
          <h2 className="font-display text-base font-semibold m-0">Add custom task</h2>
          <p className="text-xs text-[var(--muted)] mt-0.5 mb-3">
            Inserted at the front of the {TR[filter].name} queue so the scheduler picks it up next.
          </p>
          <form onSubmit={handleAdd} className="space-y-2" noValidate>
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_104px_auto] gap-2">
              <input
                type="text"
                maxLength={160}
                placeholder="Task title"
                value={newTitle}
                onChange={(e) => {
                  setNewTitle(e.target.value);
                  if (addError) setAddError('');
                }}
                aria-label="New task title"
                className="min-h-[42px] px-3 py-2 rounded-md border border-[var(--line)] bg-[var(--bg)] text-sm text-[var(--ink)]"
              />
              <input
                type="number"
                min={0.5}
                max={500}
                step={0.5}
                placeholder="Hours"
                value={newHours}
                onChange={(e) => {
                  setNewHours(e.target.value);
                  if (addError) setAddError('');
                }}
                aria-label="Estimated hours"
                className="min-h-[42px] px-3 py-2 rounded-md border border-[var(--line)] bg-[var(--bg)] text-sm font-mono-num text-[var(--ink)]"
              />
              <button
                type="submit"
                className="min-h-[42px] px-4 py-2 rounded-md bg-[var(--accent)] text-[var(--panel)] text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Add task
              </button>
            </div>
            {addError && (
              <p role="alert" className="text-xs font-medium text-[var(--bad)] m-0">
                {addError}
              </p>
            )}
          </form>
        </section>
      )}

      {groups.length === 0 ? (
        <section className="rounded-lg border border-[var(--line)] bg-[var(--panel)] p-6 text-center text-sm text-[var(--muted)]">
          <strong className="block font-display text-[var(--ink)] mb-1">No matching tasks</strong>
          Try clearing the search query or switching to another track.
        </section>
      ) : (
        <div className="space-y-3">
          {groups.map((g) => {
            const gd = g.ids.filter((id) => doneMap[id]).length;
            const ge = g.ids.reduce((s, id) => s + (resolveTask(id, custom)?.h || 0), 0);
            const gl = g.ids.reduce((s, id) => s + loggedHoursForTask(id, priorMap, idx.byTask), 0);
            const key = `${filter}|${g.name}`;
            const isOpen =
              query.length > 0
                ? true
                : openGroups[key] != null
                  ? openGroups[key]
                  : g.name === firstOpenName || filter === 'uni' || groups.length < 3;

            return (
              <section
                key={key}
                className="rounded-lg border border-[var(--line)] bg-[var(--panel)] overflow-hidden"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenGroups((prev) => ({ ...prev, [key]: !isOpen }))}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[var(--soft)] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <ChevronDown
                      className={`w-4 h-4 text-[var(--muted)] shrink-0 transition-transform ${
                        isOpen ? 'rotate-0' : '-rotate-90'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="font-display text-sm sm:text-base font-semibold text-[var(--ink)] truncate">
                      {g.name}
                    </span>
                  </span>
                  <span className="text-xs font-mono-num text-[var(--muted)] whitespace-nowrap shrink-0">
                    {filter === 'uni' && ge === 0
                      ? `${fh(gl)} logged`
                      : `${gd}/${g.ids.length} done · ${fh(gl)} of ${fh(ge)}`}
                  </span>
                </button>

                {isOpen && (
                  <div className="px-4 pb-2 border-t border-[var(--line)]">
                    <ul className="list-none m-0 p-0">
                      {g.ids.map((id) => {
                        const t = resolveTask(id, custom);
                        if (!t) return null;
                        let whenLabel = '';
                        if (filter !== 'uni' && !doneMap[id]) {
                          if (t.opt) whenLabel = 'optional, not in plan';
                          else if (schedule.first[id] != null) {
                            whenLabel =
                              schedule.first[id] === schedule.fin[id]
                                ? `planned: week ${schedule.first[id]} (${fmtDay(weekStart(schedule.first[id]))})`
                                : `planned: weeks ${schedule.first[id]} to ${schedule.fin[id] || 'later'} (from ${fmtDay(weekStart(schedule.first[id]))})`;
                          } else {
                            whenLabel = 'later than the plan reaches';
                          }
                        }
                        return (
                          <TaskRow
                            key={id}
                            task={t}
                            done={Boolean(doneMap[id])}
                            loggedHours={loggedHoursForTask(id, priorMap, idx.byTask)}
                            whenLabel={whenLabel}
                            pinnedDay={findPinnedDayForTask(weekPlans, id)}
                            slices={taskSlices[id]}
                            onMoveToDate={async (taskId, targetDay) => {
                              setOpenGroups((prev) => ({ ...prev, [key]: true }));
                              const plan = await onMoveTaskToDate({
                                taskId,
                                targetDay,
                                taskHours: t.h,
                              });
                              if (plan.changed) {
                                notify(
                                  `Moved "${t.t}" to ${DOW[dowOf(targetDay)]} ${fmtDay(targetDay)} (Week ${weekNo(targetDay)}).`,
                                );
                              }
                            }}
                            onSaveSlices={async (taskId, weeks) => {
                              setOpenGroups((prev) => ({ ...prev, [key]: true }));
                              await onSaveTaskSlices(taskId, weeks);
                              const count = Object.keys(weeks).length;
                              notify(
                                count > 0
                                  ? `Sliced "${t.t}" across ${count} ${count === 1 ? 'week' : 'weeks'}.`
                                  : `Cleared week slices for "${t.t}".`,
                              );
                            }}
                            onToggleDone={(taskId, nextDone) => {
                              setOpenGroups((prev) => ({ ...prev, [key]: true }));
                              return onToggleDone(taskId, nextDone);
                            }}
                            onDeleteCustom={onDeleteCustom}
                          />
                        );
                      })}
                    </ul>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
