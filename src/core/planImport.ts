import type {
  GamificationSummary,
  IndexedLedger,
  LedgerSettings,
  QueueTrackId,
  ScheduleResult,
  TaskDef,
  WeekBudgetOverride,
} from './types';
import { PLAN_TRACKS, QUEUE_TRACKS, TR } from './programData';
import { addDays, hrs, sumObj, today, weekNo, weekStart } from './dates';
import { budgetOf, queryRange, queueForTrack, resolveTask } from './scheduler';

export type PlanImportFormat = 'json' | 'csv' | 'markdown' | 'none';

export interface ParsedPlanTask {
  tempId: string;
  title: string;
  track: QueueTrackId;
  hours: number;
  slices: Record<number, number>;
  day?: string;
  due?: string;
  notes: string;
  googleTask: boolean;
  isDuplicate: boolean;
}

export interface PlanParseResult {
  tasks: ParsedPlanTask[];
  format: PlanImportFormat;
  warnings: string[];
  error: string | null;
}

export const MAX_IMPORT_TASKS = 50;
export const MAX_IMPORT_FILE_BYTES = 512 * 1024; // 512 KB

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(s: unknown): s is string {
  if (typeof s !== 'string') return false;
  const trimmed = s.trim();
  if (!ISO_DATE_RE.test(trimmed)) return false;
  const dt = new Date(`${trimmed}T00:00:00Z`);
  return !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === trimmed;
}

export function normalizeImportTrack(raw?: unknown): QueueTrackId {
  const s = String(raw || '')
    .trim()
    .toLowerCase();
  if (!s) return 'quant';
  if (
    s === 'quant' ||
    s.includes('quant') ||
    s.includes('python') ||
    s.includes('pandas') ||
    s.includes('math') ||
    s.includes('stat') ||
    s.includes('freund')
  ) {
    return 'quant';
  }
  if (s === 'scf' || s.includes('supply') || s.includes('scf') || s.includes('plan c') || s.includes('arash')) {
    return 'scf';
  }
  if (
    s === 'res' ||
    s.includes('research') ||
    s.includes('paper') ||
    s.includes('thesis') ||
    s.includes('zotero') ||
    s.includes('dea') ||
    s.includes('mehrabian')
  ) {
    return 'res';
  }
  if (
    s === 'ai' ||
    s === 'ml' ||
    s.includes('llm') ||
    s.includes('machine learning') ||
    s.includes('artificial') ||
    s.includes('ielts') ||
    s.includes('german') ||
    s.includes('deutsch') ||
    s.includes('lang')
  ) {
    return 'ai';
  }
  if (
    s === 'career' ||
    s.includes('career') ||
    s.includes('cv') ||
    s.includes('resume') ||
    s.includes('interview') ||
    s.includes('outreach') ||
    s.includes('intern') ||
    s.includes('seo')
  ) {
    return 'career';
  }
  return 'quant';
}

function clampHours(val: number): number {
  if (!Number.isFinite(val) || val <= 0) return 1.5;
  const clamped = Math.min(40, Math.max(0.25, val));
  return Math.round(clamped * 100) / 100;
}

function clampWeek(val: number): number | null {
  const n = Math.round(val);
  if (!Number.isFinite(n) || n < 1 || n > 60) return null;
  return n;
}

function normalizeTitleKey(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function toGoogleTaskDueIso(ymd?: string): string | undefined {
  if (!ymd || !isValidIsoDate(ymd)) return undefined;
  return `${ymd.trim()}T00:00:00.000Z`;
}

function parseSlicesObject(
  rawSlices: unknown,
  rawWeek: unknown,
  rawWeeks: unknown,
  fallbackHours: number,
  day?: string,
): Record<number, number> {
  const out: Record<number, number> = {};

  if (Array.isArray(rawSlices)) {
    for (const item of rawSlices) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const w = clampWeek(Number(obj.week ?? obj.w));
      const h = Number(obj.hours ?? obj.h);
      if (w !== null && Number.isFinite(h) && h > 0) {
        out[w] = clampHours((out[w] || 0) + h);
      }
    }
  } else if (rawSlices && typeof rawSlices === 'object') {
    for (const [k, v] of Object.entries(rawSlices as Record<string, unknown>)) {
      const w = clampWeek(Number(k.replace(/^w/i, '')));
      const h = Number(v);
      if (w !== null && Number.isFinite(h) && h > 0) {
        out[w] = clampHours((out[w] || 0) + h);
      }
    }
  } else if (typeof rawSlices === 'string' && rawSlices.trim()) {
    // e.g. "W10:1.5;W11:1.5" or "10:2|11:1"
    const pairs = rawSlices.split(/[;|,]+/);
    for (const pair of pairs) {
      const m = pair.trim().match(/^w?(\d{1,2})\s*[:=]\s*(\d+(?:\.\d+)?)\s*h?$/i);
      if (m) {
        const w = clampWeek(Number(m[1]));
        const h = Number(m[2]);
        if (w !== null && h > 0) {
          out[w] = clampHours((out[w] || 0) + h);
        }
      }
    }
  }

  if (Object.keys(out).length === 0 && rawWeek !== undefined && rawWeek !== null && rawWeek !== '') {
    const w = clampWeek(Number(String(rawWeek).replace(/^w/i, '')));
    if (w !== null) {
      out[w] = clampHours(fallbackHours);
    }
  }

  if (Object.keys(out).length === 0 && Array.isArray(rawWeeks) && rawWeeks.length > 0) {
    const validWeeks = rawWeeks
      .map((x) => clampWeek(Number(String(x).replace(/^w/i, ''))))
      .filter((x): x is number => x !== null);
    if (validWeeks.length > 0) {
      const each = clampHours(fallbackHours / validWeeks.length);
      for (const w of validWeeks) {
        out[w] = each;
      }
    }
  }

  if (Object.keys(out).length === 0 && day && isValidIsoDate(day)) {
    const w = clampWeek(weekNo(day));
    if (w !== null) {
      out[w] = clampHours(fallbackHours);
    }
  }

  return out;
}

function buildParsedTask(
  raw: {
    title: string;
    track?: unknown;
    hours?: unknown;
    minutes?: unknown;
    slices?: unknown;
    week?: unknown;
    weeks?: unknown;
    day?: unknown;
    due?: unknown;
    notes?: unknown;
    googleTask?: unknown;
  },
  index: number,
  existingSet: Set<string>,
): ParsedPlanTask | null {
  const title = String(raw.title || '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 180);
  if (!title) return null;

  let hoursNum = Number(raw.hours);
  if (!Number.isFinite(hoursNum) || hoursNum <= 0) {
    const mins = Number(raw.minutes);
    if (Number.isFinite(mins) && mins > 0) {
      hoursNum = mins / 60;
    } else {
      hoursNum = NaN;
    }
  }

  const day = isValidIsoDate(raw.day) ? raw.day.trim() : undefined;
  const due = isValidIsoDate(raw.due) ? raw.due.trim() : day;
  const preliminaryHours = Number.isFinite(hoursNum) && hoursNum > 0 ? clampHours(hoursNum) : 1.5;
  const slices = parseSlicesObject(raw.slices, raw.week, raw.weeks, preliminaryHours, day);

  let finalHours = preliminaryHours;
  if (!Number.isFinite(hoursNum) && Object.keys(slices).length > 0) {
    const sumSlices = Object.values(slices).reduce((a, b) => a + b, 0);
    finalHours = clampHours(sumSlices);
  }

  const notes = String(raw.notes || '')
    .trim()
    .slice(0, 400);
  const googleTask = raw.googleTask === false || String(raw.googleTask).toLowerCase() === 'false' ? false : true;
  const isDuplicate = existingSet.has(normalizeTitleKey(title));

  return {
    tempId: `imp-${index}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    track: normalizeImportTrack(raw.track),
    hours: finalHours,
    slices,
    day,
    due,
    notes,
    googleTask,
    isDuplicate,
  };
}

function extractJsonCandidates(raw: string): string[] {
  const candidates: string[] = [];
  const trimmed = raw.trim();

  // 1. Markdown fenced code blocks (prefer ```json blocks first)
  const fenceRe = /```(?:json)?\s*([\s\S]*?)```/gi;
  let m: RegExpExecArray | null;
  while ((m = fenceRe.exec(trimmed)) !== null) {
    const inner = m[1].trim();
    if (inner.startsWith('{') || inner.startsWith('[')) {
      candidates.push(inner);
    }
  }

  // 2. Whole input if it looks like JSON
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    candidates.push(trimmed);
  }

  // 3. Outermost object or array substring inside surrounding prose
  const firstObj = trimmed.indexOf('{');
  const lastObj = trimmed.lastIndexOf('}');
  if (firstObj !== -1 && lastObj > firstObj) {
    candidates.push(trimmed.slice(firstObj, lastObj + 1));
  }
  const firstArr = trimmed.indexOf('[');
  const lastArr = trimmed.lastIndexOf(']');
  if (firstArr !== -1 && lastArr > firstArr) {
    candidates.push(trimmed.slice(firstArr, lastArr + 1));
  }

  return candidates;
}

function tryParseJsonPlan(raw: string, existingSet: Set<string>): { tasks: ParsedPlanTask[]; warnings: string[] } | null {
  const candidates = extractJsonCandidates(raw);
  for (const candidate of candidates) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(candidate);
    } catch {
      continue;
    }

    let items: unknown[] | null = null;
    if (Array.isArray(parsed)) {
      items = parsed;
    } else if (parsed && typeof parsed === 'object') {
      const obj = parsed as Record<string, unknown>;
      const list = obj.tasks ?? obj.plan ?? obj.items ?? obj.actions ?? obj.schedule;
      if (Array.isArray(list)) {
        items = list;
      }
    }
    if (!items) continue;

    const warnings: string[] = [];
    const tasks: ParsedPlanTask[] = [];
    const limited = items.slice(0, MAX_IMPORT_TASKS);
    if (items.length > MAX_IMPORT_TASKS) {
      warnings.push(`Showing the first ${MAX_IMPORT_TASKS} of ${items.length} tasks.`);
    }

    limited.forEach((entry, idx) => {
      if (!entry || typeof entry !== 'object') return;
      const obj = entry as Record<string, unknown>;
      const t = buildParsedTask(
        {
          title: String(obj.title ?? obj.name ?? obj.task ?? obj.t ?? ''),
          track: obj.track ?? obj.category ?? obj.subject ?? obj.area,
          hours: obj.hours ?? obj.h ?? obj.estimatedHours ?? obj.estimate ?? obj.durationHours,
          minutes: obj.minutes ?? obj.estimatedMinutes ?? obj.durationMinutes,
          slices: obj.slices ?? obj.weekSlices,
          week: obj.week ?? obj.weekNumber,
          weeks: obj.weeks,
          day: obj.day ?? obj.date ?? obj.scheduledDay,
          due: obj.due ?? obj.dueDate ?? obj.deadline,
          notes: obj.notes ?? obj.note ?? obj.description ?? obj.details,
          googleTask: obj.googleTask ?? obj.syncGoogleTasks ?? obj.google_task,
        },
        idx,
        existingSet,
      );
      if (t) tasks.push(t);
    });

    if (tasks.length > 0) {
      return { tasks, warnings };
    }
  }
  return null;
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function tryParseCsvPlan(raw: string, existingSet: Set<string>): { tasks: ParsedPlanTask[]; warnings: string[] } | null {
  const lines = raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('```'));

  if (lines.length < 2) return null;
  const firstCols = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader =
    firstCols.length >= 2 &&
    (firstCols.some((c) => c === 'title' || c === 'task' || c === 'name') ||
      firstCols.some((c) => c === 'track' || c === 'hours'));

  if (!hasHeader) return null;

  const colIdx = (names: string[]) => firstCols.findIndex((c) => names.includes(c));
  const iTitle = colIdx(['title', 'task', 'name']);
  const iTrack = colIdx(['track', 'category', 'subject']);
  const iHours = colIdx(['hours', 'h', 'estimate', 'duration']);
  const iWeek = colIdx(['week', 'weeknumber', 'w']);
  const iSlices = colIdx(['slices', 'weeks', 'week_slices']);
  const iDay = colIdx(['day', 'date', 'scheduled_day']);
  const iDue = colIdx(['due', 'duedate', 'due_date', 'deadline']);
  const iNotes = colIdx(['notes', 'note', 'description']);
  const iGoogle = colIdx(['googletask', 'google_task', 'sync_google']);

  if (iTitle === -1) return null;

  const warnings: string[] = [];
  const dataLines = lines.slice(1);
  if (dataLines.length > MAX_IMPORT_TASKS) {
    warnings.push(`Showing the first ${MAX_IMPORT_TASKS} of ${dataLines.length} CSV rows.`);
  }

  const tasks: ParsedPlanTask[] = [];
  dataLines.slice(0, MAX_IMPORT_TASKS).forEach((line, idx) => {
    const cols = parseCsvLine(line);
    const title = cols[iTitle] || '';
    if (!title) return;
    const t = buildParsedTask(
      {
        title,
        track: iTrack >= 0 ? cols[iTrack] : undefined,
        hours: iHours >= 0 ? cols[iHours] : undefined,
        week: iWeek >= 0 ? cols[iWeek] : undefined,
        slices: iSlices >= 0 ? cols[iSlices] : undefined,
        day: iDay >= 0 ? cols[iDay] : undefined,
        due: iDue >= 0 ? cols[iDue] : undefined,
        notes: iNotes >= 0 ? cols[iNotes] : undefined,
        googleTask: iGoogle >= 0 ? cols[iGoogle] : undefined,
      },
      idx,
      existingSet,
    );
    if (t) tasks.push(t);
  });

  return tasks.length > 0 ? { tasks, warnings } : null;
}

function tryParseMarkdownPlan(
  raw: string,
  existingSet: Set<string>,
): { tasks: ParsedPlanTask[]; warnings: string[] } | null {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  let activeTrack: QueueTrackId | undefined;
  const tasks: ParsedPlanTask[] = [];
  const warnings: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Detect track headings like "## Quant" or "### Supply Chain Finance"
    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      const hText = headingMatch[1].toLowerCase();
      if (
        hText.includes('quant') ||
        hText.includes('stat') ||
        hText.includes('freund') ||
        hText.includes('scf') ||
        hText.includes('supply') ||
        hText.includes('plan c') ||
        hText.includes('arash') ||
        hText.includes('research') ||
        hText.includes('career') ||
        hText.includes('lang') ||
        hText.includes('ielts') ||
        hText.includes('german') ||
        /\bai\b/.test(hText)
      ) {
        activeTrack = normalizeImportTrack(hText);
      }
      continue;
    }

    // Match bullet or numbered items: "- [ ] ...", "* ...", "1. ..."
    const itemMatch = line.match(/^(?:[-*•]|\d+[.)])\s+(?:\[[ xX]\]\s+)?(.+)$/);
    if (!itemMatch) continue;

    let body = itemMatch[1].trim();
    if (!body) continue;

    // Extract track tag like "[Quant]" or "(SCF)" or "Quant:"
    let track: QueueTrackId | undefined = activeTrack;
    const bracketTrack = body.match(/^\[([^\]]{2,28})\]\s*/);
    if (bracketTrack) {
      track = normalizeImportTrack(bracketTrack[1]);
      body = body.slice(bracketTrack[0].length).trim();
    } else {
      const prefixTrack = body.match(/^(quant|scf|supply chain(?: finance)?|research|res|ai|career)\s*[:\-–]\s*/i);
      if (prefixTrack) {
        track = normalizeImportTrack(prefixTrack[1]);
        body = body.slice(prefixTrack[0].length).trim();
      }
    }

    // Extract ISO date YYYY-MM-DD
    let day: string | undefined;
    const dateMatch = body.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    if (dateMatch && isValidIsoDate(dateMatch[1])) {
      day = dateMatch[1];
    }

    // Extract explicit week slices like "W10:1.5h, W11:1.5h"
    const slices: Record<number, number> = {};
    const sliceRe = /\bW(\d{1,2})\s*[:=]\s*(\d+(?:\.\d+)?)\s*h?\b/gi;
    let sm: RegExpExecArray | null;
    while ((sm = sliceRe.exec(body)) !== null) {
      const w = clampWeek(Number(sm[1]));
      const h = Number(sm[2]);
      if (w !== null && h > 0) slices[w] = clampHours(h);
    }

    // Extract single week tag like "W10" or "Week 10"
    let singleWeek: number | undefined;
    if (Object.keys(slices).length === 0) {
      const wkMatch = body.match(/\b(?:week\s*|W)(\d{1,2})\b/i);
      if (wkMatch) {
        const w = clampWeek(Number(wkMatch[1]));
        if (w !== null) singleWeek = w;
      }
    }

    // Extract duration like "2h", "1.5 hours", "90m", "45 min"
    let hours: number | undefined;
    const hrMatch = body.match(/\b(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/i);
    const minMatch = body.match(/\b(\d+)\s*(?:m|min|mins|minute|minutes)\b/i);
    if (hrMatch) {
      hours = Number(hrMatch[1]);
    } else if (minMatch) {
      hours = Number(minMatch[1]) / 60;
    }

    // Clean trailing metadata parentheticals like "(2h, W10, 2026-12-05)"
    const cleanTitle = body
      .replace(/\((?=[^)]*(?:\b\d+(?:\.\d+)?\s*(?:h|hrs?|m|mins?)\b|\bW\d{1,2}\b|\bweek\s*\d{1,2}\b|\d{4}-\d{2}-\d{2}))[^)]*\)/gi, '')
      .replace(/\bW\d{1,2}\s*[:=]\s*\d+(?:\.\d+)?\s*h?\b/gi, '')
      .replace(/\s*[-–|·]\s*\d+(?:\.\d+)?\s*(?:h|hrs?|hours?|m|mins?)\b/gi, '')
      .replace(/\s*\b\d{4}-\d{2}-\d{2}\b/g, '')
      .replace(/\s*[-–|·,]+\s*$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    const t = buildParsedTask(
      {
        title: cleanTitle || body,
        track: track ?? 'quant',
        hours,
        slices: Object.keys(slices).length > 0 ? slices : undefined,
        week: singleWeek,
        day,
        due: day,
        notes: '',
      },
      tasks.length,
      existingSet,
    );
    if (t) {
      tasks.push(t);
      if (tasks.length >= MAX_IMPORT_TASKS) {
        warnings.push(`Imported first ${MAX_IMPORT_TASKS} checklist items.`);
        break;
      }
    }
  }

  return tasks.length > 0 ? { tasks, warnings } : null;
}

/**
 * Digests a Gemini-generated plan in JSON (raw or fenced), CSV, or Markdown checklist format.
 * Pure, deterministic, 100% client-side (works offline on .exe, .apk, GitHub Pages, and web).
 */
export function parseGeminiPlanText(
  raw: string,
  options?: { existingTitles?: Iterable<string> },
): PlanParseResult {
  const input = String(raw || '').trim();
  if (!input) {
    return {
      tasks: [],
      format: 'none',
      warnings: [],
      error: 'Upload a plan file or paste Gemini’s plan first.',
    };
  }

  const existingSet = new Set<string>();
  if (options?.existingTitles) {
    for (const t of options.existingTitles) {
      if (t) existingSet.add(normalizeTitleKey(t));
    }
  }

  const jsonRes = tryParseJsonPlan(input, existingSet);
  if (jsonRes) {
    return { tasks: jsonRes.tasks, format: 'json', warnings: jsonRes.warnings, error: null };
  }

  const csvRes = tryParseCsvPlan(input, existingSet);
  if (csvRes) {
    return { tasks: csvRes.tasks, format: 'csv', warnings: csvRes.warnings, error: null };
  }

  const mdRes = tryParseMarkdownPlan(input, existingSet);
  if (mdRes) {
    return { tasks: mdRes.tasks, format: 'markdown', warnings: mdRes.warnings, error: null };
  }

  return {
    tasks: [],
    format: 'none',
    warnings: [],
    error:
      'Could not find any tasks in that text or file. Paste a JSON plan, a CSV with a "title" column, or a bulleted task list (e.g. "- [Quant] Topic (2h, W10)").',
  };
}

/**
 * Generates a ready-to-paste prompt + schema so the user can plan coming weeks in
 * gemini.google.com (or a Gem) and drop the response straight into Program Ledger.
 */
export function buildGeminiPlanPrompt(params: {
  weekNumber: number;
  idx: IndexedLedger;
  settings: LedgerSettings;
  budgets: Record<string, WeekBudgetOverride>;
  custom: TaskDef[];
  doneMap: Record<string, number>;
  gamification: GamificationSummary;
  schedule: ScheduleResult;
}): string {
  const { weekNumber, idx, settings, budgets, custom, doneMap, gamification } = params;
  const ws = weekStart(weekNumber);
  const nextWs = weekStart(weekNumber + 1);
  const r = queryRange(idx, ws, addDays(ws, 7));
  const b = budgetOf(weekNumber, settings, budgets);
  const targetTotal = sumObj(b) || settings.weekly;

  const trackLine = PLAN_TRACKS.map(
    (t) => `${t} (${TR[t].name}): ${hrs(r.byTrack[t] || 0).toFixed(1)}h/${(b[t] || 0).toFixed(1)}h`,
  ).join(', ');

  const openLines: string[] = [];
  for (const tr of QUEUE_TRACKS) {
    const q = queueForTrack(tr, custom);
    let count = 0;
    for (const id of q) {
      if (doneMap[id]) continue;
      const t = resolveTask(id, custom);
      if (!t || t.opt) continue;
      openLines.push(`- [${tr}] ${t.t} (${t.h || 1}h)`);
      count += 1;
      if (count >= 2) break;
    }
  }

  return [
    'You are planning my upcoming study weeks for my Program Ledger app (and Google Tasks).',
    `Today: ${today()} | Current week: Week ${weekNumber} (starts Sat ${ws}; Week ${weekNumber + 1} starts Sat ${nextWs}).`,
    `Weekly pace: ${hrs(r.tot).toFixed(1)}h logged / ${targetTotal}h target | Streak: ${gamification.streakDays}d.`,
    `Track pace this week: ${trackLine}.`,
    '',
    'Current top open tasks:',
    ...(openLines.length ? openLines : ['- (none)']),
    '',
    'I will tell you my goals and tasks for the coming weeks. After we agree on the plan, output a JSON code block in this exact format so I can import it directly into Program Ledger & Google Tasks:',
    '```json',
    JSON.stringify(
      {
        tasks: [
          {
            title: 'Finish pandas time-series chapter 11 exercises',
            track: 'quant',
            hours: 3,
            slices: [
              { week: weekNumber, hours: 1.5 },
              { week: weekNumber + 1, hours: 1.5 },
            ],
            day: addDays(ws, 2),
            due: addDays(ws, 5),
            notes: 'Focus on rolling windows and resampling',
            googleTask: true,
          },
        ],
      },
      null,
      2,
    ),
    '```',
    'Rules: `track` must be one of: quant, scf, res, ai, career. `slices` splits hours across week numbers. `day` (optional YYYY-MM-DD) pins a task to that day in my Week Controller. `due` (optional YYYY-MM-DD) sets the Google Tasks due date.',
  ].join('\n');
}

export function buildSamplePlanJson(weekNumber: number): string {
  const ws = weekStart(weekNumber);
  return JSON.stringify(
    {
      tasks: [
        {
          title: 'Complete pandas resampling & rolling-window exercises',
          track: 'quant',
          hours: 3,
          slices: [
            { week: weekNumber, hours: 1.5 },
            { week: weekNumber + 1, hours: 1.5 },
          ],
          day: addDays(ws, 2),
          due: addDays(ws, 5),
          notes: 'Work through McKinney chapter 11 examples in a notebook',
          googleTask: true,
        },
        {
          title: 'Draft 1-page Supply Chain Finance case outline',
          track: 'scf',
          hours: 2,
          slices: [{ week: weekNumber, hours: 2 }],
          day: addDays(ws, 4),
          due: addDays(ws, 6),
          notes: 'Summarize buyer, supplier, and bank cash-flow incentives',
          googleTask: true,
        },
      ],
    },
    null,
    2,
  );
}
