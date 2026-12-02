import type {
  GeminiAnalysisResponse,
  GeminiChatResponse,
  GeminiManageResponse,
  GeminiRecommendationResponse,
} from '../core/types';

const CONFIGURED_API_BASE = String(import.meta.env.VITE_API_BASE || '').trim().replace(/\/+$/, '');

function resolveApiUrl(endpoint: string): string {
  if (typeof window !== 'undefined') {
    const { origin, hostname } = window.location;
    // Always call same-origin /api/* when running on the hosted AI Studio app or local Express server
    if (
      hostname.endsWith('.run.app') ||
      (hostname === 'localhost' && window.location.port === '3000') ||
      (hostname === '127.0.0.1' && window.location.port === '3000') ||
      (CONFIGURED_API_BASE && origin === CONFIGURED_API_BASE)
    ) {
      return endpoint;
    }
  }
  return CONFIGURED_API_BASE ? `${CONFIGURED_API_BASE}${endpoint}` : endpoint;
}

function isStandaloneOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const { protocol, hostname, port } = window.location;
  if (protocol === 'capacitor:' || protocol === 'file:') return true;
  if (hostname.endsWith('.github.io')) return true;
  if ((hostname === 'localhost' || hostname === '127.0.0.1') && port !== '3000') return true;
  return false;
}

export function formatGeminiNetworkError(err: unknown, standalone = isStandaloneOrigin()): string {
  const msg = err instanceof Error ? err.message : String(err || '');
  const isFetchFailure =
    err instanceof TypeError ||
    /failed to fetch|load failed|networkerror|network request failed/i.test(msg);

  if (isFetchFailure) {
    if (standalone) {
      return (
        'Built-in Gemini requires a live backend server (GitHub Pages, Windows .exe, and Android .apk cannot call AI Studio’s preview proxy cross-origin). ' +
        'Open the hosted web app for direct Gemini calls, or click "Copy for Gemini" in Coach to paste your week into gemini.google.com.'
      );
    }
    return 'Could not reach the Gemini API server. Check your internet connection and try again.';
  }
  return msg || 'Could not reach Gemini right now.';
}

async function postGemini<T>(endpoint: string, payload: unknown): Promise<T> {
  const url = resolveApiUrl(endpoint);
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    throw new Error(formatGeminiNetworkError(err));
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    if (isStandaloneOrigin() || res.status === 404 || res.status === 405) {
      throw new Error(formatGeminiNetworkError(new TypeError('Failed to fetch'), true));
    }
    throw new Error(`Gemini server returned an unexpected response (${res.status}).`);
  }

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

export function sendGeminiChat(payload: {
  messages: { role: 'user' | 'model'; text: string }[];
  ledgerContext?: string;
}): Promise<GeminiChatResponse> {
  return postGemini<GeminiChatResponse>('/api/gemini/chat', payload);
}
