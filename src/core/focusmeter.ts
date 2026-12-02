import type { FocusSession, IndexedLedger, TaskDef } from './types';
import { pad } from './dates';

export interface FocusmeterParseResult {
  sessions: FocusSession[];
  tagColors: Record<string, string>;
  skipped: number;
}

export function fmParseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let f = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          f += '"';
          i++;
        } else {
          q = false;
        }
      } else {
        f += c;
      }
    } else if (c === '"') {
      q = true;
    } else if (c === ',') {
      row.push(f);
      f = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(f);
      rows.push(row);
      row = [];
      f = '';
    } else {
      f += c;
    }
  }
  if (f !== '' || row.length) {
    row.push(f);
    rows.push(row);
  }
  return rows;
}

export function fmSections(rows: string[][]): Record<string, Record<string, string>[]> {
  const out: Record<string, Record<string, string>[]> = {};
  for (let i = 0; i < rows.length; i++) {
    const m = /^Name:\s*(.+)$/.exec((rows[i][0] || '').trim());
    if (!m) continue;
    const head = rows[i + 1] || [];
    const list: Record<string, string>[] = [];
    for (let j = i + 2; j < rows.length; j++) {
      const r = rows[j];
      if (!r || !r[0] || /^Name:/.test(r[0]) || /^Settings\./.test(r[0])) break;
      const o: Record<string, string> = {};
      head.forEach((h, k) => {
        if (h) o[h] = r[k] == null ? '' : r[k];
      });
      list.push(o);
    }
    out[m[1].trim()] = list;
  }
  return out;
}

export function fmTs(str: unknown): { epoch: number; tz: number } | null {
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):(\d\d)(?:\.\d+)?(Z|[+-]\d\d:?\d\d)$/.exec(
    String(str || '').trim(),
  );
  if (!m) return null;
  const epoch = Math.round(Date.parse(String(str).trim()) / 1000);
  if (!Number.isFinite(epoch) || epoch < 946684800) return null;
  let tz = 0;
  if (m[7] !== 'Z') {
    const s = m[7].replace(':', '');
    tz = (s[0] === '-' ? -1 : 1) * (parseInt(s.slice(1, 3), 10) * 60 + parseInt(s.slice(3, 5), 10));
  }
  return { epoch, tz };
}

export function fmBuild(sec: Record<string, Record<string, unknown>[]>): FocusmeterParseResult {
  const S = sec.sessions || [];
  const T = sec.timeblocks || [];
  const tags = sec.tags || [];
  const tagColors: Record<string, string> = {};
  tags.forEach((t) => {
    try {
      const x = JSON.parse(String(t.extra || '{}'));
      if (t.tagValue && x.color) tagColors[String(t.tagValue)] = String(x.color);
    } catch {
      // ignore malformed tag metadata
    }
  });

  const blocksBy: Record<string, [number, number][]> = {};
  T.forEach((b) => {
    const t = fmTs(b.startTime);
    const d = parseInt(String(b.duration), 10);
    const sid = String(b.sessionId || '');
    if (t && d > 0 && sid) {
      (blocksBy[sid] = blocksBy[sid] || []).push([t.epoch, d]);
    }
  });

  const out: FocusSession[] = [];
  let skipped = 0;
  S.forEach((s) => {
    const st = fmTs(s.startTime);
    const en = fmTs(s.endTime);
    if (!st || !en) {
      skipped++;
      return;
    }
    const paused = parseInt(String(s.totalPausedTime || 0), 10) || 0;
    const sid = String(s.id || '');
    let blocks = (blocksBy[sid] || []).sort((a, b) => a[0] - b[0]);
    if (!blocks.length) {
      const d = en.epoch - st.epoch - paused;
      if (d > 0) blocks = [[st.epoch, d]];
    }
    const focus = blocks.reduce((a, b) => a + b[1], 0);
    const local = new Date((st.epoch + st.tz * 60) * 1000).toISOString();
    const rawKey = local.slice(0, 19).replace(/[-:]/g, '');
    out.push({
      key: rawKey,
      month: local.slice(0, 7),
      s: st.epoch,
      e: en.epoch,
      tz: st.tz,
      type: /rest/i.test(String(s.type || '')) ? 'rest' : 'work',
      tag: String(s.tags || '')
        .split(/[,;|]/)[0]
        .trim()
        .slice(0, 80),
      track: '',
      task: '',
      done: s.completed === 'Y',
      stop: s.stopped === 'Y',
      target: parseInt(String(s.duration || 0), 10) || 0,
      paused,
      focus,
      blocks,
      note: String(s.notes || '').slice(0, 300),
      src: 'focusmeter',
    });
  });

  return { sessions: out, tagColors, skipped };
}

export function fmParseAny(text: string): FocusmeterParseResult {
  const t = text.replace(/^\uFEFF/, '').trim();
  if (t[0] === '{' || t[0] === '[') {
    const j = JSON.parse(t);
    const pick = (k: string): Record<string, unknown>[] =>
      Array.isArray(j) ? (k === 'sessions' ? j : []) : j[k] || j[k.replace('-', '_')] || [];
    const sec: Record<string, Record<string, unknown>[]> = {
      sessions: pick('sessions'),
      timeblocks: pick('timeblocks'),
      tags: pick('tags'),
    };
    sec.sessions = sec.sessions.map((s) => ({
      ...s,
      completed: s.completed === true || s.completed === 'Y' || s.completed === 1 ? 'Y' : '',
      stopped: s.stopped === true || s.stopped === 'Y' || s.stopped === 1 ? 'Y' : '',
      tags: Array.isArray(s.tags)
        ? s.tags
            .map((x: unknown) =>
              typeof x === 'object' && x !== null
                ? (x as Record<string, string>).tagValue || (x as Record<string, string>).name || ''
                : String(x),
            )
            .join(',')
        : String(s.tags || ''),
    }));
    return fmBuild(sec);
  }
  return fmBuild(fmSections(fmParseCSV(t)));
}

export function exportSessionsCSV(
  idx: IndexedLedger,
  resolveTask: (id: string) => TaskDef | null,
): string {
  const rows: (string | number)[][] = [
    ['date', 'start', 'minutes', 'track', 'task_id', 'task', 'note', 'source', 'tag'],
  ];
  Object.keys(idx.list)
    .sort()
    .forEach((d) => {
      idx.list[d]
        .slice()
        .sort((a, b) => a.s.s - b.s.s)
        .forEach((e) => {
          const s = e.s;
          const L = new Date((s.s + (s.tz || 0) * 60) * 1000);
          const t = resolveTask(s.task);
          rows.push([
            d,
            `${pad(L.getUTCHours())}:${pad(L.getUTCMinutes())}`,
            Math.round((s.focus || 0) / 60),
            e.tr,
            s.task || '',
            t ? t.t : '',
            s.note || '',
            s.src || 'focusmeter',
            s.tag || '',
          ]);
        });
    });

  return rows
    .map((r) =>
      r
        .map((c) => {
          const str = String(c);
          return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
        })
        .join(','),
    )
    .join('\n');
}
