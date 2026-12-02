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
import { addDays, hrs, sumObj, today, weekStart } from './dates';
import { budgetOf, queryRange, queueForTrack, relaxSecInRange, resolveTask } from './scheduler';

export interface WireChatTurn {
  role: 'user' | 'model';
  text: string;
}

export type FormattedChatBlock =
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; items: string[] };

export const MAX_CHAT_TURNS = 20;
export const MAX_CHAT_MSG_CHARS = 4000;

/**
 * Validates and normalizes chat turns for sending to /api/gemini/chat.
 * Keeps at most the latest MAX_CHAT_TURNS non-empty messages with valid roles.
 */
export function sanitizeChatHistory(
  turns: ReadonlyArray<{ role?: string; text?: string }>,
): WireChatTurn[] {
  const cleaned: WireChatTurn[] = [];
  for (const item of turns) {
    if (!item || (item.role !== 'user' && item.role !== 'model')) continue;
    const text = String(item.text ?? '').trim().slice(0, MAX_CHAT_MSG_CHARS);
    if (!text) continue;
    cleaned.push({ role: item.role, text });
  }
  if (cleaned.length > MAX_CHAT_TURNS) {
    return cleaned.slice(cleaned.length - MAX_CHAT_TURNS);
  }
  return cleaned;
}

/**
 * Pure, XSS-safe formatter that splits plain/markdown-like text into paragraphs
 * and bullet lists so React renders everything through text nodes (no raw HTML).
 */
export function formatChatBlocks(raw: string): FormattedChatBlock[] {
  const normalized = String(raw || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const blocks: FormattedChatBlock[] = [];
  const lines = normalized.split('\n');
  let paraLines: string[] = [];
  let listItems: string[] = [];

  const flushPara = () => {
    if (paraLines.length > 0) {
      blocks.push({ kind: 'paragraph', text: paraLines.join('\n').trim() });
      paraLines = [];
    }
  };

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push({ kind: 'list', items: listItems });
      listItems = [];
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushPara();
      flushList();
      continue;
    }
    const bulletMatch = trimmed.match(/^(?:[-*•]|\d+[.)])\s+(.+)$/);
    if (bulletMatch) {
      flushPara();
      listItems.push(bulletMatch[1].trim());
    } else {
      flushList();
      paraLines.push(trimmed);
    }
  }

  flushPara();
  flushList();
  return blocks;
}

/**
 * Builds a concise plain-text snapshot of the user's current week in Program Ledger
 * so the Gemini Chat box can give personalized answers without sending raw bulk data.
 */
export function buildLedgerChatContext(params: {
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
  const we = addDays(ws, 7);
  const r = queryRange(idx, ws, we);
  const b = budgetOf(weekNumber, settings, budgets);
  const targetTotal = sumObj(b) || settings.weekly;
  const loggedTotal = Number(hrs(r.tot).toFixed(1));
  const relaxMin = Math.round(relaxSecInRange(idx, ws, we) / 60);

  const tracksLine = PLAN_TRACKS.map((t) => {
    const logged = hrs(r.byTrack[t] || 0).toFixed(1);
    const target = (b[t] || 0).toFixed(1);
    return `${TR[t].name}: ${logged}h/${target}h`;
  }).join(', ');

  const openTasks: string[] = [];
  for (const tr of QUEUE_TRACKS as QueueTrackId[]) {
    const q = queueForTrack(tr, custom);
    let added = 0;
    for (const id of q) {
      if (doneMap[id]) continue;
      const task = resolveTask(id, custom);
      if (!task || task.opt) continue;
      openTasks.push(`[${TR[tr].name}] ${task.t} (${task.h || 1}h)`);
      added += 1;
      if (added >= 2) break;
    }
  }

  return [
    `Date: ${today()} | Week ${weekNumber} (starts ${ws})`,
    `Progress: ${loggedTotal}h logged / ${targetTotal}h weekly target | Relax: ${relaxMin}m | Streak: ${gamification.streakDays}d | Level ${gamification.level} (${gamification.rank})`,
    `Tracks this week: ${tracksLine}`,
    openTasks.length ? `Top open tasks: ${openTasks.join('; ')}` : 'Top open tasks: none',
  ].join('\n');
}
