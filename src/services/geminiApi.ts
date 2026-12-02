import type {
  GeminiAnalysisResponse,
  GeminiManageResponse,
  GeminiRecommendationResponse,
} from '../core/types';

const API_BASE = String(import.meta.env.VITE_API_BASE || '').trim().replace(/\/+$/, '');

async function postGemini<T>(endpoint: string, payload: unknown): Promise<T> {
  const url = API_BASE ? `${API_BASE}${endpoint}` : endpoint;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status}).`);
  }
  return data;
}

export function fetchGeminiRecommendations(payload: {
  localTime: string;
  dayLabel: string;
  classesToday: { title: string; start: string; end: string }[];
  dayTargets: Record<string, number>;
  loggedTodayMin: number;
  relaxTodayMin: number;
  recentPeakHours: number[];
  candidateTasks: { id: string; title: string; track: string; remainingHours: number; slicedThisWeek?: boolean }[];
}): Promise<GeminiRecommendationResponse> {
  return postGemini<GeminiRecommendationResponse>('/api/gemini/recommend', payload);
}

export function fetchGeminiAnalysis(payload: {
  weekNumber: number;
  weeklyTargetHours: number;
  loggedWeekHours: number;
  relaxWeekMinutes: number;
  activeDays: number;
  streakDays: number;
  level: number;
  trackBreakdown: Record<string, { loggedHours: number; targetHours: number }>;
  hourlyPattern: number[];
  upcomingMilestones: { title: string; status: string }[];
  googleTasksOpenCount: number;
}): Promise<GeminiAnalysisResponse> {
  return postGemini<GeminiAnalysisResponse>('/api/gemini/analyze', payload);
}

export function fetchGeminiManage(payload: {
  prompt: string;
  context: {
    currentWeek: number;
    today: string;
    weeklyTargetHours: number;
    openTasks: { id: string; title: string; track: string; hours: number }[];
    googleTasks: { id: string; title: string; status: string }[];
  };
}): Promise<GeminiManageResponse> {
  return postGemini<GeminiManageResponse>('/api/gemini/manage', payload);
}
