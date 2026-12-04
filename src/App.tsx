import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Compass,
  Flame,
  ListTodo,
  Monitor,
  Moon,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Timer,
  WifiOff,
  X,
} from 'lucide-react';
import type { CalendarMode, PlanTrackId, ViewId } from './core/types';
import { ROADMAP, TR, trackColor } from './core/programData';
import {
  addDays,
  curWeek,
  DOW,
  dowOf,
  fmtDay,
  fmtJ,
  fmtJY,
  fmtRange,
  jalali,
  JM,
  MONL,
  today,
  weekNo,
  weekStart,
} from './core/dates';
import { periodOf } from './core/scheduler';
import { useLedgerStore } from './services/ledgerStore';
import { useTheme } from './hooks/useTheme';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { formatCountdown } from './hooks/useFloatingTimer';
import { FocusCenterView } from './components/FocusCenterView';
import { CoachView } from './components/CoachView';
import { CalendarView } from './components/CalendarView';
import { TasksView } from './components/TasksView';
import { PlanView } from './components/PlanView';
import { DataModal } from './components/DataModal';
import { MasterPlanGoogleSyncModal } from './components/MasterPlanGoogleSyncModal';
import { PWAInstallButton } from './components/PWAInstallButton';

const NAV_ITEMS: { id: ViewId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'focus', label: 'Focus', icon: Timer },
  { id: 'coach', label: 'Coach', icon: Sparkles },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'plan', label: 'Plan', icon: Compass },
];

function getInitialView(): ViewId {
  const hash = (window.location.hash || '').slice(1);
  if (hash === 'week' || hash === 'month' || hash === 'review' || hash === 'calendar') {
    return 'calendar';
  }
  if (hash === 'focus' || hash === 'today') return 'focus';
  if (hash === 'coach' || hash === 'tasks' || hash === 'plan') return hash;
  try {
    const saved = localStorage.getItem('pl-view');
    if (saved === 'focus' || saved === 'coach' || saved === 'tasks' || saved === 'calendar' || saved === 'plan') {
      return saved;
    }
  } catch {
    // ignore
  }
  return 'focus';
}

export default function App() {
  const [view, setView] = useState<ViewId>(getInitialView);
  const [calendarMode, setCalendarMode] = useState<CalendarMode>(() => {
    const h = (window.location.hash || '').slice(1);
    if (h === 'month') return 'month';
    if (h === 'review') return 'review';
    return 'week';
  });
  const [day, setDay] = useState<string>(() => today());
  const [week, setWeek] = useState<number>(() => Math.max(1, curWeek()));
  const [month, setMonth] = useState<string>(() => today().slice(0, 7));
  const [taskFilter, setTaskFilter] = useState<PlanTrackId>('quant');
  const [dataOpen, setDataOpen] = useState(false);
  const [masterSyncOpen, setMasterSyncOpen] = useState(false);
  const [masterSyncAutoTriggered, setMasterSyncAutoTriggered] = useState(false);
  const [masterBannerDismissed, setMasterBannerDismissed] = useState(false);
  const [googleTasksRefreshKey, setGoogleTasksRefreshKey] = useState(0);
  const [googleTasksPreferredListId, setGoogleTasksPreferredListId] = useState<string | undefined>(
    undefined,
  );
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [miniClock, setMiniClock] = useState('');

  const notify = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const id = window.setTimeout(() => setToastMsg(null), 3500);
    return () => window.clearTimeout(id);
  }, [toastMsg]);

  const { pref, cycleTheme } = useTheme();
  const isOnline = useOnlineStatus();
  const store = useLedgerStore(notify);

  // Immediately prompt the explicit Master Plan -> Google Tasks confirmation modal upon Google sign-in
  const lastPromptedTokenRef = React.useRef<string | null>(null);
  useEffect(() => {
    if (!store.tasksToken) {
      lastPromptedTokenRef.current = null;
      return;
    }
    if (lastPromptedTokenRef.current === store.tasksToken) return;
    lastPromptedTokenRef.current = store.tasksToken;
    setMasterSyncAutoTriggered(true);
    setMasterSyncOpen(true);
  }, [store.tasksToken]);

  // Persist active view
  useEffect(() => {
    try {
      localStorage.setItem('pl-view', view);
    } catch {
      // ignore
    }
  }, [view]);

  // Sidebar mini Pomodoro countdown ticker (works even when user navigates away from Focus tab)
  useEffect(() => {
    const t = store.state.timer;
    if (!t) {
      setMiniClock('');
      return;
    }
    const compute = () => {
      const now = t.pausedAt && t.pausedAt > 0 ? t.pausedAt : Date.now();
      const elapsed = Math.max(0, Math.floor((now - t.start - (t.accumulatedPausedMs || 0)) / 1000));
      const shown = t.targetSec > 0 ? Math.max(0, t.targetSec - elapsed) : elapsed;
      setMiniClock(formatCountdown(shown));
    };
    compute();
    if (t.pausedAt && t.pausedAt > 0) return;
    const id = window.setInterval(compute, 1000);
    return () => window.clearInterval(id);
  }, [store.state.timer]);

  const shiftPeriod = useCallback(
    (delta: number) => {
      if (view === 'focus') {
        setDay((d) => addDays(d, delta));
      } else if (view === 'calendar' && calendarMode === 'month') {
        setMonth((m) => {
          const y = Number(m.slice(0, 4));
          const mo = Number(m.slice(5));
          return new Date(Date.UTC(y, mo - 1 + delta, 1)).toISOString().slice(0, 7);
        });
      } else {
        setWeek((w) => w + delta);
      }
    },
    [view, calendarMode],
  );

  const jumpNow = useCallback(() => {
    const td = today();
    setDay(td);
    setWeek(Math.max(1, curWeek(td)));
    setMonth(td.slice(0, 7));
  }, []);

  // Desktop keyboard shortcuts (1-5 views, [ / ] step dates, t = Now)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key >= '1' && e.key <= '5') {
        const idx = Number(e.key) - 1;
        setView(NAV_ITEMS[idx].id);
      } else if (e.key === '[') {
        shiftPeriod(-1);
      } else if (e.key === ']') {
        shiftPeriod(1);
      } else if (e.key.toLowerCase() === 't') {
        jumpNow();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shiftPeriod, jumpNow]);

  const hasDateNav = view === 'focus' || view === 'calendar';

  let navTitle = '';
  let navSubtitle = '';
  if (view === 'focus') {
    const w = weekNo(day);
    const p = periodOf(w);
    navTitle = `${DOW[dowOf(day)]} ${fmtDay(day)} ${day.slice(0, 4)}`;
    navSubtitle = `${fmtJY(day)}${p ? ` · week ${w} · ${p.name}` : ''}`;
  } else if (view === 'calendar' && calendarMode === 'week') {
    const ws = weekStart(week);
    const we = addDays(ws, 6);
    const p = periodOf(week);
    navTitle = `Week ${week} · ${fmtRange(ws, we)}`;
    navSubtitle = `${fmtJ(ws)} to ${fmtJ(we)}${p ? ` · ${p.name}` : ' · before plan starts'}`;
  } else if (view === 'calendar' && calendarMode === 'month') {
    const y = Number(month.slice(0, 4));
    const mo = Number(month.slice(5));
    const first = `${month}-01`;
    const last = addDays(first, new Date(Date.UTC(y, mo, 0)).getUTCDate() - 1);
    navTitle = `${MONL[mo - 1]} ${y}`;
    navSubtitle = `${JM[jalali(first)[1] - 1]} and ${JM[jalali(last)[1] - 1]} ${jalali(last)[0]}`;
  } else if (view === 'calendar' && calendarMode === 'review') {
    const ws = weekStart(week);
    navTitle = `Review · week ${week}`;
    navSubtitle = fmtRange(ws, addDays(ws, 6));
  }

  const ThemeIcon = pref === 'light' ? Sun : pref === 'dark' ? Moon : Monitor;
  const themeLabel = pref === 'light' ? 'Light' : pref === 'dark' ? 'Dark' : 'System';

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--ink)] lg:flex">
      {/* Desktop / Windows Left Navigation Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 lg:sticky lg:top-0 lg:h-dvh border-r border-[var(--line)] bg-[var(--panel)] p-4">
        <div className="px-2 pt-1 pb-4 border-b border-[var(--line)]">
          <span className="font-display text-xl font-bold tracking-tight text-[var(--ink)] whitespace-nowrap">
            Program <span className="text-[var(--accent)]">Ledger</span>
          </span>
          <div className="flex items-center gap-2 mt-1.5 text-[11px] font-mono-num text-[var(--muted)]">
            <span className="font-semibold text-[var(--ink)]">L{store.gamification.level}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{store.gamification.rank}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-0.5 text-[var(--ink)]">
              <Flame className="w-3 h-3 text-[var(--xp)]" aria-hidden="true" />
              {store.gamification.streakDays}d
            </span>
          </div>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 py-4 space-y-1">
          {NAV_ITEMS.map((item, idx) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  setView(item.id);
                  window.scrollTo(0, 0);
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 min-h-[42px] rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                    : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--soft)]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </span>
                <span className="text-[11px] font-mono-num opacity-55">{idx + 1}</span>
              </button>
            );
          })}
        </nav>

        {store.state.timer && (
          <button
            type="button"
            onClick={() => setView('focus')}
            className="mb-3 w-full text-left p-2.5 rounded-lg border cursor-pointer"
            style={{
              borderColor: store.state.timer.mode === 'relax10' ? 'var(--relax)' : 'var(--accent)',
              backgroundColor:
                store.state.timer.mode === 'relax10' ? 'var(--relax-soft)' : 'var(--accent-soft)',
            }}
          >
            <div
              className="flex items-center justify-between text-xs font-medium"
              style={{
                color: store.state.timer.mode === 'relax10' ? 'var(--relax)' : 'var(--accent)',
              }}
            >
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-[2px]"
                  style={{ backgroundColor: trackColor(store.state.timer.track) }}
                  aria-hidden="true"
                />
                {store.state.timer.mode === 'relax10'
                  ? 'Relax 10m'
                  : TR[store.state.timer.track].name}
              </span>
              <span className="font-mono-num font-semibold">{miniClock}</span>
            </div>
          </button>
        )}

        <div className="pt-3 border-t border-[var(--line)] space-y-2">
          <PWAInstallButton compact />

          <button
            type="button"
            onClick={() => setDataOpen(true)}
            className="w-full flex items-center justify-between gap-2 px-3 min-h-[40px] rounded-lg border border-[var(--line)] bg-[var(--soft)] text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 truncate">
              {store.user ? (
                <Cloud className="w-3.5 h-3.5 text-[var(--good)] shrink-0" aria-hidden="true" />
              ) : (
                <CloudOff className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">
                {store.user ? 'Cloud sync on' : 'Sync & Data'}
              </span>
            </span>
            <span className="font-mono-num text-[var(--muted)] shrink-0">{store.idx.n}</span>
          </button>

          <button
            type="button"
            onClick={cycleTheme}
            className="w-full flex items-center justify-between gap-2 px-3 min-h-[38px] rounded-lg text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--soft)] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <ThemeIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Theme
            </span>
            <span>{themeLabel}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile / Android Compact Top Bar (<= 52px) */}
        <header className="lg:hidden sticky top-0 z-30 pt-safe bg-[var(--panel)]/95 backdrop-blur-sm border-b border-[var(--line)]">
          <div className="h-[52px] px-4 flex items-center justify-between gap-3">
            <span className="font-display text-lg font-bold tracking-tight text-[var(--ink)] whitespace-nowrap shrink-0">
              Program <span className="text-[var(--accent)]">Ledger</span>
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={cycleTheme}
                aria-label={`Switch theme (current: ${themeLabel})`}
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-md text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <ThemeIcon className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setDataOpen(true)}
                aria-label="Open Sync, Install and Data panel"
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-md text-[var(--ink)] cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        <main
          className={`flex-1 w-full mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24 lg:pb-12 ${
            view === 'focus'
              ? 'max-w-3xl'
              : view === 'calendar' && calendarMode === 'week'
                ? 'max-w-7xl'
                : 'max-w-5xl'
          }`}
        >
          {/* Contextual Date/Week/Month Stepper */}
          {hasDateNav ? (
            <div className="flex items-center gap-2 mb-5">
              <button
                type="button"
                onClick={() => shiftPeriod(-1)}
                aria-label="Previous"
                className="min-w-[40px] min-h-[38px] inline-flex items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--ink)] hover:border-[var(--accent)] transition-colors shrink-0 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>

              <div className="flex-1 min-w-0 text-center">
                <h1 className="font-display text-base sm:text-lg font-semibold leading-tight m-0 truncate">
                  {navTitle}
                </h1>
                <div className="text-xs text-[var(--muted)] truncate mt-0.5">{navSubtitle}</div>
              </div>

              <button
                type="button"
                onClick={jumpNow}
                className="min-h-[38px] px-3 rounded-lg border border-[var(--line)] bg-[var(--panel)] text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Now
              </button>

              <button
                type="button"
                onClick={() => shiftPeriod(1)}
                aria-label="Next"
                className="min-w-[40px] min-h-[38px] inline-flex items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--ink)] hover:border-[var(--accent)] transition-colors shrink-0 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="mb-5">
              <h1 className="font-display text-xl font-bold m-0">
                {view === 'coach'
                  ? 'Study Coach & Google Tasks'
                  : view === 'tasks'
                    ? 'Tasks & Week Slices'
                    : 'Master Development Plan (2026–2027)'}
              </h1>
            </div>
          )}

          {/* Compact Master Plan -> Google Tasks Sync Strip */}
          {!masterBannerDismissed && (
            <div className="mb-4 rounded-lg border border-[var(--accent)]/35 bg-[var(--accent-soft)]/45 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 min-w-0 text-xs text-[var(--ink)]">
                <ListTodo className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <strong>Week 1 Master Plan Active</strong> (Dec 4, 2026 – Nov 2027):{' '}
                  {store.tasksToken
                    ? 'Google connected — push your updated plan tasks into Google Tasks.'
                    : 'Sign in with Google to push all updated plan tasks into Google Tasks.'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {store.tasksToken ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMasterSyncAutoTriggered(false);
                      setMasterSyncOpen(true);
                    }}
                    className="min-h-[32px] px-3 rounded-md bg-[var(--accent)] text-[var(--panel)] text-xs font-semibold hover:opacity-95 whitespace-nowrap cursor-pointer"
                  >
                    Sync to Google Tasks
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={store.handleSignIn}
                    className="min-h-[32px] px-3 rounded-md bg-[var(--accent)] text-[var(--panel)] text-xs font-semibold hover:opacity-95 whitespace-nowrap cursor-pointer"
                  >
                    Sign in &amp; Sync Google Tasks
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMasterBannerDismissed(true)}
                  aria-label="Dismiss Master Plan sync banner"
                  className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {view === 'focus' && (
            <FocusCenterView
              day={day}
              idx={store.idx}
              schedule={store.schedule}
              doneMap={store.state.progress.done}
              priorMap={store.state.progress.prior}
              settings={store.state.settings}
              budgets={store.state.budgets}
              custom={store.state.custom}
              weekPlans={store.state.weekPlans}
              timer={store.state.timer}
              gamification={store.gamification}
              onAddSession={store.addSession}
              onUpdateSession={store.updateSessionAssignment}
              onDeleteSession={store.deleteSession}
              onStartTimer={store.startTimer}
              onTogglePauseTimer={store.togglePauseTimer}
              onClearTimer={store.clearTimer}
              notify={notify}
            />
          )}

          {view === 'coach' && (
            <CoachView
              user={store.user}
              tasksToken={store.tasksToken}
              onSignIn={store.handleSignIn}
              onClearTasksToken={store.clearTasksAccessToken}
              idx={store.idx}
              schedule={store.schedule}
              doneMap={store.state.progress.done}
              settings={store.state.settings}
              budgets={store.state.budgets}
              custom={store.state.custom}
              weekPlans={store.state.weekPlans}
              gamification={store.gamification}
              onAddCustomTask={store.addCustomTask}
              onToggleDone={store.toggleTaskDone}
              onSaveTaskSlices={store.saveTaskSlices}
              onSaveWeekPlan={store.saveWeekPlan}
              onStartTimer={store.startTimer}
              onJumpToFocus={() => setView('focus')}
              onOpenMasterPlanSync={() => {
                setMasterSyncAutoTriggered(false);
                setMasterSyncOpen(true);
              }}
              googleTasksRefreshKey={googleTasksRefreshKey}
              googleTasksPreferredListId={googleTasksPreferredListId}
              notify={notify}
            />
          )}

          {view === 'calendar' && (
            <CalendarView
              mode={calendarMode}
              onModeChange={setCalendarMode}
              week={week}
              onSelectWeek={setWeek}
              month={month}
              idx={store.idx}
              schedule={store.schedule}
              doneMap={store.state.progress.done}
              priorMap={store.state.progress.prior}
              settings={store.state.settings}
              budgets={store.state.budgets}
              reviews={store.state.reviews}
              custom={store.state.custom}
              taskSlices={store.state.taskSlices}
              weekPlans={store.state.weekPlans}
              onToggleDone={store.toggleTaskDone}
              onSaveTaskSlices={store.saveTaskSlices}
              onSaveWeekPlan={store.saveWeekPlan}
              onMoveTaskToDate={store.moveTaskToDate}
              onDeleteCustom={store.deleteCustomTask}
              onSaveWeekBudget={store.saveWeekBudget}
              onSaveReview={store.saveWeekReview}
              onStartTimer={store.startTimer}
              onJumpToFocus={() => setView('focus')}
              notify={notify}
            />
          )}

          {view === 'tasks' && (
            <TasksView
              filter={taskFilter}
              onFilterChange={setTaskFilter}
              idx={store.idx}
              schedule={store.schedule}
              doneMap={store.state.progress.done}
              priorMap={store.state.progress.prior}
              custom={store.state.custom}
              taskSlices={store.state.taskSlices}
              weekPlans={store.state.weekPlans}
              onToggleDone={store.toggleTaskDone}
              onSaveTaskSlices={store.saveTaskSlices}
              onMoveTaskToDate={store.moveTaskToDate}
              onAddCustomTask={store.addCustomTask}
              onDeleteCustom={store.deleteCustomTask}
              notify={notify}
            />
          )}

          {view === 'plan' && (
            <PlanView
              idx={store.idx}
              schedule={store.schedule}
              baseline={store.baseline}
              doneMap={store.state.progress.done}
              settings={store.state.settings}
              budgets={store.state.budgets}
              onWeeklyChange={store.setWeeklyHours}
              onTagMapChange={store.setTagMapping}
            />
          )}

          <footer className="mt-10 pt-4 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--muted)]">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setDataOpen(true)}
                className="text-[var(--accent)] font-medium hover:underline cursor-pointer"
              >
                Import Focusmeter / Export CSV
              </button>
              <span aria-hidden="true">·</span>
              <span>
                {store.idx.n} {store.idx.n === 1 ? 'session' : 'sessions'} ·{' '}
                {store.user ? 'Synced to cloud' : 'Saved on device'}
              </span>
            </div>
            <span>
              Quant lessons:{' '}
              <a
                href={ROADMAP}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--accent)] hover:underline"
              >
                roadmap page
              </a>
            </span>
          </footer>
        </main>
      </div>

      {/* Mobile / Android Bottom Thumb-Zone Tab Bar (60px + safe area) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 pb-safe bg-[var(--panel)]/95 backdrop-blur-md border-t border-[var(--line)]"
      >
        <div className="grid grid-cols-5 h-[60px]">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  setView(item.id);
                  window.scrollTo(0, 0);
                }}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors cursor-pointer ${
                  active ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="text-[11px] font-medium leading-none whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Offline Banner */}
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-[72px] lg:bottom-4 left-4 z-50 inline-flex items-center gap-2 rounded-md bg-[var(--warn)] text-white px-3 py-1.5 text-xs font-medium shadow-md"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Offline mode — changes stored locally
        </div>
      )}

      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 -translate-x-1/2 bottom-[76px] lg:bottom-5 z-50 rounded-md bg-[var(--ink)] text-[var(--bg)] px-4 py-2.5 text-xs sm:text-sm font-medium shadow-lg max-w-[calc(100%-32px)] text-center"
        >
          {toastMsg}
        </div>
      )}

      <DataModal
        open={dataOpen}
        onClose={() => setDataOpen(false)}
        user={store.user}
        tasksToken={store.tasksToken}
        state={store.state}
        idx={store.idx}
        custom={store.state.custom}
        onSignIn={store.handleSignIn}
        onSignOut={store.handleSignOut}
        onOpenMasterPlanSync={() => {
          setMasterSyncAutoTriggered(false);
          setMasterSyncOpen(true);
        }}
        onImportSessions={store.importSessions}
        onRestoreBackup={store.restoreFullBackup}
        onResetLocal={store.resetLocalDemo}
        notify={notify}
      />

      <MasterPlanGoogleSyncModal
        open={masterSyncOpen}
        tasksToken={store.tasksToken}
        autoTriggered={masterSyncAutoTriggered}
        onClose={() => setMasterSyncOpen(false)}
        onClearTasksToken={store.clearTasksAccessToken}
        onSyncComplete={(targetListId) => {
          setGoogleTasksPreferredListId(targetListId);
          setGoogleTasksRefreshKey((k) => k + 1);
          setMasterBannerDismissed(true);
        }}
        notify={notify}
      />
    </div>
  );
}
