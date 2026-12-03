import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileUp,
  ListChecks,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type {
  GamificationSummary,
  IndexedLedger,
  LedgerSettings,
  QueueTrackId,
  ScheduleResult,
  TaskDef,
  WeekBudgetOverride,
} from '../core/types';
import { QUEUE_TRACKS, TASKS, TR, trackColor } from '../core/programData';
import { fh, fmtDay } from '../core/dates';
import {
  buildGeminiPlanPrompt,
  buildSamplePlanJson,
  MAX_IMPORT_FILE_BYTES,
  parseGeminiPlanText,
  type ParsedPlanTask,
  type PlanImportFormat,
} from '../core/planImport';

interface PlanDigestImportProps {
  weekNumber: number;
  idx: IndexedLedger;
  settings: LedgerSettings;
  budgets: Record<string, WeekBudgetOverride>;
  custom: TaskDef[];
  doneMap: Record<string, number>;
  gamification: GamificationSummary;
  schedule: ScheduleResult;
  hasGoogleTasks: boolean;
  onConnectGoogle: () => Promise<void>;
  onCommitImport: (params: {
    tasks: ParsedPlanTask[];
    addToLedger: boolean;
    addToGoogleTasks: boolean;
  }) => Promise<boolean>;
  notify: (msg: string) => void;
}

export const PlanDigestImport: React.FC<PlanDigestImportProps> = ({
  weekNumber,
  idx,
  settings,
  budgets,
  custom,
  doneMap,
  gamification,
  schedule,
  hasGoogleTasks,
  onConnectGoogle,
  onCommitImport,
  notify,
}) => {
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const [parsedTasks, setParsedTasks] = useState<ParsedPlanTask[]>([]);
  const [parsedFormat, setParsedFormat] = useState<PlanImportFormat>('none');
  const [parseWarnings, setParseWarnings] = useState<string[]>([]);
  const [parseError, setParseError] = useState('');

  const [selectedMap, setSelectedMap] = useState<Record<string, boolean>>({});
  const [addToLedger, setAddToLedger] = useState(true);
  const [addToGoogle, setAddToGoogle] = useState(true);
  const [committing, setCommitting] = useState(false);
  const [lastResultMsg, setLastResultMsg] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const existingTitles = useMemo(
    () => [...Object.values(TASKS).map((t) => t.t), ...custom.map((t) => t.t)],
    [custom],
  );

  const runDigest = (text: string, sourceLabel?: string) => {
    setLastResultMsg('');
    const res = parseGeminiPlanText(text, { existingTitles });
    if (res.error) {
      setParseError(res.error);
      setParsedTasks([]);
      setParsedFormat('none');
      setParseWarnings([]);
      setSelectedMap({});
      return;
    }
    setParseError('');
    setParsedTasks(res.tasks);
    setParsedFormat(res.format);
    setParseWarnings(res.warnings);
    const initialSelection: Record<string, boolean> = {};
    res.tasks.forEach((t) => {
      initialSelection[t.tempId] = !t.isDuplicate;
    });
    setSelectedMap(initialSelection);
    if (sourceLabel) {
      notify(`Digested ${res.tasks.length} task${res.tasks.length === 1 ? '' : 's'} from ${sourceLabel}.`);
    }
  };

  const handleFile = async (file: File) => {
    setParseError('');
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      setParseError('File is too large (max 512 KB). Save just the plan JSON, CSV, or text list.');
      return;
    }
    try {
      const content = await file.text();
      setFileName(file.name);
      setRawText(content);
      runDigest(content, file.name);
    } catch {
      setParseError('Could not read that file. Try pasting its contents directly below.');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) void handleFile(f);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) void handleFile(f);
  };

  const handleCopyPrompt = async () => {
    const prompt = buildGeminiPlanPrompt({
      weekNumber,
      idx,
      settings,
      budgets,
      custom,
      doneMap,
      gamification,
      schedule,
    });
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiedPrompt(true);
      notify('Copied Gemini planning prompt — paste into gemini.google.com, then import its reply here.');
      window.setTimeout(() => setCopiedPrompt(false), 2600);
    } catch {
      notify('Could not access clipboard. Check browser permissions.');
    }
  };

  const handleDownloadSample = () => {
    const json = buildSamplePlanJson(weekNumber);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `program-ledger-week-${weekNumber}-template.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify('Downloaded sample JSON template.');
  };

  const handleTrackChange = (tempId: string, nextTrack: QueueTrackId) => {
    setParsedTasks((prev) =>
      prev.map((t) => (t.tempId === tempId ? { ...t, track: nextTrack } : t)),
    );
  };

  const toggleSelectAll = (checked: boolean) => {
    const next: Record<string, boolean> = {};
    parsedTasks.forEach((t) => {
      next[t.tempId] = checked;
    });
    setSelectedMap(next);
  };

  const selectedTasks = useMemo(
    () => parsedTasks.filter((t) => selectedMap[t.tempId]),
    [parsedTasks, selectedMap],
  );

  const effectiveAddGoogle = hasGoogleTasks && addToGoogle;

  const handleCommit = async () => {
    if (selectedTasks.length === 0 || (!addToLedger && !effectiveAddGoogle) || committing) return;
    setCommitting(true);
    try {
      const done = await onCommitImport({
        tasks: selectedTasks,
        addToLedger,
        addToGoogleTasks: effectiveAddGoogle,
      });
      if (done) {
        const dests = [
          addToLedger ? 'Program Ledger' : null,
          effectiveAddGoogle ? 'Google Tasks' : null,
        ]
          .filter(Boolean)
          .join(' & ');
        setLastResultMsg(
          `Defined ${selectedTasks.length} task${selectedTasks.length === 1 ? '' : 's'} in ${dests}.`,
        );
        setParsedTasks([]);
        setSelectedMap({});
        setRawText('');
        setFileName(null);
      }
    } finally {
      setCommitting(false);
    }
  };

  const handleClear = () => {
    setRawText('');
    setFileName(null);
    setParsedTasks([]);
    setParsedFormat('none');
    setParseWarnings([]);
    setParseError('');
    setSelectedMap({});
    setLastResultMsg('');
  };

  return (
    <section
      aria-label="Digest Gemini plan file"
      className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold m-0 flex items-center gap-2 text-[var(--ink)]">
            <FileUp className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
            Digest Gemini Plan (File or Paste)
          </h2>
          <p className="text-xs text-[var(--muted)] mt-0.5 mb-0">
            Plan your coming weeks in gemini.google.com, then drop the file or paste Gemini’s output here to create tasks in Program Ledger and Google Tasks — works offline on web, .exe, and .apk.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyPrompt}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg bg-[var(--accent)] text-[var(--panel)] text-xs font-semibold hover:opacity-95 whitespace-nowrap cursor-pointer"
          >
            {copiedPrompt ? (
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {copiedPrompt ? 'Copied prompt' : 'Copy Gemini prompt'}
          </button>
          <button
            type="button"
            onClick={handleDownloadSample}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-[var(--line)] bg-[var(--soft)] text-[var(--ink)] text-xs font-medium hover:border-[var(--accent)] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Template .json
          </button>
        </div>
      </div>

      {/* Dropzone + Paste Area */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`lg:col-span-4 rounded-lg border border-dashed p-4 flex flex-col items-center justify-center text-center gap-2 transition-colors ${
            dragging
              ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
              : 'border-[var(--line)] bg-[var(--bg)]'
          }`}
        >
          <Upload className="w-5 h-5 text-[var(--accent)]" aria-hidden="true" />
          <div className="text-xs font-medium text-[var(--ink)]">
            {fileName ? `Loaded: ${fileName}` : 'Drop a plan file here'}
          </div>
          <p className="text-[11px] text-[var(--muted)] m-0">
            Accepts .json, .csv, .md, or .txt
          </p>
          <input
            ref={fileInputRef}
            id="gemini-plan-file-input"
            type="file"
            accept=".json,.csv,.md,.txt,application/json,text/csv,text/plain,text/markdown"
            onChange={handleFileChange}
            aria-label="Upload Gemini plan file"
            className="sr-only"
          />
          <label
            htmlFor="gemini-plan-file-input"
            className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-md border border-[var(--line)] bg-[var(--panel)] text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] transition-colors cursor-pointer"
          >
            Choose file
          </label>
        </div>

        <div className="lg:col-span-8 flex flex-col gap-2">
          <textarea
            rows={4}
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              if (parseError) setParseError('');
            }}
            placeholder={`Paste Gemini’s JSON, CSV, or bullet list here…\ne.g. - [Quant] Finish pandas time-series exercises (3h, W${weekNumber}:1.5h, W${weekNumber + 1}:1.5h)`}
            aria-label="Paste Gemini plan text"
            className="w-full min-w-0 px-3 py-2.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-xs font-mono text-[var(--ink)] resize-y focus:outline-none focus:border-[var(--accent)]"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--muted)]">
              Auto-detects JSON (even inside chat text), CSV, or Markdown checklists.
            </span>
            <div className="flex items-center gap-2">
              {(rawText || parsedTasks.length > 0) && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-md text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => runDigest(rawText)}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-lg bg-[var(--ink)] text-[var(--panel)] text-xs font-semibold hover:opacity-90 whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                Digest plan
              </button>
            </div>
          </div>
        </div>
      </div>

      {parseError && (
        <p role="alert" className="text-xs font-medium text-[var(--bad)] m-0">
          {parseError}
        </p>
      )}

      {lastResultMsg && (
        <div
          role="status"
          className="rounded-lg border border-[var(--good)]/30 bg-[var(--good)]/10 px-3.5 py-2.5 text-xs font-medium text-[var(--ink)] flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-[var(--good)] shrink-0" aria-hidden="true" />
          <span>{lastResultMsg}</span>
        </div>
      )}

      {/* Parsed Preview & Commit Controls */}
      {parsedTasks.length > 0 && (
        <div className="pt-4 border-t border-[var(--line)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)]">
              <ListChecks className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <span>
                Ready to define: {selectedTasks.length} of {parsedTasks.length} task
                {parsedTasks.length === 1 ? '' : 's'}
              </span>
              <span className="text-[11px] font-mono-num font-normal text-[var(--muted)]">
                ({parsedFormat.toUpperCase()})
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => toggleSelectAll(true)}
                className="text-[var(--accent)] hover:underline cursor-pointer"
              >
                Select all
              </button>
              <span aria-hidden="true" className="text-[var(--line)]">·</span>
              <button
                type="button"
                onClick={() => toggleSelectAll(false)}
                className="text-[var(--muted)] hover:text-[var(--ink)] hover:underline cursor-pointer"
              >
                None
              </button>
            </div>
          </div>

          {parseWarnings.length > 0 && (
            <div className="text-xs text-[var(--warn)] space-y-0.5">
              {parseWarnings.map((w, i) => (
                <p key={i} className="m-0">{w}</p>
              ))}
            </div>
          )}

          <ul className="list-none m-0 p-0 divide-y divide-[var(--line)] rounded-lg border border-[var(--line)] bg-[var(--bg)] max-h-[340px] overflow-y-auto">
            {parsedTasks.map((task) => {
              const checked = Boolean(selectedMap[task.tempId]);
              const sliceEntries = Object.entries(task.slices).sort(
                (a, b) => Number(a[0]) - Number(b[0]),
              );
              return (
                <li key={task.tempId} className="p-3 flex flex-wrap sm:flex-nowrap items-start gap-3">
                  <label className="flex items-center justify-center min-w-[22px] min-h-[22px] pt-0.5 cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSelectedMap((prev) => ({ ...prev, [task.tempId]: e.target.checked }))
                      }
                      aria-label={`Include "${task.title}"`}
                      className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
                    />
                  </label>

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-[var(--ink)] break-words">
                        {task.title}
                      </span>
                      {task.isDuplicate && (
                        <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-[var(--warn)]/15 text-[var(--warn)]">
                          Already in ledger
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[var(--muted)] font-mono-num">
                      <span>{fh(task.hours)}</span>
                      {sliceEntries.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {sliceEntries.map(([w, h]) => `W${w}: ${fh(h)}`).join(', ')}
                          </span>
                        </>
                      )}
                      {task.day && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Day {fmtDay(task.day)}</span>
                        </>
                      )}
                      {task.due && task.due !== task.day && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Due {task.due}</span>
                        </>
                      )}
                    </div>

                    {task.notes && (
                      <p className="text-xs text-[var(--muted)] m-0 break-words">
                        {task.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className="w-2 h-2 rounded-[2px] shrink-0"
                      style={{ backgroundColor: trackColor(task.track) }}
                      aria-hidden="true"
                    />
                    <select
                      value={task.track}
                      onChange={(e) =>
                        handleTrackChange(task.tempId, e.target.value as QueueTrackId)
                      }
                      aria-label={`Track for ${task.title}`}
                      className="min-h-[32px] px-2 py-1 rounded-md border border-[var(--line)] bg-[var(--panel)] text-xs text-[var(--ink)] cursor-pointer"
                    >
                      {QUEUE_TRACKS.map((tr) => (
                        <option key={tr} value={tr}>
                          {TR[tr].name}
                        </option>
                      ))}
                    </select>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Destinations + Commit CTA */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--ink)]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={addToLedger}
                  onChange={(e) => setAddToLedger(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
                />
                <span>Program Ledger (tasks, week slices &amp; days)</span>
              </label>

              {hasGoogleTasks ? (
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={addToGoogle}
                    onChange={(e) => setAddToGoogle(e.target.checked)}
                    className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
                  />
                  <span>Also create in Google Tasks</span>
                </label>
              ) : (
                <button
                  type="button"
                  onClick={() => void onConnectGoogle()}
                  className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Connect Google Tasks to sync there too
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={
                committing ||
                selectedTasks.length === 0 ||
                (!addToLedger && !effectiveAddGoogle)
              }
              onClick={() => void handleCommit()}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-lg bg-[var(--accent)] text-[var(--panel)] text-xs font-semibold hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              {committing
                ? 'Creating tasks…'
                : `Create ${selectedTasks.length} task${selectedTasks.length === 1 ? '' : 's'}`}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
