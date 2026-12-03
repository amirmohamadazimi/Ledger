import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  ListTodo,
  Loader2,
  X,
} from 'lucide-react';
import type { GoogleTaskItem, GoogleTaskList } from '../core/types';
import { TR, trackColor } from '../core/programData';
import { fh } from '../core/dates';
import {
  buildMasterPlanGoogleTasks,
  formatMasterPlanGoogleTaskPayload,
  MASTER_PLAN_LIST_TITLE,
  MASTER_PLAN_SCOPES,
  planGoogleTasksSync,
  type MasterPlanScope,
} from '../core/masterPlanSync';
import {
  createGoogleTask,
  createGoogleTaskList,
  GoogleTasksAuthError,
  listGoogleTaskLists,
  listGoogleTasks,
} from '../services/googleTasks';

const CREATE_NEW_LIST_VALUE = '__create_master_plan_list__';

interface MasterPlanGoogleSyncModalProps {
  open: boolean;
  tasksToken: string | null;
  autoTriggered?: boolean;
  onClose: () => void;
  onClearTasksToken: () => void;
  onSyncComplete: (targetListId: string, createdCount: number) => void;
  notify: (msg: string) => void;
}

export const MasterPlanGoogleSyncModal: React.FC<MasterPlanGoogleSyncModalProps> = ({
  open,
  tasksToken,
  autoTriggered = false,
  onClose,
  onClearTasksToken,
  onSyncComplete,
  notify,
}) => {
  const [lists, setLists] = useState<GoogleTaskList[]>([]);
  const [selectedListId, setSelectedListId] = useState<string>('');
  const [existingTasks, setExistingTasks] = useState<GoogleTaskItem[]>([]);
  const [loadingLists, setLoadingLists] = useState(false);
  const [loadingExisting, setLoadingExisting] = useState(false);
  const [error, setError] = useState('');

  const [selectedScopes, setSelectedScopes] = useState<Record<MasterPlanScope, boolean>>({
    crunch8d: true,
    winterWbs: true,
    roadmap2027: true,
  });
  const [showPreview, setShowPreview] = useState(false);

  const [syncing, setSyncing] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [result, setResult] = useState<{ created: number; skipped: number; listTitle: string } | null>(
    null,
  );

  const allMasterTasks = useMemo(() => buildMasterPlanGoogleTasks(), []);

  // Load Google Task lists when modal opens
  useEffect(() => {
    if (!open || !tasksToken) return;
    let cancelled = false;
    setError('');
    setResult(null);
    setProgress({ done: 0, total: 0 });
    setLoadingLists(true);

    (async () => {
      try {
        const fetched = await listGoogleTaskLists(tasksToken);
        if (cancelled) return;
        setLists(fetched);
        // Prefer an existing Master Plan list if already created, otherwise user's primary list
        const existingMaster = fetched.find(
          (l) => l.title.trim().toLowerCase() === MASTER_PLAN_LIST_TITLE.toLowerCase(),
        );
        const initialId = existingMaster?.id || fetched[0]?.id || '@default';
        setSelectedListId(initialId);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof GoogleTasksAuthError) {
          onClearTasksToken();
        }
        setError(err instanceof Error ? err.message : 'Could not load your Google Tasks lists.');
      } finally {
        if (!cancelled) setLoadingLists(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, tasksToken, onClearTasksToken]);

  // Read-only fetch of existing tasks in selected list for exact duplicate-skipping
  useEffect(() => {
    if (!open || !tasksToken || !selectedListId) return;
    if (selectedListId === CREATE_NEW_LIST_VALUE) {
      setExistingTasks([]);
      return;
    }
    let cancelled = false;
    setLoadingExisting(true);
    setError('');

    (async () => {
      try {
        const items = await listGoogleTasks(tasksToken, selectedListId);
        if (!cancelled) setExistingTasks(items);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof GoogleTasksAuthError) {
          onClearTasksToken();
        }
        setError(err instanceof Error ? err.message : 'Could not inspect existing Google Tasks.');
      } finally {
        if (!cancelled) setLoadingExisting(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, tasksToken, selectedListId, onClearTasksToken]);

  const scopeCounts = useMemo(() => {
    const counts: Record<MasterPlanScope, number> = {
      crunch8d: 0,
      winterWbs: 0,
      roadmap2027: 0,
    };
    allMasterTasks.forEach((t) => {
      counts[t.scope] += 1;
    });
    return counts;
  }, [allMasterTasks]);

  const desiredTasks = useMemo(
    () => allMasterTasks.filter((t) => selectedScopes[t.scope]),
    [allMasterTasks, selectedScopes],
  );

  const syncPlan = useMemo(
    () => planGoogleTasksSync(desiredTasks, existingTasks),
    [desiredTasks, existingTasks],
  );

  if (!open || !tasksToken) return null;

  const toggleScope = (scope: MasterPlanScope) => {
    setSelectedScopes((prev) => ({ ...prev, [scope]: !prev[scope] }));
  };

  const handleConfirmSync = async () => {
    if (!tasksToken || syncing || syncPlan.toCreate.length === 0) return;
    setSyncing(true);
    setError('');
    setProgress({ done: 0, total: syncPlan.toCreate.length });

    try {
      let targetListId = selectedListId || '@default';
      let targetListTitle =
        lists.find((l) => l.id === targetListId)?.title || 'My Tasks';

      if (targetListId === CREATE_NEW_LIST_VALUE) {
        const createdList = await createGoogleTaskList(tasksToken, MASTER_PLAN_LIST_TITLE);
        targetListId = createdList.id;
        targetListTitle = createdList.title;
        setLists((prev) => [...prev, createdList]);
        setSelectedListId(createdList.id);
      }

      // Create tasks in reverse order so Google Tasks' top-of-list insertion leaves earliest deadlines first
      const orderedForInsert = [...syncPlan.toCreate].reverse();
      let created = 0;

      for (const task of orderedForInsert) {
        const payload = formatMasterPlanGoogleTaskPayload(task);
        await createGoogleTask(tasksToken, targetListId, payload);
        created += 1;
        setProgress({ done: created, total: orderedForInsert.length });
      }

      setResult({
        created,
        skipped: syncPlan.alreadySyncedCount,
        listTitle: targetListTitle,
      });
      onSyncComplete(targetListId, created);
      notify(`Synced ${created} Master Plan tasks to "${targetListTitle}" in Google Tasks.`);
    } catch (err) {
      if (err instanceof GoogleTasksAuthError) {
        onClearTasksToken();
      }
      setError(err instanceof Error ? err.message : 'Failed while syncing to Google Tasks.');
    } finally {
      setSyncing(false);
    }
  };

  const hasDedicatedList = lists.some(
    (l) => l.title.trim().toLowerCase() === MASTER_PLAN_LIST_TITLE.toLowerCase(),
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !syncing) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="master-plan-sync-title"
        className="w-full sm:max-w-xl rounded-t-2xl sm:rounded-xl border border-[var(--line)] bg-[var(--panel)] p-5 max-h-[90dvh] overflow-y-auto shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--line)]">
          <div className="min-w-0">
            <h2
              id="master-plan-sync-title"
              className="font-display text-lg font-semibold m-0 flex items-center gap-2 text-[var(--ink)]"
            >
              <ListTodo className="w-5 h-5 text-[var(--accent)] shrink-0" aria-hidden="true" />
              Sync Master Plan to Google Tasks?
            </h2>
            <p className="text-xs text-[var(--muted)] mt-1 mb-0">
              {autoTriggered
                ? 'You are signed in with Google. Confirm below to push your Dec 3, 2026 – Dec 2027 Master Development Plan tasks (with due dates & notes) directly into Google Tasks.'
                : 'Push your Master Development Plan deliverables directly into Google Tasks. Existing matching titles are automatically skipped.'}
            </p>
          </div>
          <button
            type="button"
            disabled={syncing}
            onClick={onClose}
            aria-label="Close Master Plan sync dialog"
            className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-md text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--soft)] cursor-pointer disabled:opacity-40"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="pt-4 space-y-4">
          {result ? (
            <div className="rounded-lg border border-[var(--good)]/40 bg-[var(--good)]/10 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-[var(--good)] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-sm text-[var(--ink)]">
                  <strong>
                    Synced {result.created} task{result.created === 1 ? '' : 's'} to &ldquo;
                    {result.listTitle}&rdquo;.
                  </strong>
                  <p className="text-xs text-[var(--muted)] mt-1 mb-0">
                    {result.skipped > 0
                      ? `${result.skipped} already-synced tasks were skipped to prevent duplicates. `
                      : ''}
                    Open Google Tasks on your phone or browser to see all deadlines and notes.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <a
                  href="https://tasks.google.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-lg border border-[var(--line)] bg-[var(--panel)] text-xs font-semibold text-[var(--accent)] hover:border-[var(--accent)]"
                >
                  Open Google Tasks
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[38px] px-4 rounded-lg bg-[var(--accent)] text-[var(--panel)] text-xs font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Destination List Selector */}
              <div className="space-y-1.5">
                <label
                  htmlFor="mp-google-list"
                  className="block text-xs font-semibold text-[var(--ink)]"
                >
                  Destination Google Tasks list
                </label>
                <select
                  id="mp-google-list"
                  value={selectedListId}
                  disabled={loadingLists || syncing}
                  onChange={(e) => setSelectedListId(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-sm text-[var(--ink)]"
                >
                  {lists.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title}
                    </option>
                  ))}
                  {!hasDedicatedList && (
                    <option value={CREATE_NEW_LIST_VALUE}>
                      + Create new list: {MASTER_PLAN_LIST_TITLE}
                    </option>
                  )}
                </select>
              </div>

              {/* Phase Bundles Checkboxes */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[var(--ink)]">
                  Choose plan phases to include
                </div>
                {MASTER_PLAN_SCOPES.map((meta) => {
                  const checked = selectedScopes[meta.id];
                  return (
                    <label
                      key={meta.id}
                      className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                        checked
                          ? 'border-[var(--accent)]/60 bg-[var(--accent-soft)]/35'
                          : 'border-[var(--line)] bg-[var(--bg)]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={syncing}
                        onChange={() => toggleScope(meta.id)}
                        className="mt-0.5 w-4 h-4 accent-[var(--accent)] shrink-0 cursor-pointer"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs sm:text-sm font-semibold text-[var(--ink)]">
                            {meta.label}
                          </span>
                          <span className="text-[11px] font-mono-num text-[var(--muted)]">
                            {scopeCounts[meta.id]} tasks · {meta.dateRange}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--muted)] mt-0.5 mb-0 leading-relaxed">
                          {meta.description}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>

              {/* Live Deduplication Summary & Preview Toggle */}
              <div className="rounded-lg border border-[var(--line)] bg-[var(--soft)] px-3.5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[var(--ink)] font-medium">
                    {loadingLists || loadingExisting ? (
                      <span className="inline-flex items-center gap-1.5 text-[var(--muted)]">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        Checking existing Google Tasks…
                      </span>
                    ) : syncPlan.toCreate.length === 0 ? (
                      <span>
                        All {syncPlan.alreadySyncedCount} selected tasks are already in this Google
                        Tasks list.
                      </span>
                    ) : (
                      <span>
                        Will create{' '}
                        <strong className="font-mono-num">{syncPlan.toCreate.length}</strong> new
                        task{syncPlan.toCreate.length === 1 ? '' : 's'}
                        {syncPlan.alreadySyncedCount > 0 && (
                          <span className="text-[var(--muted)] font-normal">
                            {' '}
                            ({syncPlan.alreadySyncedCount} already synced will be skipped)
                          </span>
                        )}
                        .
                      </span>
                    )}
                  </span>
                  {syncPlan.toCreate.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowPreview((v) => !v)}
                      className="inline-flex items-center gap-1 text-[var(--accent)] font-semibold hover:underline cursor-pointer"
                    >
                      {showPreview ? 'Hide list' : 'Preview tasks'}
                      {showPreview ? (
                        <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>

                {showPreview && syncPlan.toCreate.length > 0 && (
                  <ul className="list-none m-0 mt-2.5 pt-2 border-t border-[var(--line)] p-0 max-h-48 overflow-y-auto space-y-1.5 pr-1">
                    {syncPlan.toCreate.map((t) => (
                      <li
                        key={t.id}
                        className="flex items-start justify-between gap-2 text-[11px] leading-snug"
                      >
                        <span className="inline-flex items-start gap-1.5 min-w-0 text-[var(--ink)]">
                          <span
                            className="w-2 h-2 rounded-[2px] mt-1 shrink-0"
                            style={{ backgroundColor: trackColor(t.track) }}
                            aria-hidden="true"
                          />
                          <span className="break-words">{t.title}</span>
                        </span>
                        <span className="font-mono-num text-[var(--muted)] whitespace-nowrap shrink-0">
                          {t.dueDay} · {fh(t.hours)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Progress Bar during Sync */}
              {syncing && (
                <div className="space-y-1.5" role="status" aria-live="polite">
                  <div className="flex items-center justify-between text-xs font-mono-num text-[var(--ink)]">
                    <span>Creating tasks in Google Tasks…</span>
                    <span>
                      {progress.done} / {progress.total}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--soft)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--accent)] transition-all duration-150"
                      style={{
                        width: `${progress.total ? Math.round((progress.done / progress.total) * 100) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {error && (
                <p role="alert" className="text-xs font-medium text-[var(--bad)] m-0">
                  {error}
                </p>
              )}

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--line)]">
                <button
                  type="button"
                  disabled={syncing}
                  onClick={onClose}
                  className="min-h-[40px] px-4 rounded-lg border border-[var(--line)] bg-[var(--panel)] text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer disabled:opacity-50"
                >
                  Not now
                </button>
                <button
                  type="button"
                  disabled={
                    syncing || loadingLists || loadingExisting || syncPlan.toCreate.length === 0
                  }
                  onClick={handleConfirmSync}
                  className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-lg bg-[var(--accent)] text-[var(--panel)] text-xs font-semibold hover:opacity-95 cursor-pointer disabled:opacity-50"
                >
                  {syncing ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      Syncing…
                    </>
                  ) : (
                    `Sync ${syncPlan.toCreate.length} task${syncPlan.toCreate.length === 1 ? '' : 's'} to Google Tasks`
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
