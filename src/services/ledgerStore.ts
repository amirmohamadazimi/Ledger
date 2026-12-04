import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  clearTasksAccessToken,
  db,
  formatSignInError,
  handleFirestoreError,
  initNativeAuthListener,
  OperationType,
  signInWithGoogle,
  signOutUser,
  subscribeTasksToken,
  testConnection,
} from './firebase';
import type {
  ActiveTimer,
  FocusSession,
  LedgerState,
  PlanTrackId,
  QueueTrackId,
  TaskDef,
  TaskSlicesMap,
  TimerMode,
  TrackId,
  WeekBudgetOverride,
  WeekDayAssignments,
  WeekDayPlansMap,
  WeekReviewEntry,
} from '../core/types';
import {
  BASE_WEEKLY,
  baseProgress,
  DEFAULT_MASTER_SLICES,
  DEFAULT_MASTER_WEEK_PLANS,
  PLAN_TRACKS,
} from '../core/programData';
import { MASTER_PLAN_VERSION } from '../core/masterPlanSync';
import { getBaselineSchedule, makeSchedule, reindexSessions, resolveTask } from '../core/scheduler';
import { computeGamification } from '../core/gamification';
import { curWeek } from '../core/dates';
import { planCrossWeekTaskMove, type CrossWeekMovePlan } from '../core/weekBoard';

const LOCAL_KEY = 'pl-ledger-v3';
const LEGACY_KEY = 'pl-ledger-v2';
const MASTER_PLAN_FLAG_KEY = 'pl-master-plan-version';

function cloneMasterSlices(): TaskSlicesMap {
  const out: TaskSlicesMap = {};
  for (const [k, v] of Object.entries(DEFAULT_MASTER_SLICES)) {
    out[k] = { ...v };
  }
  return out;
}

function cloneMasterWeekPlans(): WeekDayPlansMap {
  const out: WeekDayPlansMap = {};
  for (const [k, v] of Object.entries(DEFAULT_MASTER_WEEK_PLANS)) {
    out[k] = { ...v };
  }
  return out;
}

function createInitialLocalState(): LedgerState {
  return {
    sessions: {},
    progress: baseProgress(),
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    reviews: {},
    custom: [],
    taskSlices: cloneMasterSlices(),
    weekPlans: cloneMasterWeekPlans(),
    timer: null,
  };
}

function normalizeTimer(raw: Partial<ActiveTimer> | null | undefined): ActiveTimer | null {
  if (!raw || !raw.start) return null;
  const mode: TimerMode =
    raw.mode === 'focus50' || raw.mode === 'relax10' || raw.mode === 'stopwatch'
      ? raw.mode
      : 'focus50';
  const targetSec =
    typeof raw.targetSec === 'number'
      ? raw.targetSec
      : mode === 'focus50'
        ? 3000
        : mode === 'relax10'
          ? 600
          : 0;
  return {
    track: (raw.track || (mode === 'relax10' ? 'relax' : 'quant')) as TrackId,
    task: String(raw.task || ''),
    note: String(raw.note || ''),
    start: Number(raw.start),
    mode,
    targetSec,
    pausedAt: typeof raw.pausedAt === 'number' && raw.pausedAt > 0 ? raw.pausedAt : null,
    accumulatedPausedMs: Number(raw.accumulatedPausedMs) || 0,
  };
}

function loadLocalState(): LedgerState {
  try {
    const raw = localStorage.getItem(LOCAL_KEY) || localStorage.getItem(LEGACY_KEY);
    if (!raw) {
      localStorage.setItem(MASTER_PLAN_FLAG_KEY, MASTER_PLAN_VERSION);
      return createInitialLocalState();
    }
    const parsed = JSON.parse(raw) as Partial<LedgerState>;
    const appliedVersion = localStorage.getItem(MASTER_PLAN_FLAG_KEY);
    const needsMasterUpgrade = appliedVersion !== MASTER_PLAN_VERSION;

    const existingDone = { ...(parsed.progress?.done || {}) };
    if (needsMasterUpgrade) {
      // Remove legacy auto-checked baseline IDs so the user controls completion directly
      delete existingDone['bank-py-sql'];
      delete existingDone['bank-mit401'];
      delete existingDone['bank-fr15'];
    }

    const existingWeekly = parsed.settings?.weekly || BASE_WEEKLY;
    const upgradedWeekly =
      needsMasterUpgrade && existingWeekly === 16 ? BASE_WEEKLY : existingWeekly;

    const existingSlices =
      parsed.taskSlices && typeof parsed.taskSlices === 'object' ? parsed.taskSlices : {};
    const mergedSlices = needsMasterUpgrade
      ? cloneMasterSlices()
      : existingSlices;

    const existingWeekPlans =
      parsed.weekPlans && typeof parsed.weekPlans === 'object' ? parsed.weekPlans : {};
    const mergedWeekPlans = needsMasterUpgrade
      ? { ...existingWeekPlans, ...cloneMasterWeekPlans() }
      : existingWeekPlans;

    // Strip stale synthetic seed sessions on v2 upgrade while keeping every real user session
    const rawSessions = parsed.sessions || {};
    const cleanedSessions = needsMasterUpgrade
      ? Object.fromEntries(
          Object.entries(rawSessions).filter(([, s]) => s && s.src !== 'seed'),
        )
      : rawSessions;

    if (needsMasterUpgrade) {
      localStorage.setItem(MASTER_PLAN_FLAG_KEY, MASTER_PLAN_VERSION);
    }

    return {
      sessions: cleanedSessions,
      progress: {
        done: existingDone,
        prior: parsed.progress?.prior || {},
      },
      settings: {
        weekly: upgradedWeekly,
        tagMap: parsed.settings?.tagMap || {},
      },
      budgets: parsed.budgets || {},
      reviews: parsed.reviews || {},
      custom: Array.isArray(parsed.custom) ? parsed.custom : [],
      taskSlices: mergedSlices,
      weekPlans: mergedWeekPlans,
      timer: normalizeTimer(parsed.timer),
    };
  } catch {
    return createInitialLocalState();
  }
}

function saveLocalState(state: LedgerState): void {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota issues in private browsing
  }
}

function sanitizeId(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return clean || `s${Date.now().toString(36)}`;
}

export function useLedgerStore(notify: (msg: string) => void) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [tasksToken, setTasksToken] = useState<string | null>(null);
  const [state, setState] = useState<LedgerState>(() => loadLocalState());
  const userDocEnsuredRef = useRef<string | null>(null);

  // Boot Firestore connectivity check and native Android auth return listener
  useEffect(() => {
    testConnection();
    initNativeAuthListener(({ accessToken }) => {
      notify(
        accessToken
          ? 'Signed in. Cloud sync and Google Tasks are connected.'
          : 'Signed in. Syncing ledger across your devices.',
      );
    });
  }, [notify]);

  // Subscribe to in-memory Google Tasks OAuth token
  useEffect(() => {
    return subscribeTasksToken(setTasksToken);
  }, []);

  // Persist local mode changes immediately
  useEffect(() => {
    if (!user) {
      saveLocalState(state);
    }
  }, [state, user]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (!u) {
        userDocEnsuredRef.current = null;
        setState(loadLocalState());
      }
    });
    return unsub;
  }, []);

  // Ensure root /users/{uid} doc exists before subcollection reads/writes
  const ensureUserDoc = useCallback(
    async (uid: string, initial?: LedgerState): Promise<void> => {
      if (userDocEnsuredRef.current === uid) return;
      const ref = doc(db, 'users', uid);
      try {
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          const seed = initial || loadLocalState();
          await setDoc(ref, {
            ownerId: uid,
            weeklyHours: Math.min(80, Math.max(1, seed.settings.weekly || BASE_WEEKLY)),
            tagMap: seed.settings.tagMap || {},
            doneTasks: seed.progress.done || {},
            priorHours: seed.progress.prior || {},
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        userDocEnsuredRef.current = uid;
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
      }
    },
    [],
  );

  // Attach real-time Firestore listeners when authenticated
  useEffect(() => {
    if (!authReady || !user) return;
    if (!user.emailVerified) return;

    let cancelled = false;
    const unsubs: (() => void)[] = [];
    setSyncing(true);

    const uid = user.uid;

    (async () => {
      try {
        await ensureUserDoc(uid);
        if (cancelled) return;

        // 1. User root ledger doc
        unsubs.push(
          onSnapshot(
            doc(db, 'users', uid),
            (snap) => {
              if (!snap.exists()) return;
              const d = snap.data();
              setState((prev) => ({
                ...prev,
                settings: {
                  weekly: typeof d.weeklyHours === 'number' ? d.weeklyHours : BASE_WEEKLY,
                  tagMap: (d.tagMap || {}) as Record<string, TrackId>,
                },
                progress: {
                  done: (d.doneTasks || {}) as Record<string, number>,
                  prior: (d.priorHours || {}) as Record<string, number>,
                },
              }));
              setSyncing(false);
            },
            (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`),
          ),
        );

        // 2. Focus & Relax sessions
        const sessQ = query(collection(db, 'users', uid, 'sessions'), where('ownerId', '==', uid));
        unsubs.push(
          onSnapshot(
            sessQ,
            (snap) => {
              const next: Record<string, FocusSession> = {};
              snap.docs.forEach((d) => {
                const x = d.data();
                const startEpoch = Number(x.startEpoch) || 0;
                const focusSec = Number(x.focusSec) || 0;
                next[d.id] = {
                  key: d.id,
                  month: String(x.month || ''),
                  s: startEpoch,
                  e: Number(x.endEpoch) || startEpoch + focusSec,
                  tz: Number(x.tzOffsetMin) || 0,
                  type: x.type === 'rest' ? 'rest' : 'work',
                  tag: String(x.tag || ''),
                  track: (x.track || '') as TrackId | '',
                  task: String(x.taskId || ''),
                  done: Boolean(x.done),
                  stop: Boolean(x.stopped),
                  target: Number(x.targetSec) || focusSec,
                  paused: Number(x.pausedSec) || 0,
                  focus: focusSec,
                  blocks: [[startEpoch, focusSec]],
                  note: String(x.note || ''),
                  src: (x.source || 'typed') as FocusSession['src'],
                };
              });
              setState((prev) => ({ ...prev, sessions: next }));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/sessions`),
          ),
        );

        // 3. Active Pomodoro/Relax timer
        unsubs.push(
          onSnapshot(
            doc(db, 'users', uid, 'timers', 'current'),
            (snap) => {
              if (!snap.exists()) {
                setState((prev) => ({ ...prev, timer: null }));
                return;
              }
              const d = snap.data();
              setState((prev) => ({
                ...prev,
                timer: d.startMs
                  ? normalizeTimer({
                      track: (d.track || 'quant') as TrackId,
                      task: String(d.taskId || ''),
                      note: String(d.note || ''),
                      start: Number(d.startMs),
                      mode: d.mode as TimerMode,
                      targetSec: Number(d.targetSec),
                      pausedAt: Number(d.pausedAtMs) || null,
                      accumulatedPausedMs: Number(d.accumulatedPausedMs) || 0,
                    })
                  : null,
              }));
            },
            (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/timers/current`),
          ),
        );

        // 4. Weekly budget overrides
        const budQ = query(collection(db, 'users', uid, 'budgets'), where('ownerId', '==', uid));
        unsubs.push(
          onSnapshot(
            budQ,
            (snap) => {
              const next: Record<string, WeekBudgetOverride> = {};
              snap.docs.forEach((d) => {
                const x = d.data();
                next[d.id] = {
                  quant: Number(x.quant) || 0,
                  uni: Number(x.uni) || 0,
                  scf: Number(x.scf) || 0,
                  res: Number(x.res) || 0,
                  ai: Number(x.ai) || 0,
                  career: Number(x.career) || 0,
                };
              });
              setState((prev) => ({ ...prev, budgets: next }));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/budgets`),
          ),
        );

        // 5. Weekly reviews
        const revQ = query(collection(db, 'users', uid, 'reviews'), where('ownerId', '==', uid));
        unsubs.push(
          onSnapshot(
            revQ,
            (snap) => {
              const next: Record<string, WeekReviewEntry> = {};
              snap.docs.forEach((d) => {
                const x = d.data();
                const updatedMs =
                  x.updatedAt && typeof x.updatedAt.toMillis === 'function'
                    ? x.updatedAt.toMillis()
                    : undefined;
                next[d.id] = {
                  week: d.id,
                  done: String(x.done || ''),
                  slipped: String(x.slipped || ''),
                  mistakes: String(x.mistakes || ''),
                  recs: String(x.recs || ''),
                  updated: updatedMs,
                };
              });
              setState((prev) => ({ ...prev, reviews: next }));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/reviews`),
          ),
        );

        // 6. Custom tasks
        const customQ = query(
          collection(db, 'users', uid, 'customTasks'),
          where('ownerId', '==', uid),
        );
        unsubs.push(
          onSnapshot(
            customQ,
            (snap) => {
              const list: TaskDef[] = snap.docs
                .map((d) => {
                  const x = d.data();
                  const createdMs =
                    x.createdAt && typeof x.createdAt.toMillis === 'function'
                      ? x.createdAt.toMillis()
                      : 0;
                  return {
                    id: d.id,
                    t: String(x.title || ''),
                    h: Number(x.hours) || 1,
                    track: (x.track || 'quant') as QueueTrackId,
                    grp: String(x.groupName || 'Yours'),
                    custom: true,
                    created: createdMs,
                  };
                })
                .sort((a, b) => (b.created || 0) - (a.created || 0));
              setState((prev) => ({ ...prev, custom: list }));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/customTasks`),
          ),
        );

        // 7. Cross-week task hour slices
        const sliceQ = query(
          collection(db, 'users', uid, 'taskSlices'),
          where('ownerId', '==', uid),
        );
        unsubs.push(
          onSnapshot(
            sliceQ,
            (snap) => {
              const next: TaskSlicesMap = {};
              snap.docs.forEach((d) => {
                const x = d.data();
                const rawWeeks = (x.weeks || {}) as Record<string, unknown>;
                const cleanWeeks: Record<number, number> = {};
                Object.keys(rawWeeks).forEach((k) => {
                  const wNum = Number(k);
                  const h = Number(rawWeeks[k]);
                  if (Number.isInteger(wNum) && wNum >= 1 && wNum <= 160 && Number.isFinite(h) && h > 0) {
                    cleanWeeks[wNum] = h;
                  }
                });
                if (Object.keys(cleanWeeks).length > 0 || d.id in DEFAULT_MASTER_SLICES) {
                  next[d.id] = cleanWeeks;
                }
              });
              setState((prev) => ({ ...prev, taskSlices: next }));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/taskSlices`),
          ),
        );

        // 8. Week Controller day-of-week task plans
        const planQ = query(
          collection(db, 'users', uid, 'weekPlans'),
          where('ownerId', '==', uid),
        );
        unsubs.push(
          onSnapshot(
            planQ,
            (snap) => {
              const next: WeekDayPlansMap = {};
              snap.docs.forEach((d) => {
                const x = d.data();
                const raw = (x.assignments || {}) as Record<string, unknown>;
                const clean: WeekDayAssignments = {};
                Object.entries(raw).forEach(([tid, dayVal]) => {
                  if (
                    /^[a-zA-Z0-9_-]{1,64}$/.test(tid) &&
                    typeof dayVal === 'string' &&
                    /^\d{4}-\d{2}-\d{2}$/.test(dayVal)
                  ) {
                    clean[tid] = dayVal;
                  }
                });
                if (Object.keys(clean).length > 0 || d.id in DEFAULT_MASTER_WEEK_PLANS) {
                  next[d.id] = clean;
                }
              });
              setState((prev) => ({ ...prev, weekPlans: next }));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/weekPlans`),
          ),
        );
      } catch {
        setSyncing(false);
      }
    })();

    return () => {
      cancelled = true;
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, user, ensureUserDoc]);

  // Derived index, schedule, baseline, and gamification summary
  const idx = useMemo(
    () => reindexSessions(state.sessions, state.settings.tagMap),
    [state.sessions, state.settings.tagMap],
  );

  // Merge Master Plan default slices & Dec 3–10 day plans whenever no explicit cloud/local override exists yet
  const effectiveTaskSlices = useMemo<TaskSlicesMap>(
    () => ({ ...DEFAULT_MASTER_SLICES, ...state.taskSlices }),
    [state.taskSlices],
  );

  const effectiveWeekPlans = useMemo<WeekDayPlansMap>(() => {
    const merged: WeekDayPlansMap = { ...state.weekPlans };
    for (const [ws, plan] of Object.entries(DEFAULT_MASTER_WEEK_PLANS)) {
      if (!(ws in merged)) {
        merged[ws] = plan;
      }
    }
    return merged;
  }, [state.weekPlans]);

  const effectiveState = useMemo<LedgerState>(
    () => ({
      ...state,
      taskSlices: effectiveTaskSlices,
      weekPlans: effectiveWeekPlans,
    }),
    [state, effectiveTaskSlices, effectiveWeekPlans],
  );

  const schedule = useMemo(
    () =>
      makeSchedule({
        fromW: Math.max(1, curWeek()),
        done: state.progress.done,
        prior: state.progress.prior,
        idx,
        settings: state.settings,
        budgets: state.budgets,
        custom: state.custom,
        taskSlices: effectiveTaskSlices,
        live: true,
      }),
    [state.progress, idx, state.settings, state.budgets, state.custom, effectiveTaskSlices],
  );

  const baseline = useMemo(() => getBaselineSchedule(), []);

  const gamification = useMemo(
    () =>
      computeGamification({
        idx,
        doneMap: state.progress.done,
        taskSlices: effectiveTaskSlices,
      }),
    [idx, state.progress.done, effectiveTaskSlices],
  );

  // --- Mutations ---
  const addSession = useCallback(
    async (session: FocusSession) => {
      let key = sanitizeId(session.key);
      while (state.sessions[key]) key = `${key}x`.slice(0, 64);
      const finalSession: FocusSession = { ...session, key };

      setState((prev) => ({
        ...prev,
        sessions: { ...prev.sessions, [key]: finalSession },
      }));

      if (user && user.emailVerified) {
        const path = `users/${user.uid}/sessions/${key}`;
        try {
          await ensureUserDoc(user.uid);
          await setDoc(doc(db, 'users', user.uid, 'sessions', key), {
            ownerId: user.uid,
            key,
            month: finalSession.month,
            startEpoch: finalSession.s,
            endEpoch: Math.max(finalSession.s, finalSession.e),
            tzOffsetMin: finalSession.tz,
            type: finalSession.type,
            tag: finalSession.tag.slice(0, 80),
            track: finalSession.track,
            taskId: finalSession.task.slice(0, 64),
            focusSec: Math.min(86400, Math.max(0, finalSession.focus)),
            pausedSec: Math.min(86400, Math.max(0, finalSession.paused)),
            targetSec: Math.min(86400, Math.max(0, finalSession.target)),
            done: Boolean(finalSession.done),
            stopped: Boolean(finalSession.stop),
            note: finalSession.note.slice(0, 300),
            source: finalSession.src,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      }
    },
    [state.sessions, user, ensureUserDoc],
  );

  const updateSessionAssignment = useCallback(
    async (key: string, patch: { track?: TrackId; task?: string; note?: string }) => {
      const existing = state.sessions[key];
      if (!existing) return;
      const nextTrack = patch.track !== undefined ? patch.track : existing.track;
      const nextTask = patch.task !== undefined ? patch.task : existing.task;
      const nextNote = patch.note !== undefined ? patch.note.slice(0, 300) : existing.note;

      setState((prev) => ({
        ...prev,
        sessions: {
          ...prev.sessions,
          [key]: { ...existing, track: nextTrack, task: nextTask, note: nextNote },
        },
      }));

      if (user && user.emailVerified) {
        const path = `users/${user.uid}/sessions/${key}`;
        try {
          await ensureUserDoc(user.uid);
          await updateDoc(doc(db, 'users', user.uid, 'sessions', key), {
            track: nextTrack,
            taskId: nextTask.slice(0, 64),
            note: nextNote,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      }
    },
    [state.sessions, user, ensureUserDoc],
  );

  const deleteSession = useCallback(
    async (key: string) => {
      setState((prev) => {
        const next = { ...prev.sessions };
        delete next[key];
        return { ...prev, sessions: next };
      });
      if (user && user.emailVerified) {
        const path = `users/${user.uid}/sessions/${key}`;
        try {
          await ensureUserDoc(user.uid);
          await deleteDoc(doc(db, 'users', user.uid, 'sessions', key));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      }
    },
    [user, ensureUserDoc],
  );

  const importSessions = useCallback(
    async (incoming: FocusSession[]): Promise<{ added: number; kept: number }> => {
      let added = 0;
      let kept = 0;
      const nextSessions = { ...state.sessions };
      const toCreate: FocusSession[] = [];

      incoming.forEach((s) => {
        const key = sanitizeId(s.key);
        if (nextSessions[key]) {
          kept++;
        } else {
          added++;
          const normalized: FocusSession = { ...s, key };
          nextSessions[key] = normalized;
          toCreate.push(normalized);
        }
      });

      setState((prev) => ({ ...prev, sessions: nextSessions }));

      if (user && user.emailVerified && toCreate.length > 0) {
        await ensureUserDoc(user.uid);
        for (let i = 0; i < toCreate.length; i += 400) {
          const chunk = toCreate.slice(i, i + 400);
          const batch = writeBatch(db);
          chunk.forEach((s) => {
            batch.set(doc(db, 'users', user.uid, 'sessions', s.key), {
              ownerId: user.uid,
              key: s.key,
              month: s.month,
              startEpoch: s.s,
              endEpoch: Math.max(s.s, s.e),
              tzOffsetMin: s.tz,
              type: s.type,
              tag: s.tag.slice(0, 80),
              track: s.track,
              taskId: s.task.slice(0, 64),
              focusSec: Math.min(86400, Math.max(0, s.focus)),
              pausedSec: Math.min(86400, Math.max(0, s.paused)),
              targetSec: Math.min(86400, Math.max(0, s.target)),
              done: Boolean(s.done),
              stopped: Boolean(s.stop),
              note: s.note.slice(0, 300),
              source: 'focusmeter',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
          try {
            await batch.commit();
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/sessions`);
          }
        }
      }

      return { added, kept };
    },
    [state.sessions, user, ensureUserDoc],
  );

  const toggleTaskDone = useCallback(
    async (taskId: string, done: boolean) => {
      const nextDone = { ...state.progress.done };
      if (done) nextDone[taskId] = Date.now();
      else delete nextDone[taskId];

      setState((prev) => ({
        ...prev,
        progress: { ...prev.progress, done: nextDone },
      }));

      if (user && user.emailVerified) {
        const path = `users/${user.uid}`;
        try {
          await ensureUserDoc(user.uid);
          await updateDoc(doc(db, 'users', user.uid), {
            doneTasks: nextDone,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      }
    },
    [state.progress.done, user, ensureUserDoc],
  );

  const saveTaskSlices = useCallback(
    async (taskId: string, weeks: Record<number, number>) => {
      const cleanId = sanitizeId(taskId);
      const cleanWeeks: Record<number, number> = {};
      const firestoreWeeks: Record<string, number> = {};
      Object.entries(weeks).forEach(([wStr, hVal]) => {
        const wNum = Number(wStr);
        const h = Number(hVal);
        if (Number.isInteger(wNum) && wNum >= 1 && wNum <= 160 && Number.isFinite(h) && h > 0) {
          const rounded = Math.round(h * 4) / 4;
          cleanWeeks[wNum] = rounded;
          firestoreWeeks[String(wNum)] = rounded;
        }
      });

      const hasAny = Object.keys(cleanWeeks).length > 0;
      const keepDoc = hasAny || cleanId in DEFAULT_MASTER_SLICES;
      const existed = cleanId in state.taskSlices;

      setState((prev) => {
        const next = { ...prev.taskSlices };
        if (keepDoc) next[cleanId] = cleanWeeks;
        else delete next[cleanId];
        return { ...prev, taskSlices: next };
      });

      if (user && user.emailVerified) {
        const path = `users/${user.uid}/taskSlices/${cleanId}`;
        try {
          await ensureUserDoc(user.uid);
          const ref = doc(db, 'users', user.uid, 'taskSlices', cleanId);
          if (!keepDoc) {
            if (existed) await deleteDoc(ref);
          } else if (existed) {
            await updateDoc(ref, {
              weeks: firestoreWeeks,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(ref, {
              ownerId: user.uid,
              taskId: cleanId,
              weeks: firestoreWeeks,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, path);
        }
      }
    },
    [state.taskSlices, user, ensureUserDoc],
  );

  const saveWeekPlan = useCallback(
    async (weekStartDay: string, assignments: WeekDayAssignments) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStartDay)) return;
      const clean: WeekDayAssignments = {};
      let count = 0;
      for (const [tid, dayVal] of Object.entries(assignments || {})) {
        if (count >= 100) break;
        if (
          /^[a-zA-Z0-9_-]{1,64}$/.test(tid) &&
          typeof dayVal === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(dayVal)
        ) {
          clean[tid] = dayVal;
          count++;
        }
      }

      const hasAny = count > 0;
      const keepDoc = hasAny || weekStartDay in DEFAULT_MASTER_WEEK_PLANS;
      const existed = weekStartDay in state.weekPlans;

      setState((prev) => {
        const next = { ...prev.weekPlans };
        if (keepDoc) next[weekStartDay] = clean;
        else delete next[weekStartDay];
        return { ...prev, weekPlans: next };
      });

      if (user && user.emailVerified) {
        const path = `users/${user.uid}/weekPlans/${weekStartDay}`;
        try {
          await ensureUserDoc(user.uid);
          const ref = doc(db, 'users', user.uid, 'weekPlans', weekStartDay);
          if (!keepDoc) {
            if (existed) await deleteDoc(ref);
          } else if (existed) {
            await updateDoc(ref, {
              assignments: clean,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(ref, {
              ownerId: user.uid,
              weekStart: weekStartDay,
              assignments: clean,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, path);
        }
      }
    },
    [state.weekPlans, user, ensureUserDoc],
  );

  const moveTaskToDate = useCallback(
    async (params: {
      taskId: string;
      targetDay: string;
      sourceDay?: string;
      taskHours?: number;
    }): Promise<CrossWeekMovePlan> => {
      const def = resolveTask(params.taskId, state.custom);
      const taskTrack: PlanTrackId =
        def && PLAN_TRACKS.includes(def.track as PlanTrackId)
          ? (def.track as PlanTrackId)
          : 'quant';
      const taskHours = params.taskHours ?? def?.h ?? 1;

      const plan = planCrossWeekTaskMove({
        taskId: params.taskId,
        sourceDay: params.sourceDay,
        targetDay: params.targetDay,
        taskHours,
        taskTrack,
        weekPlans: effectiveWeekPlans,
        taskSlices: effectiveTaskSlices,
      });

      if (!plan.changed) return plan;

      for (const [wsKey, assignments] of Object.entries(plan.updatedWeekPlans)) {
        await saveWeekPlan(wsKey, assignments);
      }

      if (plan.updatedTaskSlices !== undefined) {
        await saveTaskSlices(params.taskId, plan.updatedTaskSlices);
      }

      return plan;
    },
    [state.custom, effectiveWeekPlans, effectiveTaskSlices, saveWeekPlan, saveTaskSlices],
  );

  const setWeeklyHours = useCallback(
    async (weekly: number) => {
      const clamped = Math.min(80, Math.max(1, weekly));
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, weekly: clamped },
      }));

      if (user && user.emailVerified) {
        const path = `users/${user.uid}`;
        try {
          await ensureUserDoc(user.uid);
          await updateDoc(doc(db, 'users', user.uid), {
            weeklyHours: clamped,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      }
    },
    [user, ensureUserDoc],
  );

  const setTagMapping = useCallback(
    async (tag: string, track: TrackId) => {
      const nextTagMap = { ...state.settings.tagMap, [tag]: track };
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, tagMap: nextTagMap },
      }));

      if (user && user.emailVerified) {
        const path = `users/${user.uid}`;
        try {
          await ensureUserDoc(user.uid);
          await updateDoc(doc(db, 'users', user.uid), {
            tagMap: nextTagMap,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      }
    },
    [state.settings.tagMap, user, ensureUserDoc],
  );

  const saveWeekBudget = useCallback(
    async (weekStartDay: string, nextBudget: WeekBudgetOverride) => {
      const clean = {} as WeekBudgetOverride;
      PLAN_TRACKS.forEach((t: PlanTrackId) => {
        clean[t] = Math.min(80, Math.max(0, Number(nextBudget[t]) || 0));
      });
      const existed = Boolean(state.budgets[weekStartDay]);

      setState((prev) => ({
        ...prev,
        budgets: { ...prev.budgets, [weekStartDay]: clean },
      }));

      if (user && user.emailVerified) {
        const path = `users/${user.uid}/budgets/${weekStartDay}`;
        try {
          await ensureUserDoc(user.uid);
          const ref = doc(db, 'users', user.uid, 'budgets', weekStartDay);
          if (existed) {
            await updateDoc(ref, { ...clean, updatedAt: serverTimestamp() });
          } else {
            await setDoc(ref, {
              ownerId: user.uid,
              weekStart: weekStartDay,
              ...clean,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, path);
        }
      }
    },
    [state.budgets, user, ensureUserDoc],
  );

  const saveWeekReview = useCallback(
    async (weekStartDay: string, fields: { done: string; slipped: string; mistakes: string; recs: string }) => {
      const existed = Boolean(state.reviews[weekStartDay]);
      const clean = {
        done: fields.done.slice(0, 4000),
        slipped: fields.slipped.slice(0, 4000),
        mistakes: fields.mistakes.slice(0, 4000),
        recs: fields.recs.slice(0, 4000),
      };

      setState((prev) => ({
        ...prev,
        reviews: {
          ...prev.reviews,
          [weekStartDay]: { week: weekStartDay, ...clean, updated: Date.now() },
        },
      }));

      if (user && user.emailVerified) {
        const path = `users/${user.uid}/reviews/${weekStartDay}`;
        try {
          await ensureUserDoc(user.uid);
          const ref = doc(db, 'users', user.uid, 'reviews', weekStartDay);
          if (existed) {
            await updateDoc(ref, { ...clean, updatedAt: serverTimestamp() });
          } else {
            await setDoc(ref, {
              ownerId: user.uid,
              weekStart: weekStartDay,
              ...clean,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, path);
        }
      }
    },
    [state.reviews, user, ensureUserDoc],
  );

  const addCustomTask = useCallback(
    async (track: QueueTrackId, title: string, hours: number): Promise<TaskDef> => {
      const id = `x${Date.now().toString(36)}`;
      const cleanTitle = title.trim().slice(0, 160);
      const cleanHours = Math.min(500, Math.max(0.25, hours));
      const newTask: TaskDef = {
        id,
        t: cleanTitle,
        h: cleanHours,
        track,
        grp: 'Yours',
        custom: true,
        created: Date.now(),
      };

      setState((prev) => ({ ...prev, custom: [newTask, ...prev.custom] }));

      if (user && user.emailVerified) {
        const path = `users/${user.uid}/customTasks/${id}`;
        try {
          await ensureUserDoc(user.uid);
          await setDoc(doc(db, 'users', user.uid, 'customTasks', id), {
            ownerId: user.uid,
            title: cleanTitle,
            hours: cleanHours,
            track,
            groupName: 'Yours',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      }
      return newTask;
    },
    [user, ensureUserDoc],
  );

  const deleteCustomTask = useCallback(
    async (taskId: string) => {
      setState((prev) => {
        const nextSlices = { ...prev.taskSlices };
        delete nextSlices[taskId];
        return {
          ...prev,
          custom: prev.custom.filter((c) => c.id !== taskId),
          taskSlices: nextSlices,
        };
      });

      if (user && user.emailVerified) {
        const path = `users/${user.uid}/customTasks/${taskId}`;
        try {
          await ensureUserDoc(user.uid);
          await deleteDoc(doc(db, 'users', user.uid, 'customTasks', taskId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      }
    },
    [user, ensureUserDoc],
  );

  const startTimer = useCallback(
    async (timer: ActiveTimer) => {
      const normalized = normalizeTimer(timer)!;
      const existed = Boolean(state.timer);
      setState((prev) => ({ ...prev, timer: normalized }));

      if (user && user.emailVerified) {
        const path = `users/${user.uid}/timers/current`;
        try {
          await ensureUserDoc(user.uid);
          const ref = doc(db, 'users', user.uid, 'timers', 'current');
          const payload = {
            track: normalized.track,
            taskId: normalized.task.slice(0, 64),
            note: normalized.note.slice(0, 300),
            startMs: normalized.start,
            mode: normalized.mode,
            targetSec: normalized.targetSec,
            pausedAtMs: normalized.pausedAt || 0,
            accumulatedPausedMs: normalized.accumulatedPausedMs || 0,
            updatedAt: serverTimestamp(),
          };
          if (existed) {
            await updateDoc(ref, payload);
          } else {
            await setDoc(ref, {
              ownerId: user.uid,
              ...payload,
              createdAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, path);
        }
      }
    },
    [state.timer, user, ensureUserDoc],
  );

  const togglePauseTimer = useCallback(async () => {
    const cur = state.timer;
    if (!cur) return;
    const now = Date.now();
    const isPaused = Boolean(cur.pausedAt && cur.pausedAt > 0);
    const nextPausedAt = isPaused ? null : now;
    const nextAcc = isPaused
      ? (cur.accumulatedPausedMs || 0) + Math.max(0, now - (cur.pausedAt || now))
      : cur.accumulatedPausedMs || 0;

    const updated: ActiveTimer = {
      ...cur,
      pausedAt: nextPausedAt,
      accumulatedPausedMs: nextAcc,
    };
    setState((prev) => ({ ...prev, timer: updated }));

    if (user && user.emailVerified) {
      const path = `users/${user.uid}/timers/current`;
      try {
        await ensureUserDoc(user.uid);
        await updateDoc(doc(db, 'users', user.uid, 'timers', 'current'), {
          pausedAtMs: nextPausedAt || 0,
          accumulatedPausedMs: nextAcc,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    }
  }, [state.timer, user, ensureUserDoc]);

  const clearTimer = useCallback(async () => {
    setState((prev) => ({ ...prev, timer: null }));

    if (user && user.emailVerified) {
      const path = `users/${user.uid}/timers/current`;
      try {
        await ensureUserDoc(user.uid);
        await deleteDoc(doc(db, 'users', user.uid, 'timers', 'current'));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    }
  }, [user, ensureUserDoc]);

  const handleSignIn = useCallback(async () => {
    try {
      const { accessToken } = await signInWithGoogle();
      notify(
        accessToken
          ? 'Signed in. Cloud sync and Google Tasks are connected.'
          : 'Signed in. Syncing ledger across your devices.',
      );
    } catch (err) {
      console.error('Google sign-in error:', err);
      notify(formatSignInError(err));
    }
  }, [notify]);

  const handleSignOut = useCallback(async () => {
    try {
      await signOutUser();
      notify('Signed out. Local device storage is active.');
    } catch {
      notify('Could not sign out right now.');
    }
  }, [notify]);

  const restoreFullBackup = useCallback(
    async (backup: Partial<LedgerState>) => {
      const merged: LedgerState = {
        sessions: backup.sessions || state.sessions,
        progress: backup.progress?.done ? backup.progress : state.progress,
        settings: backup.settings?.weekly ? backup.settings : state.settings,
        budgets: backup.budgets || state.budgets,
        reviews: backup.reviews || state.reviews,
        custom: Array.isArray(backup.custom) ? backup.custom : state.custom,
        taskSlices: backup.taskSlices || state.taskSlices,
        weekPlans: backup.weekPlans || state.weekPlans,
        timer: null,
      };
      setState(merged);
      if (!user) {
        saveLocalState(merged);
      } else if (user.emailVerified) {
        await ensureUserDoc(user.uid, merged);
        await updateDoc(doc(db, 'users', user.uid), {
          weeklyHours: merged.settings.weekly,
          tagMap: merged.settings.tagMap,
          doneTasks: merged.progress.done,
          priorHours: merged.progress.prior,
          updatedAt: serverTimestamp(),
        });
        await importSessions(Object.values(merged.sessions));
      }
      notify('Ledger backup restored.');
    },
    [state, user, ensureUserDoc, importSessions, notify],
  );

  const resetLocalDemo = useCallback(() => {
    if (user) {
      notify('Sign out first to reset local demo data.');
      return;
    }
    const fresh = createInitialLocalState();
    setState(fresh);
    saveLocalState(fresh);
    notify('Local ledger reset to starter plan.');
  }, [user, notify]);

  return {
    user,
    authReady,
    syncing,
    tasksToken,
    clearTasksAccessToken,
    state: effectiveState,
    idx,
    schedule,
    baseline,
    gamification,
    addSession,
    updateSessionAssignment,
    deleteSession,
    importSessions,
    toggleTaskDone,
    saveTaskSlices,
    saveWeekPlan,
    moveTaskToDate,
    setWeeklyHours,
    setTagMapping,
    saveWeekBudget,
    saveWeekReview,
    addCustomTask,
    deleteCustomTask,
    startTimer,
    togglePauseTimer,
    clearTimer,
    handleSignIn,
    handleSignOut,
    restoreFullBackup,
    resetLocalDemo,
  };
}
