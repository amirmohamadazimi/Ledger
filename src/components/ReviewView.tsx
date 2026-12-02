import React, { useEffect, useState } from 'react';
import { Copy, Save } from 'lucide-react';
import type {
  IndexedLedger,
  LedgerSettings,
  WeekBudgetOverride,
  WeekReviewEntry,
} from '../core/types';
import { PLAN_TRACKS, TR } from '../core/programData';
import { addDays, fh, fmtRange, hrs, weekStart } from '../core/dates';
import { budgetOf, queryRange } from '../core/scheduler';
import { PvaRows } from './Charts';

interface ReviewViewProps {
  week: number;
  idx: IndexedLedger;
  settings: LedgerSettings;
  budgets: Record<string, WeekBudgetOverride>;
  reviews: Record<string, WeekReviewEntry>;
  onSaveReview: (
    weekStartDay: string,
    fields: { done: string; slipped: string; mistakes: string; recs: string },
  ) => Promise<void>;
  notify: (msg: string) => void;
}

export const ReviewView: React.FC<ReviewViewProps> = ({
  week,
  idx,
  settings,
  budgets,
  reviews,
  onSaveReview,
  notify,
}) => {
  const ws = weekStart(week);
  const existing = reviews[ws];
  const [done, setDone] = useState(existing?.done || '');
  const [slipped, setSlipped] = useState(existing?.slipped || '');
  const [mistakes, setMistakes] = useState(existing?.mistakes || '');
  const [recs, setRecs] = useState(existing?.recs || '');
  const [saving, setSaving] = useState(false);

  // Sync local form state when switching weeks or receiving remote sync updates
  useEffect(() => {
    setDone(existing?.done || '');
    setSlipped(existing?.slipped || '');
    setMistakes(existing?.mistakes || '');
    setRecs(existing?.recs || '');
  }, [ws, existing?.updated]);

  const rg = queryRange(idx, ws, addDays(ws, 7));
  const b = budgetOf(week, settings, budgets);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveReview(ws, { done, slipped, mistakes, recs });
      notify(`Saved week ${week} review.`);
    } finally {
      setSaving(false);
    }
  };

  const handleCopyMarkdown = async () => {
    const lines = [
      `# Weekly Review — Week ${week} (${fmtRange(ws, addDays(ws, 6))})`,
      '',
      '## Hours by track (logged / planned)',
      ...PLAN_TRACKS.map(
        (t) => `- ${TR[t].name}: ${fh(hrs(rg.byTrack[t] || 0))} / ${fh(b[t] || 0)}`,
      ),
      '',
      `## What got done\n${done || '—'}`,
      '',
      `## What slipped\n${slipped || '—'}`,
      '',
      `## One change for next week\n${mistakes || '—'}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      notify('Copied weekly summary to clipboard.');
    } catch {
      notify('Clipboard unavailable in this browser.');
    }
  };

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-[var(--line)] bg-[var(--panel)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
          <h2 className="font-display text-base font-semibold m-0">The week in numbers</h2>
          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 rounded-md text-xs font-medium bg-[var(--accent-soft)] text-[var(--accent)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            Copy week summary
          </button>
        </div>
        <p className="text-xs text-[var(--muted)] mt-0.5 mb-3">
          Planned and done by track for week {week} ({fmtRange(ws, addDays(ws, 6))}).
        </p>
        <PvaRows actSec={rg.byTrack} budHours={b} />
      </section>

      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-7 rounded-lg border border-[var(--line)] bg-[var(--panel)] p-4 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold m-0">Friday reflection</h2>
            <p className="text-xs text-[var(--muted)] mt-0.5 mb-0">
              Three short answers every Friday to keep the schedule honest across devices.
            </p>
          </div>

          <label className="block space-y-1.5">
            <span className="block text-xs font-semibold text-[var(--ink)]">
              What got done{' '}
              <span className="font-normal text-[var(--muted)]">— Finished tasks, small wins</span>
            </span>
            <textarea
              value={done}
              onChange={(e) => setDone(e.target.value)}
              maxLength={4000}
              rows={3}
              className="w-full px-3 py-2 rounded-md border border-[var(--line)] bg-[var(--bg)] text-sm text-[var(--ink)] resize-y"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="block text-xs font-semibold text-[var(--ink)]">
              What slipped{' '}
              <span className="font-normal text-[var(--muted)]">— And why, in one line</span>
            </span>
            <textarea
              value={slipped}
              onChange={(e) => setSlipped(e.target.value)}
              maxLength={4000}
              rows={3}
              className="w-full px-3 py-2 rounded-md border border-[var(--line)] bg-[var(--bg)] text-sm text-[var(--ink)] resize-y"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="block text-xs font-semibold text-[var(--ink)]">
              What to change next week{' '}
              <span className="font-normal text-[var(--muted)]">— One thing only</span>
            </span>
            <textarea
              value={mistakes}
              onChange={(e) => setMistakes(e.target.value)}
              maxLength={4000}
              rows={3}
              className="w-full px-3 py-2 rounded-md border border-[var(--line)] bg-[var(--bg)] text-sm text-[var(--ink)] resize-y"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs text-[var(--muted)] font-mono-num">
              {existing?.updated ? `Saved ${new Date(existing.updated).toLocaleString()}` : 'Not saved yet'}
            </span>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-md bg-[var(--accent)] text-[var(--panel)] text-sm font-semibold disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              {saving ? 'Saving…' : 'Save notes'}
            </button>
          </div>
        </section>

        <section className="lg:col-span-5 rounded-lg border border-[var(--line)] bg-[var(--panel)] p-4 space-y-3">
          <div>
            <h2 className="font-display text-base font-semibold m-0">Adjustments &amp; action list</h2>
            <p className="text-xs text-[var(--muted)] mt-0.5 mb-0">
              Keep concrete bullet points or advisor recommendations for this week (one per line).
            </p>
          </div>

          <textarea
            aria-label="Adjustments and action list"
            value={recs}
            onChange={(e) => setRecs(e.target.value)}
            maxLength={4000}
            rows={7}
            placeholder="e.g. Protect Sunday morning for 3h Quant block&#10;Send 1-page SCF data dictionary before Wednesday"
            className="w-full px-3 py-2 rounded-md border border-[var(--line)] bg-[var(--bg)] text-sm text-[var(--ink)] resize-y"
          />
        </section>
      </form>
    </div>
  );
};
