import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Plus } from 'lucide-react';
import type { IndexedLedger, ScheduleResult, TaskDef, TrackId } from '../core/types';
import { TR, TRACKS, trackColor } from '../core/programData';
import { DOW, dowOf, fh, fmtDay, hrs, sumObj, today } from '../core/dates';
import {
  computeManualStartMs,
  createSessionFromInput,
  parseManualDurationMinutes,
  taskOptionsForTrack,
} from '../core/scheduler';

interface ManualFocusLogProps {
  day: string;
  idx: IndexedLedger;
  schedule: ScheduleResult;
  doneMap: Record<string, number>;
  custom: TaskDef[];
  onAddSession: (sess: ReturnType<typeof createSessionFromInput>) => Promise<void>;
  notify: (msg: string) => void;
}

export const ManualFocusLog: React.FC<ManualFocusLogProps> = ({
  day,
  idx,
  schedule,
  doneMap,
  custom,
  onAddSession,
  notify,
}) => {
  const [entryDay, setEntryDay] = useState<string>(day);
  const [track, setTrack] = useState<TrackId>('quant');
  const [taskId, setTaskId] = useState<string>('');
  const [hoursInput, setHoursInput] = useState<string>('');
  const [minutesInput, setMinutesInput] = useState<string>('');
  const [startTime, setStartTime] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [formError, setFormError] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);

  // Keep date input synced when the user steps days from the top bar
  useEffect(() => {
    setEntryDay(day);
  }, [day]);

  const taskOptions = useMemo(
    () => taskOptionsForTrack(track, schedule, doneMap, custom, taskId),
    [track, schedule, doneMap, custom, taskId],
  );

  const dayStudyHours = hrs(sumObj(idx.byDay[entryDay] || {}));
  const dayRelaxMin = Math.round((idx.relaxByDay[entryDay] || 0) / 60);
  const isValidDate = /^\d{4}-\d{2}-\d{2}$/.test(entryDay);
  const entryDateLabel = isValidDate ? `${DOW[dowOf(entryDay)]} ${fmtDay(entryDay)}` : entryDay;

  const commitSession = async (totalMinutes: number, forceRelax = false) => {
    if (!isValidDate) {
      setFormError('Choose a valid date.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const useTrack: TrackId = forceRelax ? 'relax' : track;
      const startMs = computeManualStartMs({
        day: entryDay,
        startTimeHHMM: startTime,
        totalMinutes,
        refToday: today(),
      });

      const sess = createSessionFromInput({
        startMs,
        minutes: totalMinutes,
        track: useTrack,
        task: useTrack === 'relax' ? '' : taskId,
        note: note.trim() || (useTrack === 'relax' ? 'Relaxing break' : ''),
        src: 'typed',
        type: useTrack === 'relax' ? 'rest' : 'work',
      });

      await onAddSession(sess);
      setHoursInput('');
      setMinutesInput('');
      setStartTime('');
      setNote('');
      notify(`Logged ${fh(totalMinutes / 60)} to ${TR[useTrack].name} on ${entryDateLabel}.`);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { totalMinutes, error } = parseManualDurationMinutes(hoursInput, minutesInput);
    if (error) {
      setFormError(error);
      return;
    }
    await commitSession(totalMinutes, track === 'relax');
  };

  return (
    <section
      aria-label="Log focus time by hand"
      className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3.5">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold m-0 text-[var(--ink)] flex items-center gap-2">
            <Clock className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
            Log focus time by hand
          </h2>
          <p className="text-xs text-[var(--muted)] mt-0.5 mb-0">
            Record offline reading, library blocks, or past sessions. Study days run until 03:00 AM (00:00–02:59 counts toward the selected day).
          </p>
        </div>

        <div className="text-xs font-mono-num text-[var(--muted)] shrink-0">
          <span className="text-[var(--ink)] font-semibold">{fh(dayStudyHours)}</span> on {entryDateLabel}
          {dayRelaxMin > 0 && <span> · {dayRelaxMin}m relax</span>}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3" noValidate>
        {/* Row 1: Date, Track, Task */}
        <div className="grid grid-cols-1 sm:grid-cols-[148px_144px_minmax(0,1fr)] gap-2.5">
          <div>
            <label
              htmlFor="manual-log-date"
              className="block text-[11px] font-medium text-[var(--muted)] mb-1"
            >
              Date
            </label>
            <input
              id="manual-log-date"
              type="date"
              value={entryDay}
              onChange={(e) => {
                setEntryDay(e.target.value);
                if (formError) setFormError('');
              }}
              className="w-full min-w-0 min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-sm font-mono-num text-[var(--ink)]"
            />
          </div>

          <div>
            <label
              htmlFor="manual-log-track"
              className="block text-[11px] font-medium text-[var(--muted)] mb-1"
            >
              Track
            </label>
            <div className="relative flex items-center">
              <span
                className="w-2.5 h-2.5 rounded-[2px] absolute left-2.5 pointer-events-none"
                style={{ backgroundColor: trackColor(track) }}
                aria-hidden="true"
              />
              <select
                id="manual-log-track"
                value={track}
                onChange={(e) => {
                  setTrack(e.target.value as TrackId);
                  setTaskId('');
                }}
                className="w-full min-w-0 min-h-[40px] pl-7 pr-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-sm text-[var(--ink)]"
              >
                {TRACKS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="manual-log-task"
              className="block text-[11px] font-medium text-[var(--muted)] mb-1"
            >
              Task (optional)
            </label>
            <select
              id="manual-log-task"
              value={taskId}
              disabled={track === 'relax'}
              onChange={(e) => setTaskId(e.target.value)}
              className="w-full min-w-0 min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-sm text-[var(--ink)] truncate disabled:opacity-50"
            >
              <option value="">{track === 'relax' ? 'Relaxing break' : 'Track only (no specific task)'}</option>
              {taskOptions.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.t}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Row 2: Hours, Minutes, Start time, Note */}
        <div className="grid grid-cols-2 sm:grid-cols-[96px_104px_124px_minmax(0,1fr)] gap-2.5">
          <div>
            <label
              htmlFor="manual-log-hours"
              className="block text-[11px] font-medium text-[var(--muted)] mb-1"
            >
              Hours
            </label>
            <input
              id="manual-log-hours"
              type="number"
              min={0}
              max={10}
              step={1}
              inputMode="numeric"
              placeholder="0"
              value={hoursInput}
              onChange={(e) => {
                setHoursInput(e.target.value);
                if (formError) setFormError('');
              }}
              className="w-full min-w-0 min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-sm font-mono-num text-[var(--ink)]"
            />
          </div>

          <div>
            <label
              htmlFor="manual-log-minutes"
              className="block text-[11px] font-medium text-[var(--muted)] mb-1"
            >
              Minutes
            </label>
            <input
              id="manual-log-minutes"
              type="number"
              min={0}
              max={600}
              step={1}
              inputMode="numeric"
              placeholder="50"
              value={minutesInput}
              onChange={(e) => {
                setMinutesInput(e.target.value);
                if (formError) setFormError('');
              }}
              className="w-full min-w-0 min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-sm font-mono-num text-[var(--ink)]"
            />
          </div>

          <div className="col-span-2 sm:col-span-1">
            <label
              htmlFor="manual-log-start"
              className="block text-[11px] font-medium text-[var(--muted)] mb-1"
            >
              Start time (opt)
            </label>
            <input
              id="manual-log-start"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full min-w-0 min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-sm font-mono-num text-[var(--ink)]"
            />
          </div>

          <div className="col-span-2 sm:col-span-1">
            <label
              htmlFor="manual-log-note"
              className="block text-[11px] font-medium text-[var(--muted)] mb-1"
            >
              Note (optional)
            </label>
            <input
              id="manual-log-note"
              type="text"
              maxLength={300}
              placeholder="e.g. Library study, chapter 5 exercises"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full min-w-0 min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-sm text-[var(--ink)]"
            />
          </div>
        </div>

        {formError && (
          <p role="alert" className="text-xs font-medium text-[var(--bad)] m-0">
            {formError}
          </p>
        )}

        {/* Row 3: Quick 1-tap buttons + primary submit */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-[var(--muted)] mr-0.5">Quick add:</span>
            {[
              { label: '+25m', min: 25 },
              { label: '+50m', min: 50 },
              { label: '+90m', min: 90 },
              { label: '+2h', min: 120 },
            ].map((preset) => (
              <button
                key={preset.min}
                type="button"
                disabled={saving}
                onClick={() => commitSession(preset.min, track === 'relax')}
                className="min-h-[34px] px-2.5 rounded-md border border-[var(--line)] bg-[var(--soft)] text-xs font-mono-num font-medium text-[var(--ink)] hover:border-[var(--accent)] transition-colors cursor-pointer disabled:opacity-50"
              >
                {preset.label}
              </button>
            ))}
            <button
              type="button"
              disabled={saving}
              onClick={() => commitSession(10, true)}
              className="min-h-[34px] px-2.5 rounded-md border border-[var(--relax)]/40 bg-[var(--relax-soft)] text-xs font-mono-num text-[var(--relax)] font-medium hover:border-[var(--relax)] transition-colors cursor-pointer disabled:opacity-50"
            >
              +10m Relax
            </button>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-lg bg-[var(--accent)] text-[var(--panel)] text-xs font-semibold hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            {saving ? 'Logging…' : 'Log focus time'}
          </button>
        </div>
      </form>
    </section>
  );
};
