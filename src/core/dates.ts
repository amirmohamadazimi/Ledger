import { START } from './programData';

export const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
export const MONL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;
export const JM = [
  'Farvardin', 'Ordibehesht', 'Khordad', 'Tir', 'Mordad', 'Shahrivar',
  'Mehr', 'Aban', 'Azar', 'Dey', 'Bahman', 'Esfand',
] as const;

export const KIND_LABEL: Record<'teach' | 'exam' | 'break', string> = {
  teach: 'classes running',
  exam: 'exams',
  break: 'no classes',
};

export const pad = (n: number): string => String(n).padStart(2, '0');

/** Study days run from 03:00 AM until 03:00 AM the next calendar day. */
export const DAY_ROLLOVER_HOUR = 3;

export const toDay = (d: Date): string =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Converts a local Date to its logical study day (00:00–02:59 still counts as the previous day). */
export const toLedgerDay = (d: Date): string => {
  const shifted = new Date(
    d.getFullYear(),
    d.getMonth(),
    d.getDate(),
    d.getHours() - DAY_ROLLOVER_HOUR,
    d.getMinutes(),
    d.getSeconds(),
  );
  return toDay(shifted);
};

/** Converts an epoch-seconds timestamp + tzOffsetMin to its logical study day (03:00 AM rollover). */
export const ledgerDayFromEpoch = (epochSec: number, tzOffsetMin: number): string =>
  new Date((epochSec + tzOffsetMin * 60 - DAY_ROLLOVER_HOUR * 3600) * 1000)
    .toISOString()
    .slice(0, 10);

/** Logical hour within the 03:00–27:00 study day (00:30 -> 24.5, 02:30 -> 26.5, 03:00 -> 3.0). */
export const currentLedgerHour = (d: Date = new Date()): number => {
  const raw = d.getHours() + d.getMinutes() / 60;
  return raw < DAY_ROLLOVER_HOUR ? raw + 24 : raw;
};

/** Validates a YYYY-MM-DD calendar date string (rejects invalid dates like 2026-02-31). */
export const isValidDayString = (day: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const d = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === day;
};

export const today = (now?: Date): string => toLedgerDay(now || new Date());

export const addDays = (day: string, n: number): string => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export const dowOf = (day: string): number => new Date(`${day}T00:00:00Z`).getUTCDay();

export const diffDays = (a: string, b: string): number =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

/** Saturday-start week anchor for any day string YYYY-MM-DD */
export const weekStartOf = (day: string): string => addDays(day, -((dowOf(day) - 6 + 7) % 7));

/** 1-indexed week number relative to START (Saturday 2026-11-28) */
export const weekNo = (day: string): number =>
  Math.floor(diffDays(START, weekStartOf(day)) / 7) + 1;

export const weekStart = (w: number): string => addDays(START, 7 * (w - 1));

export const curWeek = (refDay?: string): number => weekNo(refDay || today());

export const fmtDay = (day: string): string =>
  `${Number(day.slice(8))} ${MON[Number(day.slice(5, 7)) - 1]}`;

export const fmtRange = (a: string, b: string): string =>
  a.slice(5, 7) === b.slice(5, 7)
    ? `${Number(a.slice(8))} to ${fmtDay(b)}`
    : `${fmtDay(a)} to ${fmtDay(b)}`;

/** Gregorian YYYY-MM-DD -> Jalali [jy, jm, jd] */
export function jalali(day: string): [number, number, number] {
  const gy = Number(day.slice(0, 4));
  const gm = Number(day.slice(5, 7));
  const gd = Number(day.slice(8));
  const g = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    355666 +
    365 * gy +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) +
    gd +
    g[gm - 1];
  let jy = -1595 + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = days < 186 ? 1 + (days % 31) : 1 + ((days - 186) % 30);
  return [jy, jm, jd];
}

export const fmtJ = (day: string): string => {
  const j = jalali(day);
  return `${j[2]} ${JM[j[1] - 1]}`;
};

export const fmtJY = (day: string): string => {
  const j = jalali(day);
  return `${j[2]} ${JM[j[1] - 1]} ${j[0]}`;
};

export const sumObj = (o: Record<string, number | undefined> | null | undefined): number => {
  let s = 0;
  if (!o) return 0;
  for (const k in o) {
    const v = o[k];
    if (typeof v === 'number' && Number.isFinite(v)) s += v;
  }
  return s;
};

export const r05 = (x: number): number => Math.round(x * 2) / 2;
export const r25 = (x: number): number => Math.round(x * 4) / 4;

export const fh = (h: number): string => {
  if (h >= 0.995) return `${Math.round(h * 10) / 10}h`;
  if (h > 0) return `${Math.max(1, Math.round(h * 60))}m`;
  return '0';
};

export const hrs = (sec: number): number => sec / 3600;

export const hm2h = (s: string): number => Number(s.slice(0, 2)) + Number(s.slice(3)) / 60;

export const weekLabel = (w: number, refDay?: string): string => {
  const d = addDays(weekStart(w), 6);
  const refYear = (refDay || today()).slice(0, 4);
  return (
    `week ${w}, by ${fmtDay(d)}` +
    (d.slice(0, 4) !== refYear ? ` ${d.slice(0, 4)}` : '') +
    (w > 52 ? ' (past this plan)' : '')
  );
};
