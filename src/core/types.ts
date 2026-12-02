export type PlanTrackId = 'quant' | 'uni' | 'scf' | 'res' | 'ai' | 'career';
export type TrackId = PlanTrackId | 'other' | 'relax';
export type QueueTrackId = 'quant' | 'scf' | 'res' | 'ai' | 'career';

export type ViewId = 'focus' | 'coach' | 'tasks' | 'calendar' | 'plan';
export type CalendarMode = 'week' | 'month' | 'review';
export type ThemePref = 'system' | 'light' | 'dark';
export type TimerMode = 'focus50' | 'relax10' | 'stopwatch';

export interface TrackDef {
  id: TrackId;
  name: string;
  long: string;
}

export interface PeriodDef {
  a: number;
  b: number;
  kind: 'teach' | 'exam' | 'break';
  name: string;
  short: string;
  bud: Record<PlanTrackId, number>;
  est?: boolean;
}

export interface ClassItem {
  d: number; // 0 = Sun ... 6 = Sat
  s: string; // HH:MM
  e: string; // HH:MM
  n: string;
  fa: string;
  at: string;
}

export interface CalendarEvent {
  day: string; // YYYY-MM-DD
  t: string;
  k: 'info' | 'exam' | 'mile';
}

export interface TaskDef {
  id: string;
  t: string;
  h: number;
  track: TrackId;
  grp: string;
  ph?: string;
  opt?: boolean;
  link?: string;
  note?: string;
  minW?: number;
  fa?: string;
  custom?: boolean;
  created?: number;
}

export interface MilestoneDef {
  h: 1 | 2 | 3;
  t: string;
  ids?: string[];
  ph?: string;
  fixed?: number;
}

export interface FocusSession {
  key: string;
  month: string; // YYYY-MM
  s: number; // start epoch sec
  e: number; // end epoch sec
  tz: number; // tz offset in minutes
  type: 'work' | 'rest';
  tag: string;
  track: TrackId | '';
  task: string;
  done: boolean;
  stop: boolean;
  target: number; // sec
  paused: number; // sec
  focus: number; // sec
  blocks: [number, number][];
  note: string;
  src: 'typed' | 'timer' | 'pomodoro' | 'focusmeter' | 'seed';
}

export interface ActiveTimer {
  track: TrackId;
  task: string;
  note: string;
  start: number; // epoch ms
  mode: TimerMode;
  targetSec: number; // 3000 for focus50, 600 for relax10, 0 for stopwatch
  pausedAt?: number | null; // epoch ms when paused, null/0 when running
  accumulatedPausedMs?: number;
}

export type WeekBudgetOverride = Record<PlanTrackId, number>;

/** Maps taskId -> { [weekNo]: allocatedHours } for cross-week task slicing */
export type TaskSlicesMap = Record<string, Record<number, number>>;

/** Maps taskId -> YYYY-MM-DD day inside a Saturday-start week */
export type WeekDayAssignments = Record<string, string>;

/** Maps weekStart (Saturday YYYY-MM-DD) -> taskId-to-day assignments */
export type WeekDayPlansMap = Record<string, WeekDayAssignments>;

export interface WeekReviewEntry {
  week: string; // YYYY-MM-DD (Saturday)
  done: string;
  slipped: string;
  mistakes: string;
  recs: string;
  updated?: number;
}

export interface LedgerProgress {
  done: Record<string, number>;
  prior: Record<string, number>;
}

export interface LedgerSettings {
  weekly: number;
  tagMap: Record<string, TrackId>;
}

export interface LedgerState {
  sessions: Record<string, FocusSession>; // keyed by session.key
  progress: LedgerProgress;
  settings: LedgerSettings;
  budgets: Record<string, WeekBudgetOverride>; // keyed by Saturday YYYY-MM-DD
  reviews: Record<string, WeekReviewEntry>; // keyed by Saturday YYYY-MM-DD
  custom: TaskDef[];
  taskSlices: TaskSlicesMap;
  weekPlans: WeekDayPlansMap;
  timer: ActiveTimer | null;
}

export interface IndexedSessionEntry {
  key: string;
  month: string;
  tr: TrackId;
  s: FocusSession;
}

export interface IndexedLedger {
  byDay: Record<string, Partial<Record<TrackId, number>>>; // study sec only (excludes relax)
  relaxByDay: Record<string, number>; // relax/rest sec per day
  relaxTotalSec: number;
  byTask: Record<string, number>; // sec
  byTaskWeek: Record<number, Record<string, number>>; // sec
  list: Record<string, IndexedSessionEntry[]>; // includes both focus and relax sessions
  tags: Record<string, number>; // sec
  dayHour: Record<string, number[]>; // 24-element array of study sec
  n: number;
  pomodoroCount: number;
  relaxCount: number;
}

export interface RangeSummary {
  tot: number; // sec
  byTrack: Partial<Record<TrackId, number>>; // sec
  days: Record<string, number>; // sec
  active: number;
  byHour: number[]; // 24-element array of sec
}

export interface ScheduledTaskSlice {
  id: string;
  h: number;
  sliced?: boolean;
}

export interface ScheduleResult {
  plan: Record<number, Partial<Record<QueueTrackId, ScheduledTaskSlice[]>>>;
  fin: Record<string, number>;
  first: Record<string, number>;
}

export interface RecommendedTask {
  taskId: string;
  title: string;
  track: TrackId;
  reason: string;
  suggestedPomodoros: number;
  source?: 'gemini' | 'schedule';
}

export interface GeminiRecommendationResponse {
  windowSummary: string;
  suggestRelax: boolean;
  recommendations: RecommendedTask[];
}

export interface GeminiAnalysisResponse {
  headline: string;
  strengths: string[];
  risks: string[];
  adjustments: string[];
  relaxCheck: string;
}

export interface GeminiManageAction {
  type: 'add_task' | 'toggle_done' | 'slice_task' | 'add_google_task' | 'start_pomodoro';
  track?: string;
  title?: string;
  hours?: number;
  taskId?: string;
  done?: boolean;
  notes?: string;
  slices?: { week: number; hours: number }[];
}

export interface GeminiManageResponse {
  reply: string;
  actions: GeminiManageAction[];
}

export interface GeminiChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  ts: number;
}

export interface GeminiChatResponse {
  reply: string;
}

export interface GoogleTaskList {
  id: string;
  title: string;
}

export interface GoogleTaskItem {
  id: string;
  title: string;
  notes?: string;
  status: 'needsAction' | 'completed';
  due?: string;
  updated?: string;
}

export interface GamificationBadge {
  id: string;
  title: string;
  desc: string;
  unlocked: boolean;
}

export interface GamificationSummary {
  xp: number;
  level: number;
  rank: string;
  currentLevelXp: number;
  nextLevelXp: number;
  levelProgressPct: number;
  streakDays: number;
  bestStreakDays: number;
  pomodorosToday: number;
  pomodorosTotal: number;
  relaxBreaksToday: number;
  tasksCompleted: number;
  badges: GamificationBadge[];
}
