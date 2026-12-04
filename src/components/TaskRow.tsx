import React, { useState } from 'react';
import { Calendar, ExternalLink, Plus, Scissors, Trash2, X } from 'lucide-react';
import type { TaskDef } from '../core/types';
import { addDays, curWeek, DOW, dowOf, fh, fmtDay, fmtJ, isValidDayString, today, weekNo } from '../core/dates';

interface TaskRowProps {
  task: TaskDef;
  done: boolean;
  loggedHours: number;
  planThisWeek?: number;
  didThisWeek?: number;
  whenLabel?: string;
  pinnedDay?: string | null;
  isSlicedThisWeek?: boolean;
  slices?: Record<number, number>;
  onSaveSlices?: (taskId: string, weeks: Record<number, number>) => Promise<void>;
  onMoveToDate?: (taskId: string, targetDay: string) => Promise<void>;
  onToggleDone?: (id: string, next: boolean) => void;
  onDeleteCustom?: (id: string) => void;
}

interface DraftSliceRow {
  week: string;
  hours: string;
}

export const TaskRow: React.FC<TaskRowProps> = ({
  task,
  done,
  loggedHours,
  planThisWeek,
  didThisWeek,
  whenLabel,
  pinnedDay,
  isSlicedThisWeek,
  slices,
  onSaveSlices,
  onMoveToDate,
  onToggleDone,
  onDeleteCustom,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editingSlices, setEditingSlices] = useState(false);
  const [editingDate, setEditingDate] = useState(false);
  const [draftDate, setDraftDate] = useState('');
  const [dateError, setDateError] = useState('');
  const [draftRows, setDraftRows] = useState<DraftSliceRow[]>([]);
  const [sliceError, setSliceError] = useState('');

  const est = task.h || 0;
  const remaining = Math.max(0.5, Number((est - loggedHours).toFixed(2)) || est || 1);
  const over = est > 0 && loggedHours > est * 1.15;
  const showCheckbox = task.track !== 'uni' && Boolean(onToggleDone);
  const canSlice = task.track !== 'uni' && !done && !task.opt && Boolean(onSaveSlices);
  const canMoveDate = !done && !task.opt && Boolean(onMoveToDate);

  const openDateEditor = () => {
    setDateError('');
    setDraftDate(pinnedDay && isValidDayString(pinnedDay) ? pinnedDay : today());
    setEditingSlices(false);
    setEditingDate(true);
  };

  const handleSaveDate = async () => {
    if (!onMoveToDate) return;
    if (!isValidDayString(draftDate)) {
      setDateError('Choose a valid calendar date.');
      return;
    }
    setDateError('');
    await onMoveToDate(task.id, draftDate);
    setEditingDate(false);
  };

  const sliceEntries = slices
    ? Object.entries(slices)
        .map(([w, h]) => ({ week: Number(w), hours: Number(h) }))
        .filter((x) => x.week >= 1 && x.hours > 0)
        .sort((a, b) => a.week - b.week)
    : [];

  const openSliceEditor = () => {
    setSliceError('');
    if (sliceEntries.length > 0) {
      setDraftRows(sliceEntries.map((s) => ({ week: String(s.week), hours: String(s.hours) })));
    } else {
      const w0 = Math.max(1, curWeek());
      const half = Math.max(0.5, Math.round((remaining / 2) * 4) / 4);
      const second = Math.max(0.5, Math.round((remaining - half) * 4) / 4);
      setDraftRows([
        { week: String(w0), hours: String(half) },
        { week: String(w0 + 1), hours: String(second) },
      ]);
    }
    setEditingSlices(true);
  };

  const applyQuickSplit = (count: number) => {
    setSliceError('');
    const w0 = Math.max(1, curWeek());
    const each = Math.max(0.5, Math.round((remaining / count) * 4) / 4);
    const rows: DraftSliceRow[] = [];
    for (let i = 0; i < count; i++) {
      rows.push({ week: String(w0 + i), hours: String(each) });
    }
    setDraftRows(rows);
  };

  const handleSaveSlices = async () => {
    if (!onSaveSlices) return;
    const next: Record<number, number> = {};
    for (const r of draftRows) {
      const w = Math.floor(Number(r.week));
      const h = Number(r.hours);
      if (!Number.isInteger(w) || w < 1 || w > 160) {
        setSliceError('Week numbers must be between 1 and 160.');
        return;
      }
      if (!Number.isFinite(h) || h <= 0 || h > 100) {
        setSliceError('Slice hours must be between 0.25 and 100.');
        return;
      }
      next[w] = (next[w] || 0) + Math.round(h * 4) / 4;
    }
    setSliceError('');
    await onSaveSlices(task.id, next);
    setEditingSlices(false);
  };

  const handleClearSlices = async () => {
    if (!onSaveSlices) return;
    await onSaveSlices(task.id, {});
    setEditingSlices(false);
  };

  const metaParts: React.ReactNode[] = [];
  if (planThisWeek && planThisWeek > 0) {
    metaParts.push(
      <span key="plan">
        {fh(planThisWeek)} {isSlicedThisWeek ? 'sliced this week' : 'planned this week'}
      </span>,
    );
  }
  if (didThisWeek && didThisWeek > 0) {
    metaParts.push(<span key="did">{fh(didThisWeek)} done this week</span>);
  }
  if (est && done && !loggedHours) {
    metaParts.push(<span key="est">{fh(est)} planned</span>);
  } else if (est) {
    metaParts.push(
      <span
        key="tot"
        className={over ? 'text-[var(--warn)] font-medium' : undefined}
      >
        {fh(loggedHours)} of {fh(est)} total{over ? ' (over estimate)' : ''}
      </span>,
    );
  } else if (loggedHours > 0) {
    metaParts.push(<span key="tot">{fh(loggedHours)} total</span>);
  }
  if (pinnedDay && isValidDayString(pinnedDay)) {
    metaParts.push(
      <span key="pinned" className="text-[var(--accent)] font-medium">
        Scheduled: {DOW[dowOf(pinnedDay)]} {fmtDay(pinnedDay)} (W{weekNo(pinnedDay)})
      </span>,
    );
  }
  if (sliceEntries.length > 0) {
    metaParts.push(
      <span key="slices" className="text-[var(--accent)] font-medium">
        Sliced: {sliceEntries.map((s) => `W${s.week} ${fh(s.hours)}`).join(' · ')}
      </span>,
    );
  }
  if (task.fa) {
    metaParts.push(
      <span key="fa" className="fa-rtl text-[var(--muted)]">
        {task.fa}
      </span>,
    );
  }
  if (task.note) {
    metaParts.push(<span key="note">{task.note}</span>);
  }
  if (whenLabel) {
    metaParts.push(<span key="when">{whenLabel}</span>);
  }
  if (task.custom) {
    metaParts.push(
      <span key="custom" className="text-[var(--accent)] font-medium">
        Custom
      </span>,
    );
  }

  return (
    <li className="py-2.5 border-t border-[var(--line)] first:border-t-0 min-w-0">
      <div className="flex items-start gap-3 min-w-0">
        {showCheckbox && (
          <label className="flex items-center justify-center min-w-[24px] min-h-[24px] pt-0.5 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={done}
              onChange={(e) => onToggleDone?.(task.id, e.target.checked)}
              aria-label={`Mark done: ${task.t}`}
              className="w-[18px] h-[18px] accent-[var(--accent)] cursor-pointer rounded"
            />
          </label>
        )}

        <div className="flex-1 min-w-0">
          <div
            className={`text-sm font-medium leading-snug break-words ${
              done ? 'line-through text-[var(--muted)]' : 'text-[var(--ink)]'
            }`}
          >
            {task.link ? (
              <a
                href={task.link}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--accent)] hover:underline inline-flex items-center gap-1"
              >
                <span>{task.t}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
              </a>
            ) : (
              task.t
            )}
          </div>

          {metaParts.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-xs text-[var(--muted)] font-mono-num">
              {metaParts.map((part, idx) => (
                <React.Fragment key={idx}>
                  {idx > 0 && <span aria-hidden="true">·</span>}
                  {part}
                </React.Fragment>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {canMoveDate && (
            <button
              type="button"
              onClick={() => (editingDate ? setEditingDate(false) : openDateEditor())}
              aria-expanded={editingDate}
              aria-label={`Move ${task.t} to any date`}
              className={`inline-flex items-center gap-1 min-h-[32px] px-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                editingDate || Boolean(pinnedDay)
                  ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--soft)]'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Move date</span>
            </button>
          )}

          {canSlice && (
            <button
              type="button"
              onClick={() => {
                setEditingDate(false);
                if (editingSlices) setEditingSlices(false);
                else openSliceEditor();
              }}
              aria-expanded={editingSlices}
              aria-label={`Slice hours across weeks for ${task.t}`}
              className={`inline-flex items-center gap-1 min-h-[32px] px-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                editingSlices || sliceEntries.length > 0
                  ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--soft)]'
              }`}
            >
              <Scissors className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{sliceEntries.length > 0 ? 'Edit slice' : 'Slice'}</span>
            </button>
          )}

          {task.custom && onDeleteCustom && (
            <button
              type="button"
              onClick={() => {
                if (!confirmDelete) {
                  setConfirmDelete(true);
                  setTimeout(() => setConfirmDelete(false), 3500);
                  return;
                }
                onDeleteCustom(task.id);
              }}
              aria-label={confirmDelete ? `Confirm delete ${task.t}` : `Delete ${task.t}`}
              className={`shrink-0 min-h-[32px] px-2 rounded text-xs font-medium transition-colors cursor-pointer ${
                confirmDelete
                  ? 'text-[var(--bad)] bg-[color-mix(in_srgb,var(--bad)_12%,transparent)]'
                  : 'text-[var(--faint)] hover:text-[var(--bad)]'
              }`}
            >
              {confirmDelete ? 'Delete?' : <Trash2 className="w-4 h-4" aria-hidden="true" />}
            </button>
          )}
        </div>
      </div>

      {/* Inline Move to Any Date Picker */}
      {editingDate && canMoveDate && (
        <div className="mt-2.5 ml-0 sm:ml-9 p-3 rounded-lg border border-[var(--line)] bg-[var(--bg)] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--ink)]">
              Move task to any date
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { label: 'Today', day: today() },
                { label: 'Tomorrow', day: addDays(today(), 1) },
                { label: '+1 week', day: addDays(today(), 7) },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => {
                    setDraftDate(opt.day);
                    setDateError('');
                  }}
                  className="px-2 py-1 rounded border border-[var(--line)] bg-[var(--panel)] text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={draftDate}
              onChange={(e) => {
                setDraftDate(e.target.value);
                setDateError('');
              }}
              aria-label={`Target date for ${task.t}`}
              className="min-h-[36px] px-2.5 rounded-md border border-[var(--line)] bg-[var(--panel)] font-mono-num text-xs text-[var(--ink)]"
            />
            {isValidDayString(draftDate) && (
              <span className="text-xs font-mono-num text-[var(--muted)]">
                {DOW[dowOf(draftDate)]} {fmtDay(draftDate)} · {fmtJ(draftDate)} · W{weekNo(draftDate)}
              </span>
            )}
          </div>

          {dateError && (
            <p role="alert" className="text-xs font-medium text-[var(--bad)] m-0">
              {dateError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingDate(false)}
              className="min-h-[32px] px-3 rounded-md border border-[var(--line)] bg-[var(--panel)] text-xs font-medium text-[var(--ink)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveDate}
              className="min-h-[32px] px-3.5 rounded-md bg-[var(--accent)] text-[var(--panel)] text-xs font-semibold cursor-pointer"
            >
              Move to date
            </button>
          </div>
        </div>
      )}

      {/* Inline Cross-Week Hour Slicer */}
      {editingSlices && canSlice && (
        <div className="mt-2.5 ml-0 sm:ml-9 p-3 rounded-lg border border-[var(--line)] bg-[var(--bg)] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--ink)]">
              Slice across weeks <span className="font-mono-num font-normal text-[var(--muted)]">({fh(remaining)} left)</span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyQuickSplit(2)}
                className="px-2 py-1 rounded border border-[var(--line)] bg-[var(--panel)] text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
              >
                Split 2w
              </button>
              <button
                type="button"
                onClick={() => applyQuickSplit(3)}
                className="px-2 py-1 rounded border border-[var(--line)] bg-[var(--panel)] text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
              >
                Split 3w
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            {draftRows.map((row, i) => (
              <div key={i} className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)]">
                  <span>Week</span>
                  <input
                    type="number"
                    min={1}
                    max={160}
                    value={row.week}
                    onChange={(e) => {
                      const next = [...draftRows];
                      next[i] = { ...next[i], week: e.target.value };
                      setDraftRows(next);
                    }}
                    aria-label={`Slice ${i + 1} week number`}
                    className="w-20 min-h-[34px] px-2 rounded-md border border-[var(--line)] bg-[var(--panel)] font-mono-num text-xs text-[var(--ink)]"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)]">
                  <span>Hours</span>
                  <input
                    type="number"
                    min={0.25}
                    max={100}
                    step={0.25}
                    value={row.hours}
                    onChange={(e) => {
                      const next = [...draftRows];
                      next[i] = { ...next[i], hours: e.target.value };
                      setDraftRows(next);
                    }}
                    aria-label={`Slice ${i + 1} hours`}
                    className="w-20 min-h-[34px] px-2 rounded-md border border-[var(--line)] bg-[var(--panel)] font-mono-num text-xs text-[var(--ink)]"
                  />
                </label>
                {draftRows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setDraftRows(draftRows.filter((_, idx) => idx !== i))}
                    aria-label={`Remove slice ${i + 1}`}
                    className="min-w-[30px] min-h-[30px] inline-flex items-center justify-center rounded text-[var(--muted)] hover:text-[var(--bad)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {sliceError && (
            <p role="alert" className="text-xs font-medium text-[var(--bad)] m-0">
              {sliceError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                const lastW = Number(draftRows[draftRows.length - 1]?.week) || Math.max(1, curWeek());
                setDraftRows([...draftRows, { week: String(lastW + 1), hours: '1' }]);
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add week
            </button>

            <div className="flex items-center gap-2">
              {sliceEntries.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearSlices}
                  className="min-h-[34px] px-2.5 rounded-md text-xs text-[var(--muted)] hover:text-[var(--bad)] cursor-pointer"
                >
                  Clear slices
                </button>
              )}
              <button
                type="button"
                onClick={() => setEditingSlices(false)}
                className="min-h-[34px] px-3 rounded-md border border-[var(--line)] bg-[var(--panel)] text-xs font-medium text-[var(--ink)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveSlices}
                className="min-h-[34px] px-3.5 rounded-md bg-[var(--accent)] text-[var(--panel)] text-xs font-semibold cursor-pointer"
              >
                Save slices
              </button>
            </div>
          </div>
        </div>
      )}
    </li>
  );
};
