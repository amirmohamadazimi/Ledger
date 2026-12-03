import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  ListTodo,
  Play,
  Plus,
  RefreshCw,
  Scissors,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  ActiveTimer,
  GamificationSummary,
  GeminiAnalysisResponse,
  GeminiManageAction,
  GeminiManageResponse,
  GoogleTaskItem,
  GoogleTaskList,
  IndexedLedger,
  LedgerSettings,
  QueueTrackId,
  ScheduleResult,
  TaskDef,
  TrackId,
  WeekBudgetOverride,
  WeekDayAssignments,
  WeekDayPlansMap,
} from '../core/types';
import { MILES, PLAN_TRACKS, QUEUE_TRACKS, TR, trackColor } from '../core/programData';
import { addDays, curWeek, fh, hrs, sumObj, today, weekStart, weekStartOf } from '../core/dates';
import {
  budgetOf,
  milestoneStatus,
  queryRange,
  queueForTrack,
  relaxSecInRange,
  resolveTask,
} from '../core/scheduler';
import { buildGeminiContextSnapshot } from '../core/weekBoard';
import { toGoogleTaskDueIso, type ParsedPlanTask } from '../core/planImport';
import { fetchGeminiAnalysis, fetchGeminiManage } from '../services/geminiApi';
import {
  createGoogleTask,
  deleteGoogleTask,
  GoogleTasksAuthError,
  listGoogleTaskLists,
  listGoogleTasks,
  updateGoogleTaskStatus,
} from '../services/googleTasks';
import { ConfirmDialog } from './ConfirmDialog';
import { GeminiChatBox } from './GeminiChatBox';
import { GoogleSignInButton } from './GoogleSignInButton';
import { PlanDigestImport } from './PlanDigestImport';

interface CoachViewProps {
  user: User | null;
  tasksToken: string | null;
  onSignIn: () => Promise<void>;
  onClearTasksToken: () => void;
  idx: IndexedLedger;
  schedule: ScheduleResult;
  doneMap: Record<string, number>;
  settings: LedgerSettings;
  budgets: Record<string, WeekBudgetOverride>;
  custom: TaskDef[];
  weekPlans: WeekDayPlansMap;
  gamification: GamificationSummary;
  onAddCustomTask: (track: QueueTrackId, title: string, hours: number) => Promise<TaskDef>;
  onToggleDone: (id: string, done: boolean) => Promise<void>;
  onSaveTaskSlices: (taskId: string, weeks: Record<number, number>) => Promise<void>;
  onSaveWeekPlan: (weekStartDate: string, assignments: WeekDayAssignments) => Promise<void>;
  onStartTimer: (timer: ActiveTimer) => Promise<void>;
  onJumpToFocus: () => void;
  onOpenMasterPlanSync: () => void;
  googleTasksRefreshKey: number;
  googleTasksPreferredListId?: string;
  notify: (msg: string) => void;
}

interface PendingConfirm {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  run: () => Promise<void>;
  onCancelCallback?: () => void;
}

const QUEUE_SET = new Set<string>(QUEUE_TRACKS);

function normalizeQueueTrack(raw?: string): QueueTrackId {
  const clean = String(raw || '').toLowerCase();
  return QUEUE_SET.has(clean) ? (clean as QueueTrackId) : 'quant';
}

export const CoachView: React.FC<CoachViewProps> = ({
  user,
  tasksToken,
  onSignIn,
  onClearTasksToken,
  idx,
  schedule,
  doneMap,
  settings,
  budgets,
  custom,
  weekPlans,
  gamification,
  onAddCustomTask,
  onToggleDone,
  onSaveTaskSlices,
  onSaveWeekPlan,
  onStartTimer,
  onJumpToFocus,
  onOpenMasterPlanSync,
  googleTasksRefreshKey,
  googleTasksPreferredListId,
  notify,
}) => {
  // Gemini Study Analysis state
  const [analysis, setAnalysis] = useState<GeminiAnalysisResponse | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisErr, setAnalysisErr] = useState('');
  const [copiedBriefing, setCopiedBriefing] = useState(false);

  // Gemini Natural-Language Task Manager state
  const [prompt, setPrompt] = useState('');
  const [managing, setManaging] = useState(false);
  const [manageErr, setManageErr] = useState('');
  const [manageRes, setManageRes] = useState<GeminiManageResponse | null>(null);
  const [appliedActions, setAppliedActions] = useState<Record<number, boolean>>({});

  // Google Tasks state
  const [taskLists, setTaskLists] = useState<GoogleTaskList[]>([]);
  const [selectedListId, setSelectedListId] = useState<string>('');
  const [gTasks, setGTasks] = useState<GoogleTaskItem[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [tasksErr, setTasksErr] = useState('');
  const [newGTitle, setNewGTitle] = useState('');
  const [newGNotes, setNewGNotes] = useState('');
  const [importTargetTrack, setImportTargetTrack] = useState<QueueTrackId>('quant');
  const [importingTaskId, setImportingTaskId] = useState<string | null>(null);

  // Explicit confirmation dialog for all Google Tasks write operations
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const cw = Math.max(1, curWeek());

  const loadGoogleTasks = useCallback(
    async (listOverride?: string) => {
      if (!tasksToken) return;
      setLoadingTasks(true);
      setTasksErr('');
      try {
        let lists = taskLists;
        if (!lists.length) {
          lists = await listGoogleTaskLists(tasksToken);
          setTaskLists(lists);
        }
        const activeId = listOverride || selectedListId || lists[0]?.id || '@default';
        setSelectedListId(activeId);
        const items = await listGoogleTasks(tasksToken, activeId);
        setGTasks(items);
      } catch (err) {
        if (err instanceof GoogleTasksAuthError) {
          onClearTasksToken();
          setTasksErr(err.message);
        } else {
          setTasksErr(err instanceof Error ? err.message : 'Could not load Google Tasks.');
        }
      } finally {
        setLoadingTasks(false);
      }
    },
    [tasksToken, taskLists, selectedListId, onClearTasksToken],
  );

  useEffect(() => {
    if (tasksToken) {
      loadGoogleTasks(googleTasksPreferredListId || undefined);
    } else {
      setTaskLists([]);
      setGTasks([]);
      setSelectedListId('');
    }
  }, [tasksToken, googleTasksRefreshKey, googleTasksPreferredListId]);

  const openLedgerTasks = useMemo(() => {
    const out: { id: string; title: string; track: QueueTrackId; hours: number }[] = [];
    QUEUE_TRACKS.forEach((tr) => {
      const q = queueForTrack(tr, custom);
      for (const id of q) {
        if (doneMap[id]) continue;
        const t = resolveTask(id, custom);
        if (!t || t.opt) continue;
        out.push({ id: t.id, title: t.t, track: tr, hours: t.h || 1 });
        if (out.length >= 30) break;
      }
    });
    return out;
  }, [custom, doneMap]);

  // 1. Run Gemini Study Analysis
  const handleAnalyzeStudy = async () => {
    setAnalyzing(true);
    setAnalysisErr('');
    try {
      const ws = weekStart(cw);
      const we = addDays(ws, 7);
      const r = queryRange(idx, ws, we);
      const b = budgetOf(cw, settings, budgets);
      const relaxMin = Math.round(relaxSecInRange(idx, ws, we) / 60);

      const trackBreakdown: Record<string, { loggedHours: number; targetHours: number }> = {};
      PLAN_TRACKS.forEach((t) => {
        trackBreakdown[TR[t].name] = {
          loggedHours: Number(hrs(r.byTrack[t] || 0).toFixed(1)),
          targetHours: Number((b[t] || 0).toFixed(1)),
        };
      });

      const upcomingMilestones = MILES.slice(0, 6).map((m) => {
        const st = milestoneStatus(m, schedule, doneMap);
        return {
          title: m.t,
          status: st.done ? 'done' : st.w ? `projected week ${st.w}` : 'beyond 52-week horizon',
        };
      });

      const res = await fetchGeminiAnalysis({
        weekNumber: cw,
        weeklyTargetHours: sumObj(b) || settings.weekly,
        loggedWeekHours: Number(hrs(r.tot).toFixed(1)),
        relaxWeekMinutes: relaxMin,
        activeDays: r.active,
        streakDays: gamification.streakDays,
        level: gamification.level,
        trackBreakdown,
        hourlyPattern: r.byHour.map((sec) => Math.round(sec / 60)),
        upcomingMilestones,
        googleTasksOpenCount: gTasks.filter((t) => t.status !== 'completed').length,
      });
      setAnalysis(res);
      notify('Study analysis updated.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not analyze study hours.';
      setAnalysisErr(msg);
      notify(msg);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCopyForGemini = async () => {
    const ws = weekStart(cw);
    const snapshot = buildGeminiContextSnapshot({
      week: cw,
      schedule,
      settings,
      budgets,
      custom,
      doneMap,
      idx,
      gamification,
      overrides: weekPlans[ws],
    });
    try {
      await navigator.clipboard.writeText(snapshot);
      setCopiedBriefing(true);
      notify(`Copied Week ${cw} briefing — paste into gemini.google.com or a Gem.`);
      window.setTimeout(() => setCopiedBriefing(false), 2500);
    } catch {
      notify('Could not access clipboard. Check browser clipboard permissions.');
    }
  };

  // 2. Run Gemini Natural-Language Task Manager
  const handleManageSubmit = async (e?: React.FormEvent, preset?: string) => {
    if (e) e.preventDefault();
    const text = (preset ?? prompt).trim();
    if (!text) return;
    if (preset) setPrompt(preset);
    setManaging(true);
    setManageErr('');
    setAppliedActions({});
    try {
      const res = await fetchGeminiManage({
        prompt: text,
        context: {
          currentWeek: cw,
          today: today(),
          weeklyTargetHours: settings.weekly,
          openTasks: openLedgerTasks,
          googleTasks: gTasks.slice(0, 20).map((t) => ({
            id: t.id,
            title: t.title,
            status: t.status,
          })),
        },
      });
      setManageRes(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not process request.';
      setManageErr(msg);
      notify(msg);
    } finally {
      setManaging(false);
    }
  };

  // Apply a proposed Gemini action
  const handleApplyAction = async (action: GeminiManageAction, actionIdx: number) => {
    if (action.type === 'add_task') {
      const tr = normalizeQueueTrack(action.track);
      const title = (action.title || '').trim();
      const h = Number(action.hours) > 0 ? Number(action.hours) : 1.5;
      if (!title) return;
      const created = await onAddCustomTask(tr, title, h);
      if (action.slices && action.slices.length > 0) {
        const wkMap: Record<number, number> = {};
        action.slices.forEach((sl) => {
          if (sl.week >= 1 && sl.hours > 0) wkMap[sl.week] = sl.hours;
        });
        if (Object.keys(wkMap).length > 0) {
          await onSaveTaskSlices(created.id, wkMap);
        }
      }
      setAppliedActions((prev) => ({ ...prev, [actionIdx]: true }));
      notify(`Added "${title}" (${fh(h)}) to ${TR[tr].name}.`);
      return;
    }

    if (action.type === 'toggle_done' && action.taskId) {
      await onToggleDone(action.taskId, action.done !== false);
      setAppliedActions((prev) => ({ ...prev, [actionIdx]: true }));
      notify(action.done === false ? 'Reopened task.' : 'Marked task done (+30 XP).');
      return;
    }

    if (action.type === 'slice_task' && action.taskId && action.slices?.length) {
      const wkMap: Record<number, number> = {};
      action.slices.forEach((sl) => {
        if (sl.week >= 1 && sl.hours > 0) wkMap[sl.week] = sl.hours;
      });
      if (Object.keys(wkMap).length === 0) return;
      await onSaveTaskSlices(action.taskId, wkMap);
      setAppliedActions((prev) => ({ ...prev, [actionIdx]: true }));
      notify(`Sliced task across ${Object.keys(wkMap).length} weeks.`);
      return;
    }

    if (action.type === 'start_pomodoro') {
      const tr = (action.track && action.track in TR ? action.track : 'quant') as TrackId;
      await onStartTimer({
        track: tr,
        task: action.taskId || '',
        note: action.notes || '',
        start: Date.now(),
        mode: tr === 'relax' ? 'relax10' : 'focus50',
        targetSec: tr === 'relax' ? 600 : 3000,
        pausedAt: null,
        accumulatedPausedMs: 0,
      });
      setAppliedActions((prev) => ({ ...prev, [actionIdx]: true }));
      onJumpToFocus();
      notify(`Started ${tr === 'relax' ? '10m Relax' : '50m Focus'} timer.`);
      return;
    }

    if (action.type === 'add_google_task') {
      if (!tasksToken) {
        notify('Sign in with Google first to add items to Google Tasks.');
        return;
      }
      const title = (action.title || '').trim();
      if (!title) return;
      const listId = selectedListId || '@default';
      setPendingConfirm({
        title: 'Add task to Google Tasks?',
        description: `Create "${title}" in your Google Tasks list${action.notes ? ` with note: "${action.notes}"` : ''}.`,
        confirmLabel: 'Create in Google Tasks',
        run: async () => {
          await createGoogleTask(tasksToken, listId, { title, notes: action.notes });
          setAppliedActions((prev) => ({ ...prev, [actionIdx]: true }));
          await loadGoogleTasks(listId);
          notify(`Created "${title}" in Google Tasks.`);
        },
      });
    }
  };

  // Execute confirmed Google Tasks mutation
  const executePendingConfirm = async () => {
    if (!pendingConfirm) return;
    setConfirmBusy(true);
    try {
      await pendingConfirm.run();
      setPendingConfirm(null);
    } catch (err) {
      if (err instanceof GoogleTasksAuthError) {
        onClearTasksToken();
        setTasksErr(err.message);
      }
      notify(err instanceof Error ? err.message : 'Google Tasks action failed.');
      setPendingConfirm(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const requestCreateGoogleTask = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newGTitle.trim();
    if (!title || !tasksToken) return;
    const listId = selectedListId || '@default';
    setPendingConfirm({
      title: 'Create Google Task?',
      description: `Add "${title}" to your Google Tasks list.`,
      confirmLabel: 'Add to Google Tasks',
      run: async () => {
        await createGoogleTask(tasksToken, listId, { title, notes: newGNotes.trim() || undefined });
        setNewGTitle('');
        setNewGNotes('');
        await loadGoogleTasks(listId);
        notify(`Added "${title}" to Google Tasks.`);
      },
    });
  };

  const requestToggleGoogleTask = (item: GoogleTaskItem) => {
    if (!tasksToken) return;
    const nextDone = item.status !== 'completed';
    const listId = selectedListId || '@default';
    setPendingConfirm({
      title: nextDone ? 'Complete Google Task?' : 'Reopen Google Task?',
      description: nextDone
        ? `Mark "${item.title}" as completed in Google Tasks.`
        : `Mark "${item.title}" as open again in Google Tasks.`,
      confirmLabel: nextDone ? 'Mark completed' : 'Reopen task',
      run: async () => {
        await updateGoogleTaskStatus(tasksToken, listId, item.id, nextDone);
        await loadGoogleTasks(listId);
        notify(nextDone ? `Completed "${item.title}" in Google Tasks.` : `Reopened "${item.title}".`);
      },
    });
  };

  const requestDeleteGoogleTask = (item: GoogleTaskItem) => {
    if (!tasksToken) return;
    const listId = selectedListId || '@default';
    setPendingConfirm({
      title: 'Delete Google Task?',
      description: `Permanently delete "${item.title}" from Google Tasks. This cannot be undone.`,
      confirmLabel: 'Delete task',
      destructive: true,
      run: async () => {
        await deleteGoogleTask(tasksToken, listId, item.id);
        await loadGoogleTasks(listId);
        notify(`Deleted "${item.title}" from Google Tasks.`);
      },
    });
  };

  const handleImportToLedger = async (item: GoogleTaskItem) => {
    setImportingTaskId(item.id);
    try {
      await onAddCustomTask(importTargetTrack, item.title, 1.5);
      notify(`Imported "${item.title}" into ${TR[importTargetTrack].name} (1.5h).`);
    } finally {
      setImportingTaskId(null);
    }
  };

  const handleCommitPlanImport = async (params: {
    tasks: ParsedPlanTask[];
    addToLedger: boolean;
    addToGoogleTasks: boolean;
  }): Promise<boolean> => {
    const { tasks, addToLedger, addToGoogleTasks } = params;
    if (tasks.length === 0) return false;

    const runBatch = async () => {
      let ledgerCount = 0;
      let googleCount = 0;
      const weekUpdates: Record<string, WeekDayAssignments> = {};

      if (addToLedger) {
        for (const item of tasks) {
          const created = await onAddCustomTask(item.track, item.title, item.hours);
          ledgerCount += 1;
          if (Object.keys(item.slices).length > 0) {
            await onSaveTaskSlices(created.id, item.slices);
          }
          if (item.day) {
            const ws = weekStartOf(item.day);
            if (!weekUpdates[ws]) {
              weekUpdates[ws] = { ...(weekPlans[ws] || {}) };
            }
            weekUpdates[ws][created.id] = item.day;
          }
        }
        for (const [ws, assignments] of Object.entries(weekUpdates)) {
          await onSaveWeekPlan(ws, assignments);
        }
      }

      if (addToGoogleTasks && tasksToken) {
        const listId = selectedListId || '@default';
        for (const item of tasks) {
          const sliceSummary = Object.entries(item.slices)
            .sort((a, b) => Number(a[0]) - Number(b[0]))
            .map(([w, h]) => `W${w} ${fh(h)}`)
            .join(', ');
          const metaLine = `[${TR[item.track].name} · ${fh(item.hours)}${sliceSummary ? ` · ${sliceSummary}` : ''}]`;
          const combinedNotes = item.notes ? `${metaLine}\n${item.notes}` : metaLine;
          await createGoogleTask(tasksToken, listId, {
            title: item.title,
            notes: combinedNotes,
            dueIso: toGoogleTaskDueIso(item.due || item.day),
          });
          googleCount += 1;
        }
        await loadGoogleTasks(listId);
      }

      const summaryParts: string[] = [];
      if (ledgerCount > 0) summaryParts.push(`${ledgerCount} in Program Ledger`);
      if (googleCount > 0) summaryParts.push(`${googleCount} in Google Tasks`);
      notify(`Created ${summaryParts.join(' and ')}.`);
    };

    if (addToGoogleTasks && tasksToken) {
      const listName =
        taskLists.find((l) => l.id === selectedListId)?.title || 'your Google Tasks list';
      return new Promise<boolean>((resolve) => {
        setPendingConfirm({
          title: `Create ${tasks.length} task${tasks.length === 1 ? '' : 's'}?`,
          description: addToLedger
            ? `Define ${tasks.length} task${tasks.length === 1 ? '' : 's'} in Program Ledger and also add them to "${listName}".`
            : `Add ${tasks.length} task${tasks.length === 1 ? '' : 's'} to "${listName}".`,
          confirmLabel: 'Create tasks',
          run: async () => {
            await runBatch();
            resolve(true);
          },
          onCancelCallback: () => resolve(false),
        });
      });
    }

    await runBatch();
    return true;
  };

  const formatActionSummary = (a: GeminiManageAction): string => {
    if (a.type === 'add_task') {
      const tr = TR[normalizeQueueTrack(a.track)].name;
      const sl = a.slices?.length
        ? ` · sliced ${a.slices.map((s) => `W${s.week} ${fh(s.hours)}`).join(', ')}`
        : '';
      return `Add "${a.title}" (${fh(a.hours || 1.5)}) to ${tr}${sl}`;
    }
    if (a.type === 'slice_task') {
      const t = a.taskId ? resolveTask(a.taskId, custom) : null;
      const name = t ? t.t : a.title || a.taskId || 'Task';
      const parts = (a.slices || []).map((s) => `W${s.week}: ${fh(s.hours)}`).join(' · ');
      return `Slice "${name}" → ${parts}`;
    }
    if (a.type === 'toggle_done') {
      const t = a.taskId ? resolveTask(a.taskId, custom) : null;
      return `${a.done === false ? 'Reopen' : 'Mark done'}: "${t?.t || a.title || a.taskId}"`;
    }
    if (a.type === 'start_pomodoro') {
      const tr = a.track && a.track in TR ? TR[a.track as TrackId].name : 'Focus';
      return `Start 50m Pomodoro on ${tr}${a.title ? ` (${a.title})` : ''}`;
    }
    if (a.type === 'add_google_task') {
      return `Add "${a.title}" to Google Tasks`;
    }
    return a.title || a.type;
  };

  return (
    <div className="space-y-5">
      {/* Row 0: Digest Gemini Plan File / Paste (works offline on web, .exe, .apk, GitHub Pages) */}
      <PlanDigestImport
        weekNumber={cw}
        idx={idx}
        settings={settings}
        budgets={budgets}
        custom={custom}
        doneMap={doneMap}
        gamification={gamification}
        schedule={schedule}
        hasGoogleTasks={Boolean(tasksToken)}
        onConnectGoogle={onSignIn}
        onCommitImport={handleCommitPlanImport}
        notify={notify}
      />

      {/* Row 1: Embedded Multi-Turn Gemini Chat */}
      <GeminiChatBox
        weekNumber={cw}
        idx={idx}
        settings={settings}
        budgets={budgets}
        custom={custom}
        doneMap={doneMap}
        gamification={gamification}
        schedule={schedule}
      />

      {/* Row 2: Gemini Study Hours Analysis */}
      <section className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold m-0 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              Study Hours Analysis
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5 mb-0">
              Gemini reviews your week {cw} focus balance, relaxing recovery breaks, peak hours, and milestone drift.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyForGemini}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--soft)] text-[var(--ink)] text-xs font-semibold hover:border-[var(--accent)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedBriefing ? (
                <Check className="w-3.5 h-3.5 text-[var(--good)]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {copiedBriefing ? 'Copied briefing' : 'Copy for Gemini'}
            </button>
            <button
              type="button"
              onClick={handleAnalyzeStudy}
              disabled={analyzing}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--panel)] text-xs font-semibold hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${analyzing ? 'animate-spin' : ''}`} aria-hidden="true" />
              {analyzing ? 'Analyzing…' : analysis ? 'Re-analyze week' : 'Analyze my study hours'}
            </button>
          </div>
        </div>

        {analysisErr && (
          <p role="alert" className="text-xs font-medium text-[var(--bad)] mt-3 mb-0">
            {analysisErr}
          </p>
        )}

        {analysis ? (
          <div className="mt-4 pt-4 border-t border-[var(--line)] space-y-4">
            <p className="text-sm font-semibold text-[var(--ink)] m-0">{analysis.headline}</p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-3">
                <div className="text-xs font-semibold text-[var(--good)] mb-1.5">What is working</div>
                <ul className="list-disc pl-4 m-0 space-y-1 text-xs text-[var(--ink)]">
                  {analysis.strengths.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-3">
                <div className="text-xs font-semibold text-[var(--warn)] mb-1.5">Watch out for</div>
                <ul className="list-disc pl-4 m-0 space-y-1 text-xs text-[var(--ink)]">
                  {analysis.risks.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-3">
                <div className="text-xs font-semibold text-[var(--accent)] mb-1.5">Next 48h adjustments</div>
                <ul className="list-disc pl-4 m-0 space-y-1 text-xs text-[var(--ink)]">
                  {analysis.adjustments.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
            </div>

            {analysis.relaxCheck && (
              <div className="rounded-lg border border-[var(--relax)]/30 bg-[var(--relax-soft)] px-3.5 py-2.5 text-xs text-[var(--ink)]">
                <strong className="text-[var(--relax)]">50/10 Recovery check:</strong> {analysis.relaxCheck}
              </div>
            )}
          </div>
        ) : (
          <div className="mt-4 pt-4 border-t border-[var(--line)] text-xs text-[var(--muted)]">
            Click <strong>Analyze my study hours</strong> to generate a tailored breakdown of your current week&apos;s pace, track distribution, and break cadence.
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Column Left: Gemini Task & Slice Manager */}
        <section className="lg:col-span-6 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-5">
          <h2 className="font-display text-base font-semibold m-0">Manage Tasks with Gemini</h2>
          <p className="text-xs text-[var(--muted)] mt-0.5 mb-3">
            Add tasks, slice hours across weeks, mark work done, or prepare Google Tasks in plain English. Nothing changes until you confirm each action.
          </p>

          <form onSubmit={handleManageSubmit} className="space-y-2.5">
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={800}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="e.g. Add a 3h Quant revision task and split it between week 10 and 11"
                aria-label="Ask Gemini to manage tasks"
                className="flex-1 min-w-0 min-h-[42px] px-3 py-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-sm text-[var(--ink)]"
              />
              <button
                type="submit"
                disabled={managing || !prompt.trim()}
                aria-label="Send request to Gemini"
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 rounded-lg bg-[var(--accent)] text-[var(--panel)] text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                {managing ? 'Thinking…' : 'Ask'}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                `Define 3 Quant practice tasks for W${cw} and W${cw + 1}`,
                `Add a 2h Quant review task split across W${cw} and W${cw + 1}`,
                'Start a 50m Pomodoro on my top open Quant task',
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  disabled={managing}
                  onClick={() => handleManageSubmit(undefined, suggestion)}
                  className="text-[11px] px-2.5 py-1 rounded-md border border-[var(--line)] bg-[var(--soft)] text-[var(--muted)] hover:text-[var(--ink)] hover:border-[var(--accent)] transition-colors cursor-pointer"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </form>

          {manageErr && (
            <p role="alert" className="text-xs font-medium text-[var(--bad)] mt-3 mb-0">
              {manageErr}
            </p>
          )}

          {manageRes && (
            <div className="mt-4 pt-4 border-t border-[var(--line)] space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-sm text-[var(--ink)] m-0 leading-relaxed flex-1 min-w-0">
                  {manageRes.reply}
                </p>
                {manageRes.actions.filter(
                  (a, idx) =>
                    !appliedActions[idx] &&
                    (a.type === 'add_task' || a.type === 'slice_task' || a.type === 'toggle_done'),
                ).length >= 2 && (
                  <button
                    type="button"
                    onClick={async () => {
                      for (let idx = 0; idx < manageRes.actions.length; idx++) {
                        const a = manageRes.actions[idx];
                        if (
                          !appliedActions[idx] &&
                          (a.type === 'add_task' || a.type === 'slice_task' || a.type === 'toggle_done')
                        ) {
                          await handleApplyAction(a, idx);
                        }
                      }
                    }}
                    className="min-h-[32px] px-3 rounded-md bg-[var(--accent)] text-[var(--panel)] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Apply all to Ledger
                  </button>
                )}
              </div>

              {manageRes.actions.length > 0 && (
                <ul className="list-none m-0 p-0 space-y-2">
                  {manageRes.actions.map((act, i) => {
                    const applied = Boolean(appliedActions[i]);
                    return (
                      <li
                        key={i}
                        className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-xs"
                      >
                        <div className="min-w-0 flex-1 text-[var(--ink)] font-medium">
                          {formatActionSummary(act)}
                        </div>
                        <button
                          type="button"
                          disabled={applied}
                          onClick={() => handleApplyAction(act, i)}
                          className={`inline-flex items-center gap-1 min-h-[34px] px-3 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                            applied
                              ? 'bg-[var(--soft)] text-[var(--good)] cursor-default'
                              : 'bg-[var(--accent)] text-[var(--panel)] hover:opacity-95'
                          }`}
                        >
                          {applied ? (
                            <>
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              Applied
                            </>
                          ) : act.type === 'start_pomodoro' ? (
                            <>
                              <Play className="w-3 h-3" aria-hidden="true" />
                              Start timer
                            </>
                          ) : act.type === 'slice_task' ? (
                            <>
                              <Scissors className="w-3 h-3" aria-hidden="true" />
                              Apply slice
                            </>
                          ) : (
                            'Apply'
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </section>

        {/* Column Right: Google Tasks Integration */}
        <section className="lg:col-span-6 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="font-display text-base font-semibold m-0 flex items-center gap-2">
                <ListTodo className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                Google Tasks
              </h2>
              <p className="text-xs text-[var(--muted)] mt-0.5 mb-0">
                View, complete, add, or import tasks between Google Tasks and your study ledger.
              </p>
            </div>
            {tasksToken && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenMasterPlanSync}
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-md bg-[var(--accent)] text-[var(--panel)] text-xs font-semibold hover:opacity-95 cursor-pointer"
                >
                  <ListTodo className="w-3.5 h-3.5" aria-hidden="true" />
                  Sync Master Plan
                </button>
                <button
                  type="button"
                  onClick={() => loadGoogleTasks()}
                  disabled={loadingTasks}
                  aria-label="Refresh Google Tasks"
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 rounded-md border border-[var(--line)] bg-[var(--soft)] text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingTasks ? 'animate-spin' : ''}`} aria-hidden="true" />
                  Refresh
                </button>
              </div>
            )}
          </div>

          {!tasksToken ? (
            <div className="rounded-lg border border-dashed border-[var(--line)] bg-[var(--bg)] p-5 text-center space-y-3">
              <p className="text-sm text-[var(--ink)] font-medium m-0">
                {user
                  ? 'Reconnect Google to sync your Master Plan into Google Tasks.'
                  : 'Sign in with Google to push your Master Plan tasks directly into Google Tasks.'}
              </p>
              <p className="text-xs text-[var(--muted)] m-0 max-w-sm mx-auto">
                Right after sign-in, a confirmation modal opens with your Dec 3–10 crunch, Winter Research &amp; Freund Stats WBS, and 2027 milestones ready to sync with due dates and duplicate-skipping.
              </p>
              <div className="pt-1 flex justify-center">
                <GoogleSignInButton
                  onClick={onSignIn}
                  label={user ? 'Reconnect Google Tasks' : 'Sign in with Google'}
                />
              </div>
              {tasksErr && (
                <p role="alert" className="text-xs text-[var(--warn)] m-0">
                  {tasksErr}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {/* List selector + target ledger track for one-click import */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={selectedListId}
                  onChange={(e) => {
                    setSelectedListId(e.target.value);
                    loadGoogleTasks(e.target.value);
                  }}
                  aria-label="Google Tasks list"
                  className="w-full min-w-0 min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-xs font-medium text-[var(--ink)]"
                >
                  {taskLists.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-[var(--muted)] whitespace-nowrap">Import to:</span>
                  <select
                    value={importTargetTrack}
                    onChange={(e) => setImportTargetTrack(e.target.value as QueueTrackId)}
                    aria-label="Ledger track for imported Google Tasks"
                    className="flex-1 min-w-0 min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-xs text-[var(--ink)]"
                  >
                    {QUEUE_TRACKS.map((tr) => (
                      <option key={tr} value={tr}>
                        {TR[tr].name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Add new Google Task form */}
              <form onSubmit={requestCreateGoogleTask} className="space-y-1.5">
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={200}
                    value={newGTitle}
                    onChange={(e) => setNewGTitle(e.target.value)}
                    placeholder="New Google Task title…"
                    aria-label="New Google Task title"
                    className="flex-1 min-w-0 min-h-[38px] px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-sm text-[var(--ink)]"
                  />
                  <button
                    type="submit"
                    disabled={!newGTitle.trim()}
                    className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-lg bg-[var(--accent)] text-[var(--panel)] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    Add
                  </button>
                </div>
                {newGTitle.trim() && (
                  <input
                    type="text"
                    maxLength={400}
                    value={newGNotes}
                    onChange={(e) => setNewGNotes(e.target.value)}
                    placeholder="Optional note…"
                    aria-label="New Google Task note"
                    className="w-full min-h-[34px] px-3 py-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-xs text-[var(--ink)]"
                  />
                )}
              </form>

              {tasksErr && (
                <p role="alert" className="text-xs font-medium text-[var(--bad)] m-0">
                  {tasksErr}
                </p>
              )}

              {/* Task items */}
              {loadingTasks && gTasks.length === 0 ? (
                <div className="py-6 text-center text-xs text-[var(--muted)]">Loading Google Tasks…</div>
              ) : gTasks.length === 0 ? (
                <div className="py-6 text-center text-xs text-[var(--muted)]">
                  No tasks in this list yet.
                </div>
              ) : (
                <ul className="list-none m-0 p-0 divide-y divide-[var(--line)] max-h-[380px] overflow-y-auto pr-1">
                  {gTasks.map((item) => {
                    const isDone = item.status === 'completed';
                    return (
                      <li key={item.id} className="py-2.5 flex items-start gap-2.5">
                        <label className="flex items-center justify-center min-w-[24px] min-h-[24px] pt-0.5 cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={isDone}
                            onChange={() => requestToggleGoogleTask(item)}
                            aria-label={`Toggle ${item.title} in Google Tasks`}
                            className="w-[17px] h-[17px] accent-[var(--accent)] cursor-pointer"
                          />
                        </label>

                        <div className="flex-1 min-w-0">
                          <div
                            className={`text-sm leading-snug break-words ${
                              isDone ? 'line-through text-[var(--muted)]' : 'text-[var(--ink)] font-medium'
                            }`}
                          >
                            {item.title}
                          </div>
                          {(item.notes || item.due) && (
                            <div className="text-xs text-[var(--muted)] mt-0.5 flex flex-wrap gap-x-2">
                              {item.due && (
                                <span className="font-mono-num">Due {item.due.slice(0, 10)}</span>
                              )}
                              {item.notes && <span className="truncate">{item.notes}</span>}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {!isDone && (
                            <button
                              type="button"
                              disabled={importingTaskId === item.id}
                              onClick={() => handleImportToLedger(item)}
                              title={`Import into ${TR[importTargetTrack].name} queue`}
                              className="inline-flex items-center gap-1 min-h-[30px] px-2 rounded-md border border-[var(--line)] bg-[var(--soft)] text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                            >
                              <span
                                className="w-1.5 h-1.5 rounded-[1px]"
                                style={{ backgroundColor: trackColor(importTargetTrack) }}
                                aria-hidden="true"
                              />
                              Import
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => requestDeleteGoogleTask(item)}
                            aria-label={`Delete ${item.title} from Google Tasks`}
                            className="min-w-[30px] min-h-[30px] inline-flex items-center justify-center rounded-md text-[var(--faint)] hover:text-[var(--bad)] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              <div className="pt-2 border-t border-[var(--line)] flex items-center justify-between text-[11px] text-[var(--muted)]">
                <span>
                  {gTasks.filter((t) => t.status !== 'completed').length} open ·{' '}
                  {gTasks.filter((t) => t.status === 'completed').length} done
                </span>
                <a
                  href="https://tasks.google.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline"
                >
                  Open Google Tasks
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              </div>
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || ''}
        description={pendingConfirm?.description || ''}
        confirmLabel={pendingConfirm?.confirmLabel}
        destructive={pendingConfirm?.destructive}
        busy={confirmBusy}
        onConfirm={executePendingConfirm}
        onCancel={() => {
          if (!confirmBusy) {
            pendingConfirm?.onCancelCallback?.();
            setPendingConfirm(null);
          }
        }}
      />
    </div>
  );
};
