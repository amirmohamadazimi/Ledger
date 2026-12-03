import type {
  CalendarEvent,
  ClassItem,
  LedgerProgress,
  MilestoneDef,
  PeriodDef,
  PlanTrackId,
  QueueTrackId,
  TaskDef,
  TaskSlicesMap,
  TrackDef,
  TrackId,
  WeekDayPlansMap,
} from './types';

export const START = '2026-10-03';
export const BASE_WEEKLY = 34; // Sustainable study cap (29.0h desk + 5.0h commute audio)
export const MASTER_PLAN_START = '2026-12-03'; // Thu, 12 Azar 1405
export const ROADMAP = 'https://claude.ai/artifact/1AfRuQivUuM7CfPEiAUgqK';
export const SCFDOC = 'https://claude.ai/code/artifact/dc8f2dff-623b-434a-9638-874d3822eb00';

// Note: Internal track IDs ('quant', 'uni', 'scf', 'res', 'ai', 'career') stay fixed
// for 100% compatibility with Firestore security rules, saved sessions, and CSS tokens.
// GRE & AI Engineering are permanently purged (0 h/wk); the 'ai' slot now holds Languages (IELTS & German).
export const TRACKS: TrackDef[] = [
  { id: 'quant', name: 'Quant & Stats', long: 'Freund 8e retake & Quant roadmap (Q1–Q3)' },
  { id: 'uni', name: 'University', long: 'Kharazmi Fall 1405–1406 & Spring courses' },
  { id: 'scf', name: 'Plan C', long: 'Iran–China trade financing with Arash (capped)' },
  { id: 'res', name: 'Research', long: 'Dr. Mehrabian empirical DEA paper (Phase 1–2)' },
  { id: 'ai', name: 'Languages', long: 'IELTS 7.0+ & German B2 (GRE & AI Eng purged)' },
  { id: 'career', name: 'Career', long: 'Tehran capital market internships, GitHub & SEO' },
  { id: 'relax', name: 'Relax', long: '50/10 recovery and relaxing breaks' },
  { id: 'other', name: 'Other', long: 'Not assigned to a track' },
];

export const TR: Record<TrackId, TrackDef> = TRACKS.reduce(
  (acc, t) => {
    acc[t.id] = t;
    return acc;
  },
  {} as Record<TrackId, TrackDef>,
);

export const PLAN_TRACKS: PlanTrackId[] = ['quant', 'uni', 'scf', 'res', 'ai', 'career'];
export const QUEUE_TRACKS: QueueTrackId[] = ['quant', 'scf', 'res', 'ai', 'career'];

export const trackColor = (t: TrackId | string): string =>
  `var(--t-${t in TR ? t : 'other'})`;

export const PERIODS: PeriodDef[] = [
  {
    a: 1,
    b: 8,
    kind: 'teach',
    name: 'Fall 1405 Pre-Launch Baseline',
    short: 'Baseline',
    bud: { quant: 10, uni: 14, scf: 1.5, res: 5, ai: 2.5, career: 1 },
  },
  {
    a: 9,
    b: 11,
    kind: 'teach',
    name: 'Azar Crunch Cap (44h/wk)',
    short: 'Azar Crunch',
    bud: { quant: 13.5, uni: 16.5, scf: 0.5, res: 9.5, ai: 3.5, career: 0.5 },
  },
  {
    a: 12,
    b: 14,
    kind: 'teach',
    name: 'Late Azar & Dey Classes (39h/wk)',
    short: 'Dey Classes',
    bud: { quant: 7.5, uni: 18.5, scf: 0.5, res: 8.5, ai: 3.5, career: 0.5 },
  },
  {
    a: 15,
    b: 15,
    kind: 'exam',
    name: 'Forjeh Break & Research 85% Freeze',
    short: 'Forjeh',
    bud: { quant: 4, uni: 19, scf: 0, res: 12, ai: 3.5, career: 0.5 },
  },
  {
    a: 16,
    b: 18,
    kind: 'exam',
    name: 'Kharazmi Finals Window & Research Delivery',
    short: 'Finals',
    bud: { quant: 5, uni: 27, scf: 0.5, res: 2.5, ai: 3.5, career: 0.5 },
  },
  {
    a: 19,
    b: 19,
    kind: 'break',
    name: 'Between-Term Break & Internship Launch',
    short: 'Break',
    bud: { quant: 7, uni: 0, scf: 2, res: 2, ai: 17.5, career: 5.5 },
  },
  {
    a: 20,
    b: 24,
    kind: 'teach',
    name: 'Spring Steady State M3–M4 (34h/wk)',
    short: 'Spring 1',
    bud: { quant: 1.5, uni: 13.5, scf: 0.5, res: 0, ai: 15.5, career: 3 },
    est: true,
  },
  {
    a: 25,
    b: 26,
    kind: 'break',
    name: 'Nowruz 1406 Sprint (IELTS & Quant Q2)',
    short: 'Nowruz',
    bud: { quant: 8, uni: 2, scf: 2, res: 0, ai: 16, career: 6 },
  },
  {
    a: 27,
    b: 36,
    kind: 'teach',
    name: 'Spring Term M5–M6 — IELTS Sprint',
    short: 'Spring 2',
    bud: { quant: 1, uni: 15, scf: 0.5, res: 0, ai: 17, career: 0.5 },
    est: true,
  },
  {
    a: 37,
    b: 39,
    kind: 'exam',
    name: 'Spring Exams & IELTS 7.0+ Target Window',
    short: 'IELTS Window',
    bud: { quant: 0, uni: 19, scf: 0, res: 0, ai: 15, career: 0 },
    est: true,
  },
  {
    a: 40,
    b: 48,
    kind: 'break',
    name: 'Summer Surge M7–M8 — German Super-Intensive',
    short: 'Summer B1',
    bud: { quant: 7, uni: 0, scf: 1, res: 0, ai: 25, career: 1 },
    est: true,
  },
  {
    a: 49,
    b: 65,
    kind: 'teach',
    name: 'Autumn 2027 Surge M9–M12 — German B2 & Quant Q3',
    short: 'B2 + Quant Q3',
    bud: { quant: 12, uni: 2, scf: 0.5, res: 0, ai: 19, career: 0.5 },
    est: true,
  },
];

export const DAY_W: {
  teach: Record<PlanTrackId, Record<number, number>>;
  flat: Record<number, number>;
} = {
  teach: {
    quant: { 6: 0.1, 0: 0.15, 1: 0.15, 2: 0.1, 3: 0.15, 4: 0.15, 5: 0.2 },
    uni: { 6: 0.18, 0: 0.12, 1: 0.18, 2: 0.14, 3: 0.16, 4: 0.12, 5: 0.1 },
    scf: { 1: 0.4, 3: 0.3, 4: 0.3 },
    res: { 6: 0.12, 0: 0.2, 2: 0.18, 3: 0.12, 4: 0.16, 5: 0.22 },
    career: { 4: 0.6, 5: 0.4 },
    ai: { 6: 0.18, 0: 0.18, 2: 0.18, 3: 0.14, 4: 0.16, 5: 0.16 },
  },
  flat: { 6: 0.15, 0: 0.15, 1: 0.15, 2: 0.15, 3: 0.15, 4: 0.15, 5: 0.1 },
};

export const TERM1: [number, number] = [1, 14];

export const CLASSES: ClassItem[] = [
  { d: 6, s: '08:00', e: '09:30', n: 'Principles of Simulation', fa: 'اصول شبیه‌سازی', at: 'Kharazmi, room 201' },
  { d: 6, s: '10:00', e: '11:30', n: 'Industrial Plant Design', fa: 'طراحی ایجاد صنایع', at: 'Kharazmi, room 112' },
  { d: 6, s: '13:30', e: '15:00', n: 'Corporate Finance', fa: 'مالی شرکتی', at: 'Kharazmi, room 134' },
  { d: 0, s: '07:30', e: '09:00', n: 'Production Planning', fa: 'برنامه‌ریزی تولید', at: 'other university' },
  { d: 1, s: '08:00', e: '09:30', n: 'Warehouse and Inventory Management', fa: 'مبانی مدیریت انبار و موجودی', at: 'Kharazmi, room 201' },
  { d: 1, s: '10:00', e: '12:00', n: 'Islamic Revolution of Iran', fa: 'انقلاب اسلامی ایران', at: 'Kharazmi, room 215' },
  { d: 2, s: '07:30', e: '09:00', n: 'Production Planning', fa: 'برنامه‌ریزی تولید', at: 'other university' },
  { d: 2, s: '10:00', e: '11:30', n: 'Warehouse and Inventory Management', fa: 'مبانی مدیریت انبار و موجودی', at: 'Kharazmi, room 201' },
  { d: 2, s: '13:30', e: '15:00', n: 'Industrial Plant Design', fa: 'طراحی ایجاد صنایع', at: 'Kharazmi, room 112' },
  { d: 3, s: '08:00', e: '09:30', n: 'Microeconomics', fa: 'اقتصاد خرد', at: 'other university (end time estimate)' },
  { d: 3, s: '10:00', e: '11:30', n: 'Corporate Finance', fa: 'مالی شرکتی', at: 'Kharazmi, room 134' },
  { d: 3, s: '13:30', e: '15:00', n: 'Principles of Simulation', fa: 'اصول شبیه‌سازی', at: 'Kharazmi, room 201' },
];

export const EVENTS: CalendarEvent[] = [
  { day: '2026-12-03', t: 'Master Plan Launch (12 Azar) — 8-day crunch begins; confirm Inventory Midterm anomaly', k: 'info' },
  { day: '2026-12-05', t: 'Campus Actions: Collect Dr. Abouei Corporate Finance syllabus/quizzes & Stats retake scope', k: 'info' },
  { day: '2026-12-08', t: 'DUE: Warehouse & Inventory Management HW', k: 'exam' },
  { day: '2026-12-09', t: 'DUE: All 3 Simulation Projects + Send 12-question Plan C memo to Arash', k: 'exam' },
  { day: '2026-12-10', t: 'HARD CUTOFF: Research Phase 1 Proposal PDF to Dr. Mehrabian + Weekly Audit (20:30)', k: 'mile' },
  { day: '2026-12-11', t: 'FLAGGED ANOMALY: Inventory Midterm (Iran Friday! Verify online / Thu 19 or Sat 21 Azar)', k: 'exam' },
  { day: '2026-12-12', t: 'Primary fallback date for Inventory Midterm', k: 'info' },
  { day: '2026-12-20', t: 'Midterm: Production Planning (Confirmed Sunday, 29 Azar)', k: 'exam' },
  { day: '2026-12-21', t: 'End of Azar / Freund Tier-1 floor (Ch. 6, 8, 10–11) + Yalda', k: 'mile' },
  { day: '2026-12-23', t: 'Holiday: Birth of Imam Ali (deep-work buffer for Freund Ch. 12–13 / DEA)', k: 'info' },
  { day: '2026-12-24', t: 'Research Gate 2: All DEA & benchmark solvers converge with zero failures', k: 'mile' },
  { day: '2027-01-06', t: "Kharazmi Classes End + Mab'ath holiday (last class Tue Jan 5) + Research Gate 3 tables", k: 'mile' },
  { day: '2027-01-07', t: 'Pre-Finals Study Break (Forjeh) begins (Jan 7–15)', k: 'info' },
  { day: '2027-01-12', t: 'CRITICAL GATE 4: Research 85% Manuscript Freeze (4 days before finals)', k: 'mile' },
  { day: '2027-01-16', t: 'Kharazmi Fall 1405–1406 Finals Window opens (Jan 16 – Feb 2; Finals Quarantine)', k: 'exam' },
  { day: '2027-01-17', t: 'Exam: Islamic Revolution of Iran, 08:00–10:00', k: 'exam' },
  { day: '2027-01-19', t: 'Exam: Principles of Simulation, 10:00–12:00', k: 'exam' },
  { day: '2027-01-23', t: 'Exam: Industrial Plant Design, 10:00–12:00', k: 'exam' },
  { day: '2027-01-24', t: "Holiday: Mid-Sha'ban (protected mid-finals recovery / catch-up day)", k: 'info' },
  { day: '2027-01-30', t: 'Exam: Corporate Finance (Target 20/20), 10:00–12:00', k: 'exam' },
  { day: '2027-02-01', t: 'Exam: Warehouse and Inventory Management, 10:00–12:00', k: 'exam' },
  { day: '2027-02-03', t: 'FINAL DELIVERY: Research Phase 2 Paper & GitHub Replication Repo to Dr. Mehrabian', k: 'mile' },
  { day: '2027-02-11', t: 'Revolution Day & Tehran Spring Internship Wave Launch', k: 'mile' },
  { day: '2027-03-10', t: 'Eid al-Fitr holidays (Mar 10–11, approx.)', k: 'info' },
  { day: '2027-03-21', t: 'Nowruz 1406 (2-week break: IELTS & Quant Q2 / Internship sprint)', k: 'info' },
  { day: '2027-04-15', t: 'Confirm abroad IDP IELTS center via email (Dubai / Istanbul / Yerevan)', k: 'mile' },
  { day: '2027-06-03', t: 'IELTS Band 7.0+ Target Window opens (Jun 3 – Jul 3, 2027)', k: 'mile' },
  { day: '2027-08-03', t: '8-Month German Checkpoint: Solid A2+/B1 mock ≥ 70%', k: 'mile' },
  { day: '2027-12-01', t: 'German B2 Official Exam Ready Window (Nov–Dec 2027)', k: 'mile' },
];

export const PHASE_NAME: Record<string, string> = {
  B0: 'Verified Banked Baseline (Pre-Dec 3)',
  F1: 'Freund 8e Tier 1 (Azar Core)',
  F2: 'Freund 8e Tier 2 (Dey)',
  F3: 'Freund 8e Tier 3 (Syllabus-Only)',
  Q2: 'Quant Phase Q2 (Feb–Jul 2027)',
  Q3: 'Quant Phase Q3 (Aug–Dec 2027)',
};

export const TASKS: Record<string, TaskDef> = {};
export const QUEUE: Record<QueueTrackId, string[]> = {
  quant: [],
  scf: [],
  res: [],
  ai: [],
  career: [],
};

function addTask(
  track: QueueTrackId,
  id: string,
  t: string,
  h: number,
  extra: Partial<TaskDef> = {},
) {
  TASKS[id] = { id, t, h, track, grp: extra.grp || 'Tasks', ...extra };
  QUEUE[track].push(id);
}

// =========================================================================
// 1. QUANT & STATS TRACK (Freund 8e Retake + Zero-Duplication Quant Roadmap)
// =========================================================================
(
  [
    // Verified Banked Baseline (pre-completed through Dec 2, 2026)
    ['bank-py-sql', 'Banked: Python, pandas, SQL & warehouse/data workflows', 40, 'B0', false, 'Verified completed prior to Dec 3, 2026.'],
    ['bank-mit401', 'Banked: MIT 15.401 Finance Theory I core (Intro, PV, Fixed Income, Equities)', 20, 'B0', false, 'Verified completed prior to Dec 3, 2026.'],
    ['bank-fr15', 'Banked: Freund Mathematical Statistics 8e Chapters 1–5', 30, 'B0', false, 'Verified completed prior to Dec 3, 2026.'],

    // Immediate Dec 3–10 Crunch — Freund Stats
    ['fr-ch6-a', '[P1] Freund Stats Ch. 6: Gamma/Exp/Chi-Sq/Normal + cross-check 82+10p audited notes', 2, 'F1', false, 'Fri Dec 4 (13 Azar). Exit: remaining Ch. 6 sections mastered.'],
    ['fr-ch6-b', '[P1] Freund Stats Ch. 6 Finish: Solve 12–15 targeted exercises + preview Ch. 7 CDF', 1.5, 'F1', false, 'Mon Dec 7 (16 Azar). Exit: Ch. 6 Tier-1 floor locked.'],
    ['fr-ch7-a', '[P1] Freund Stats Ch. 7: 1-variable transformation technique + note check', 1.5, 'F2', false, 'Wed Dec 9 (18 Azar). Trim-eligible if Sim/Inventory overruns.'],
    ['fr-ch7-b', '[P1] Freund Stats: Ch. 7 selected problems + Ch. 8 preview', 1.5, 'F2', false, 'Thu Dec 10 (19 Azar). Prepares Ch. 8 sprint starting Dec 11.'],

    // Freund 8e Tier 1 Core (Dec 11 – Dec 26)
    ['fr-ch8', 'Freund 8e Ch. 8: Sampling Distributions (t, chi-square, F, order stats)', 9, 'F1', false, 'Target Dec 11–14. Tier-1 retake core.'],
    ['fr-ch10', 'Freund 8e Ch. 10: Point Estimation (MLE, Method of Moments, sufficiency, Rao-Blackwell)', 10.5, 'F1', false, 'Target Dec 15–18. Tier-1 retake core.'],
    ['fr-ch11', 'Freund 8e Ch. 11: Interval Estimation (means, variances, proportions)', 8, 'F1', false, 'Target Dec 19–21 (Yalda Tier-1 floor).'],
    ['fr-ch12', 'Freund 8e Ch. 12: Hypothesis Testing Theory (Neyman-Pearson, LRT, power)', 9, 'F1', false, 'Target Dec 21–24 (Imam Ali holiday buffer).'],
    ['fr-ch13', 'Freund 8e Ch. 13: Tests for Means, Variances & Proportions', 8.5, 'F1', false, 'Target Dec 24–26. Completes Tier-1 core.'],

    // Freund 8e Tier 2 (Dey)
    ['fr-ch7-full', 'Freund 8e Ch. 7 Full: Multi-variable Jacobian & MGF transformation technique', 8, 'F2', false, 'Target Dec 27–30. Tier-2 Dey coverage.'],
    ['fr-ch14', 'Freund 8e Ch. 14: Regression & Correlation (OLS, inference, prediction intervals)', 8.5, 'F2', false, 'Target Dec 31–Jan 4. Bridges directly into financial econometrics.'],

    // Freund 8e Tier 3 (Deferred / optional unless on syllabus)
    ['fr-ch9', 'Optional: Freund 8e Ch. 9 Decision Theory (only if on retake syllabus)', 5.5, 'F3', true, 'Deferred unless confirmed on Dr. Abouei / retake syllabus.'],
    ['fr-ch15', 'Optional: Freund 8e Ch. 15 Analysis of Variance (only if on retake syllabus)', 6.5, 'F3', true, 'Deferred unless confirmed on retake syllabus.'],
    ['fr-ch16', 'Optional: Freund 8e Ch. 16 Nonparametric Tests (only if on retake syllabus)', 5.5, 'F3', true, 'Deferred unless confirmed on retake syllabus.'],

    // Quant Roadmap Phase Q2 (Feb–Jul 2027)
    ['q2-mit401', 'Quant Q2: Finish remaining 8 modules of MIT 15.401 Finance Theory I', 24, 'Q2', false, 'Feb–Jul 2027 (zero duplication with Corporate Finance).'],
    ['q2-sheppard', 'Quant Q2: Kevin Sheppard Python & Financial Econometrics (arch GARCH + linearmodels Fama-MacBeth/Newey-West)', 36, 'Q2', false, 'Feb–Jul 2027. Hands-on TSE & Ken French econometric notebooks.'],

    // Quant Roadmap Phase Q3 (Aug–Dec 2027, 10–15h/wk)
    ['q3-axler', 'Quant Q3: Axler Linear Algebra Done Right (4e) core proofs & matrix decompositions', 45, 'Q3', false, 'Aug–Dec 2027.'],
    ['q3-ee364a', 'Quant Q3: Stanford EE364A Convex Optimization (CVXPY) + Boyd Multi-Period Trading', 50, 'Q3', false, 'Aug–Dec 2027. Direct bridge to portfolio optimization.'],
    ['q3-paleologo', 'Quant Q3: Paleologo Elements of Quantitative Investing (factor risk & alpha construction)', 35, 'Q3', false, 'Aug–Dec 2027.'],
    ['q3-kellyxiu', 'Quant Q3: Kelly & Xiu Financial Machine Learning (rigorous empirical asset pricing)', 40, 'Q3', false, 'Aug–Dec 2027.'],
    ['q3-stat110', 'Quant Q3: Harvard Stat 110 & Green Book quant probability interview drills', 35, 'Q3', false, 'Aug–Dec 2027.'],
  ] as [string, string, number, string, boolean, string][]
).forEach(([id, title, hours, ph, opt, note]) =>
  addTask('quant', id, title, hours, {
    grp: `${PHASE_NAME[ph]}`,
    ph,
    opt,
    note,
  }),
);

// =========================================================================
// 2. RESEARCH TRACK (Dr. Mehrabian — Negative-Data RDM+ & Cross-Efficiency DEA)
// =========================================================================
(
  [
    // Phase 1 Proposal (Immediate Dec 3–10 Hard Cutoff)
    ['res-p1-gap', '[P0] Research Proposal: Review Memo 5 + Keshav Pass 1 (Murthi 1997, Portela 2004, Lim 2014) & Gap Matrix', 2.5, 'Phase 1: Proposal (Due Thu Dec 10)', 'Thu Dec 3 (12 Azar). Exit: completed 3-paper Gap Matrix.'],
    ['res-p1-method', '[P0] Research Proposal: Problem Statement, RDM+/Cross-Efficiency DEA vs Sharpe/CVaR/1/N methodology', 3.5, 'Phase 1: Proposal (Due Thu Dec 10)', 'Fri Dec 4 (13 Azar). Exit: clean mathematical specification.'],
    ['res-p1-data', '[P0] Research Proposal: Verify TSE ticker pipeline (pytse-client/finpy-tse) & Ken French 49 schema', 1.5, 'Phase 1: Proposal (Due Thu Dec 10)', 'Sat Dec 5 (14 Azar). Exit: confirmed downloadable sample tables.'],
    ['res-p1-draft', '[P0] Research Proposal Full Draft: Abstract, RQ, Data, Empirical Design & 8-Week WBS', 2.5, 'Phase 1: Proposal (Due Thu Dec 10)', 'Sun Dec 6 (15 Azar). Exit: complete continuous draft.'],
    ['res-p1-audit', '[P0] Research Proposal Self-Audit: Keshav 5 Cs, tighten math notation & clean citations', 2, 'Phase 1: Proposal (Due Thu Dec 10)', 'Tue Dec 8 (17 Azar). Exit: zero notation inconsistencies.'],
    ['res-p1-final', '[P0] Research Proposal Finalization: Final proofread, export clean PDF & draft Dr. Mehrabian email', 1.5, 'Phase 1: Proposal (Due Thu Dec 10)', 'Wed Dec 9 (18 Azar). Exit: publication-grade PDF ready to send.'],
    ['res-p1-submit', '[P0] HARD CUTOFF: Deliver finalized Research Phase 1 Proposal PDF to Dr. Mehrabian', 0.25, 'Phase 1: Proposal (Due Thu Dec 10)', 'Thu Dec 10 (19 Azar). Non-negotiable advisor handoff.'],

    // Phase 2 WBS (Dec 11 – Feb 3 Final Delivery)
    ['res-p2a', 'Research Phase 2A (Dec 11–17): Keshav Pass 2–3 on 8–10 core papers + TSE & Ken French 49 ingestion pipeline', 9.5, 'Phase 2: Paper & Replication Repo (Due Feb 3)', 'Gate: reproducible CSV/Parquet panel ready.'],
    ['res-p2b', 'Research Phase 2B (Dec 18–24): Code RDM+ DEA LP, Cross-Efficiency, Mean-CVaR, Ledoit-Wolf, Sharpe/Sortino, 1/N in CVXPY/SciPy', 9.5, 'Phase 2: Paper & Replication Repo (Due Feb 3)', 'GATE 2 (Thu Dec 24): All DEA & benchmark solvers converge with zero failures.'],
    ['res-p2c', 'Research Phase 2C (Dec 25–31): Full walk-forward backtests (24m/36m lookbacks) on TSE + Ken French 49; log all trials for DSR/PBO', 8.5, 'Phase 2: Paper & Replication Repo (Due Feb 3)', 'Exit: complete trial log & out-of-sample return series.'],
    ['res-p2d', 'Research Phase 2D (Jan 1–7): Bull/drawdown splits, liquidity filters, Newey-West/bootstrap Sharpe tests, cost breakeven curves', 8.5, 'Phase 2: Paper & Replication Repo (Due Feb 3)', 'GATE 3 (Wed Jan 6): Send preliminary Results Pack & tables to Dr. Mehrabian.'],
    ['res-p2e', 'Research Phase 2E (Jan 8–12 Forjeh): Rapid LaTeX/Overleaf manuscript drafting -> 85% Freeze', 12, 'Phase 2: Paper & Replication Repo (Due Feb 3)', 'CRITICAL GATE 4 (Tue Jan 12): 85% Manuscript Freeze 4 days before finals.'],
    ['res-p2-quar', 'Research Finals Quarantine (Jan 13–Feb 2): Collect advisor comments async; light edits on Sun Jan 24 holiday only', 2, 'Phase 2: Paper & Replication Repo (Due Feb 3)', 'Zero research coding during Kharazmi finals window.'],
    ['res-p2f', 'Research Phase 2F (Feb 2–3): Final polish, publish GitHub replication repo & submit Final PDF to Dr. Mehrabian', 5, 'Phase 2: Paper & Replication Repo (Due Feb 3)', 'FINAL DELIVERY: Wed Feb 3, 2027 (14 Bahman).'],
  ] as [string, string, number, string, string][]
).forEach(([id, title, hours, grp, note]) => addTask('res', id, title, hours, { grp, note }));

// =========================================================================
// 3. PLAN C TRACK (Iran–China Trade Financing with Arash — Capped <=2.5h/wk)
// =========================================================================
(
  [
    ['planc-draft', '[P2] Plan C: Draft 12-question deal-scoping memo for Arash', 0.5, 'Stage-Gate 1: Scoping (Zero Capital)', 'Thu Dec 3 (12 Azar). Trim-eligible if P0 blocks run long.'],
    ['planc-excel', '[P2] Plan C: Build FX-spread & landed-cost Excel skeleton (300k vs 198k Toman sensitivity)', 1, 'Stage-Gate 1: Scoping (Zero Capital)', 'Mon Dec 7 (16 Azar). Models parallel vs NIMA FX spread.'],
    ['planc-send', '[P2] Plan C: Send structured 12-question deal-scoping memo to Arash', 1, 'Stage-Gate 1: Scoping (Zero Capital)', 'Wed Dec 9 (18 Azar). Hard gate before any further work.'],
    ['planc-vet', 'Plan C Stage-Gate 2: Review Arash written Q1–12 answers & vet contract/collateral with commercial attorney', 6, 'Stage-Gate 2: Legal & Sharia Vetting', 'Capped <=2.5h/wk. Zero personal capital deployed before legal sign-off.'],
    ['planc-pilot', 'Plan C Stage-Gate 3: Small verified micro-pilot settlement review (only if Stage-Gate 2 passes)', 10, 'Stage-Gate 3: Micro-Pilot', 'Proceed strictly after written terms & collateral verification.'],
  ] as [string, string, number, string, string][]
).forEach(([id, title, hours, grp, note]) =>
  addTask('scf', id, title, hours, { grp, note, link: SCFDOC }),
);

// =========================================================================
// 4. LANGUAGES TRACK (Internal slot 'ai' — IELTS 7.0+ & German B2; AI/GRE Purged)
// =========================================================================
(
  [
    // Immediate Dec 3–10 Crunch — IELTS & German Launch
    ['ielts-d1', '[P1] IELTS: 10-sentence GRA diagnostic rewrite targeting recurring grammar errors', 0.5, 'IELTS Phase I1 (Dec–Jan · Error Extinction)', 'Thu Dec 3 (12 Azar). Target: EFSR >= 60%.'],
    ['ielts-d2', '[P1] IELTS: Timed 20m Task 2 body paragraph + 15m recorded Speaking Part 2 + EFSR count', 0.75, 'IELTS Phase I1 (Dec–Jan · Error Extinction)', 'Fri Dec 4 (13 Azar). Log error-free sentence ratio.'],
    ['ger-d2', '[P2] German A1 Launch: Sounds, umlauts, sein/haben (DW Nicos Weg Ep. 1–2)', 0.5, 'German Phase G1 (Dec–Feb · A1.1 Survival)', 'Fri Dec 4 (13 Azar).'],
    ['lang-com-d3', '[Commute] Commute Audio: German A1 audio (25m) + IELTS academic collocation/shadowing (20m)', 0.75, 'IELTS Phase I1 (Dec–Jan · Error Extinction)', 'Sat Dec 5 (14 Azar). Uses 5h/wk commute envelope.'],
    ['lang-com-d4', '[Commute] Commute Audio: German A1 phrases + IELTS Speaking cue-card rehearsal', 0.75, 'IELTS Phase I1 (Dec–Jan · Error Extinction)', 'Sun Dec 6 (15 Azar).'],
    ['lang-com-d6', '[Commute] Commute Audio: German A1 vocab + IELTS shadowing', 0.75, 'IELTS Phase I1 (Dec–Jan · Error Extinction)', 'Tue Dec 8 (17 Azar).'],
    ['ielts-d7', '[P1] IELTS: Timed Task 1/2 paragraph rewrite + 15m recorded Speaking cue card', 0.75, 'IELTS Phase I1 (Dec–Jan · Error Extinction)', 'Wed Dec 9 (18 Azar).'],
    ['ger-d8', '[P2] German A1 Desk: V2 word-order rule, present verbs, 20 nouns with articles (der/die/das)', 0.75, 'German Phase G1 (Dec–Feb · A1.1 Survival)', 'Thu Dec 10 (19 Azar).'],

    // IELTS Phases I2–I4 (Feb – Jul 2027, 350–400h total)
    ['ielts-i2', 'IELTS Phase I2 (Feb–Mar, 11.5h/wk): 6-step writing rewrite loop + Speaking Part 2 fluency -> EFSR >= 70%', 75, 'IELTS Phases I2–I4 (Target Band 7.0+ by Jul 2027)', 'Feb–Mar 2027. Sustainable 34h/wk regime.'],
    ['ielts-idp', 'IELTS Logistics Gate (by Apr 2027): Email & confirm abroad IDP test center (Dubai / Istanbul / Yerevan)', 2, 'IELTS Phases I2–I4 (Target Band 7.0+ by Jul 2027)', 'Book early to lock June/July 2027 slot.'],
    ['ielts-i3', 'IELTS Phase I3 (Apr–May, 11.5h/wk): 12 externally graded scripts + 8 full speaking mocks -> Band >= 7.0', 95, 'IELTS Phases I2–I4 (Target Band 7.0+ by Jul 2027)', 'Apr–May 2027.'],
    ['ielts-i4', 'IELTS Phase I4 (Jun–Jul, 12–15h/wk): 4 full timed mocks + Official IELTS Band 7.0+ Exam abroad', 60, 'IELTS Phases I2–I4 (Target Band 7.0+ by Jul 2027)', 'Target window: Jun 3 – Jul 3, 2027.'],

    // German Phases G2–G4 (Mar – Dec 2027, 600–800h total)
    ['ger-g2', 'German Phase G2 (Mar–Jun, 6h/wk): Complete A1 -> Solid A2 + Goethe A1/A2 mock exams', 100, 'German Phases G2–G4 (B1 Aug 2027 -> B2 Nov–Dec 2027)', 'Mar–Jun 2027 alongside Spring term.'],
    ['ger-g3', 'German Phase G3 (Jul–Aug Summer Surge, 24–28h/wk): Intensive B1 immersion -> Aug 3 A2+/B1 mock >= 70%', 210, 'German Phases G2–G4 (B1 Aug 2027 -> B2 Nov–Dec 2027)', '8-Month Checkpoint: Tue Aug 3, 2027.'],
    ['ger-g4', 'German Phase G4 (Sep–Dec, 18–20h/wk): Full B2 mastery + verify TestDaF Tehran / abroad Goethe/ÖSD B2 3m prior', 290, 'German Phases G2–G4 (B1 Aug 2027 -> B2 Nov–Dec 2027)', 'Target: Official B2 Ready Nov–Dec 2027.'],
  ] as [string, string, number, string, string][]
).forEach(([id, title, hours, grp, note]) => addTask('ai', id, title, hours, { grp, note }));

// =========================================================================
// 5. CAREER TRACK (Weekly Audit, 3 Iran-Native GitHub Artifacts, Tehran Internships, SEO)
// =========================================================================
(
  [
    ['car-audit1', '[P0] Weekly Audit & Re-Plan Ritual (20:30–21:15): Log planned vs actual hours, update ledger, lock Wk 2 Golestan slots', 0.75, 9, 'Weekly Governance', 'Thu Dec 10 (19 Azar). Repeats every Thursday evening.'],
    ['car-gh1', 'GitHub Artifact 1: Codal & TSETMC Fundamental Valuation Workbook (198k vs 300k FX sensitivity)', 8, 12, '3 Iran-Native GitHub Artifacts', 'Showcase for Dr. Abouei & Tehran buy-side/IB applications.'],
    ['car-gh2', 'GitHub Artifact 2: Publish Dr. Mehrabian Empirical DEA Paper Replication Repo (clean README & notebooks)', 4, 18, '3 Iran-Native GitHub Artifacts', 'Ships with Research Phase 2 final delivery (Wed Feb 3, 2027).'],
    ['car-gh3', 'GitHub Artifact 3: Tehran Fixed-Income & Gold ETF (Gohar/Ayar) Inflation-Hedge Dashboard', 8, 19, '3 Iran-Native GitHub Artifacts', 'Targets Tehran asset managers & brokerage research desks.'],
    ['car-intern-wave', 'Tehran Internship Wave (Mid-Bahman / Feb 2027): Apply to Kian, Mofid, Agah, Saman (check exemption), Lotus Parsian & Amin/Tamadon/Novin via Dr. Abouei, Charisma/Firoozeh/Eghtesad Bidar (fallback Tadbir Pardaz/Mabna)', 10, 19, 'Tehran Capital Market Internships', 'Launch around Thu Feb 11 (22 Bahman) with CV + 3 GitHub repos.'],
    ['car-seo', 'SEO Capital Market Principles Exam Prep: Self-study 1405 two-volume prep books / Ariana Ghalam (Bahman–Esfand)', 24, 19, 'Capital Market Credentials', 'Strengthens Tehran brokerage, IB & asset-management placement.'],
  ] as [string, string, number, number, string, string][]
).forEach(([id, title, hours, minW, grp, note]) =>
  addTask('career', id, title, hours, { minW, grp, note }),
);

// =========================================================================
// 6. UNIVERSITY TRACK (Courses + Concrete Fall 1405–1406 Deliverables)
// =========================================================================
export const UNI: [string, string, string][] = [
  ['uni-cf', 'Corporate Finance (Dr. Abouei — Target 20/20)', 'مالی شرکتی'],
  ['uni-sim', 'Principles of Simulation (3 Projects due Dec 9)', 'اصول شبیه‌سازی'],
  ['uni-plant', 'Industrial Plant Design + Solar Project Fund', 'طراحی ایجاد صنایع'],
  ['uni-inv', 'Warehouse & Inventory Management (HW Dec 8, Midterm ~Dec 11)', 'مبانی مدیریت انبار و موجودی'],
  ['uni-pp', 'Production Planning (Midterm Sun Dec 20)', 'برنامه‌ریزی تولید'],
  ['uni-micro', 'Microeconomics', 'اقتصاد خرد'],
  ['uni-rev', 'Islamic Revolution of Iran', 'انقلاب اسلامی ایران'],
  ['uni-phys2', 'Physics 2 Lab (Same-day reports, <=1h/wk)', 'آزمایشگاه فیزیک ۲'],
  ['uni-spring', 'Spring 1406 Courses (15–16h/wk steady state)', 'دروس نیمسال بهار'],
];

UNI.forEach(([id, title, fa]) => {
  TASKS[id] = { id, t: title, fa, track: 'uni', h: 0, grp: 'Courses' };
});

export const UNI_DELIVERABLES: {
  id: string;
  t: string;
  h: number;
  grp: string;
  note: string;
}[] = [
  // Dec 3–10 Crunch Deliverables
  { id: 'u-inv-anom', t: '[P0] Verify Inventory Midterm anomaly (Fri 20 Azar vs Thu 19 / Sat 21) via Telegram/LMS', h: 0.25, grp: 'Dec 3–10 Crunch Deliverables', note: 'Thu Dec 3 (12 Azar). Immediate check.' },
  { id: 'u-sim1', t: '[P0] Simulation Project 1: Audit all 3 prompts, setup software & complete Project 1', h: 2, grp: 'Dec 3–10 Crunch Deliverables', note: 'Thu Dec 3 (12 Azar). 7.25h total budget across all 3 projects.' },
  { id: 'u-inv-hw1', t: '[P0] Inventory HW Part 1: Read problem set, derive equations & solve Part 1', h: 1.5, grp: 'Dec 3–10 Crunch Deliverables', note: 'Thu Dec 3 (12 Azar). Due Tue Dec 8.' },
  { id: 'u-ind-d1', t: '[P1] Industrial Plant Design Session 1: Map Prof. Sabt slides & Solar Fund into weekly deliverables', h: 1.5, grp: 'Dec 3–10 Crunch Deliverables', note: 'Thu Dec 3 (12 Azar).' },
  { id: 'u-sim23', t: '[P0] Simulation Projects 2 & 3: Finish Project 2 completely & build core model for Project 3', h: 2.5, grp: 'Dec 3–10 Crunch Deliverables', note: 'Fri Dec 4 (13 Azar).' },
  { id: 'u-ind-d2', t: '[P1] Industrial Design: Forecasting & location calculations block', h: 1.5, grp: 'Dec 3–10 Crunch Deliverables', note: 'Fri Dec 4 (13 Azar).' },
  { id: 'u-campus', t: '[P0] Campus Actions: Collect Dr. Abouei CorpFin syllabus/quizzes, Stats retake scope, Golestan amendment & Saman eligibility', h: 0.5, grp: 'Dec 3–10 Crunch Deliverables', note: 'Sat Dec 5 (14 Azar).' },
  { id: 'u-inv-hw2', t: '[P0] Inventory HW Part 2: Complete, verify calculations & format PDF (3 days early!)', h: 2, grp: 'Dec 3–10 Crunch Deliverables', note: 'Sat Dec 5 (14 Azar). 3-day safety buffer before Tue Dec 8.' },
  { id: 'u-cf-d3', t: '[P0] Corporate Finance 20/20: Post-class consolidation + worked valuation/WACC problems', h: 1.5, grp: 'Dec 3–10 Crunch Deliverables', note: 'Sat Dec 5 (14 Azar).' },
  { id: 'u-ind-d3', t: '[P1] Industrial Design: Daily deliverable block (Sat Dec 5)', h: 1, grp: 'Dec 3–10 Crunch Deliverables', note: 'Sat Dec 5 (14 Azar).' },
  { id: 'u-sim3', t: '[P0] Simulation Project 3: Finish Project 3, run replication & sensitivity checks', h: 1.5, grp: 'Dec 3–10 Crunch Deliverables', note: 'Sun Dec 6 (15 Azar).' },
  { id: 'u-ind-d4', t: '[P1] Industrial Design: Daily deliverable block (Sun Dec 6)', h: 1, grp: 'Dec 3–10 Crunch Deliverables', note: 'Sun Dec 6 (15 Azar).' },
  { id: 'u-pp-d4', t: '[P1] Production Planning: Same-day lecture consolidation (prevents 29 Azar cram)', h: 0.5, grp: 'Dec 3–10 Crunch Deliverables', note: 'Sun Dec 6 (15 Azar).' },
  { id: 'u-inv-mt1', t: '[P0] Inventory Midterm Prep Block 1: EOQ, quantity discounts, ROP, safety-stock formula sheet', h: 2, grp: 'Dec 3–10 Crunch Deliverables', note: 'Mon Dec 7 (16 Azar).' },
  { id: 'u-cf-d5', t: '[P0] Corporate Finance 20/20: Practice problem set + quiz formula sheet', h: 1.5, grp: 'Dec 3–10 Crunch Deliverables', note: 'Mon Dec 7 (16 Azar).' },
  { id: 'u-sim-qa', t: '[P0] Simulation Final QA: Format plots, tables & zip/PDF package for all 3 projects (2 days early)', h: 1, grp: 'Dec 3–10 Crunch Deliverables', note: 'Mon Dec 7 (16 Azar).' },
  { id: 'u-ind-d5', t: '[P1] Industrial Design: Daily deliverable block (Mon Dec 7)', h: 1, grp: 'Dec 3–10 Crunch Deliverables', note: 'Mon Dec 7 (16 Azar).' },
  { id: 'u-inv-hwchk', t: '[P0] Inventory HW Final Check: Proofread & print/upload check for Tue Dec 8 submission', h: 0.5, grp: 'Dec 3–10 Crunch Deliverables', note: 'Mon Dec 7 (16 Azar).' },
  { id: 'u-inv-sub', t: '[P0] SUBMIT Inventory HW + Verify receipt', h: 0.25, grp: 'Dec 3–10 Crunch Deliverables', note: 'Tue Dec 8 (17 Azar). Hard deadline.' },
  { id: 'u-inv-mt2', t: '[P0] Inventory Midterm Prep Block 2: Stochastic models, newsvendor/service-level & past exams', h: 1.5, grp: 'Dec 3–10 Crunch Deliverables', note: 'Tue Dec 8 (17 Azar).' },
  { id: 'u-cf-d6', t: '[P0] Corporate Finance 20/20: Pre-class reading & worked examples', h: 1, grp: 'Dec 3–10 Crunch Deliverables', note: 'Tue Dec 8 (17 Azar).' },
  { id: 'u-ind-d6', t: '[P1] Industrial Design: Daily deliverable block (Tue Dec 8)', h: 1, grp: 'Dec 3–10 Crunch Deliverables', note: 'Tue Dec 8 (17 Azar).' },
  { id: 'u-sim-sub', t: '[P0] SUBMIT All 3 Simulation Projects & verify upload/receipt', h: 0.25, grp: 'Dec 3–10 Crunch Deliverables', note: 'Wed Dec 9 (18 Azar). Hard deadline.' },
  { id: 'u-inv-mt3', t: '[P0] Inventory Midterm Prep Block 3: Timed 90-min mock exam + error drill', h: 2, grp: 'Dec 3–10 Crunch Deliverables', note: 'Wed Dec 9 (18 Azar).' },
  { id: 'u-ind-d7', t: '[P1] Industrial Design: Feasibility/financial modeling block (Wed Dec 9)', h: 1.5, grp: 'Dec 3–10 Crunch Deliverables', note: 'Wed Dec 9 (18 Azar).' },
  { id: 'u-inv-mt4', t: '[P0] Inventory Midterm Final Review: Light formula sheet & mistake-log review', h: 2, grp: 'Dec 3–10 Crunch Deliverables', note: 'Thu Dec 10 (19 Azar). Final prep before Fri/Sat midterm.' },
  { id: 'u-cf-d8', t: '[P0] Corporate Finance 20/20: Weekly synthesis + quiz simulation', h: 1.5, grp: 'Dec 3–10 Crunch Deliverables', note: 'Thu Dec 10 (19 Azar).' },
  { id: 'u-ind-d8', t: '[P1] Industrial Design: Weekly milestone consolidation (Thu Dec 10)', h: 1.5, grp: 'Dec 3–10 Crunch Deliverables', note: 'Thu Dec 10 (19 Azar).' },

  // Post-Dec 10 Winter Midterms & Finals Milestones
  { id: 'u-pp-mt', t: 'Production Planning Midterm Sprint (Dec 12–19) -> Confirmed Midterm Sun Dec 20 (29 Azar)', h: 6, grp: 'Winter Midterms & Finals (Dec 11 – Feb 2)', note: 'MRP, aggregate planning & scheduling past papers.' },
  { id: 'u-ind-freeze', t: 'Industrial Plant Design + Solar Project Fund feasibility report freeze (pre-Tue Jan 5)', h: 12, grp: 'Winter Midterms & Finals (Dec 11 – Feb 2)', note: 'Complete before last effective class Tue Jan 5.' },
  { id: 'u-forjeh', t: 'Forjeh Past-Paper Mocks (Jan 7–15): Corporate Finance 20/20, Simulation, Inventory, Micro & Revolution', h: 18, grp: 'Winter Midterms & Finals (Dec 11 – Feb 2)', note: 'Islamic Revolution: commute flashcards + 4h pass 48h pre-exam.' },
];

UNI_DELIVERABLES.forEach((d) => {
  TASKS[d.id] = { id: d.id, t: d.t, h: d.h, track: 'uni', grp: d.grp, note: d.note };
});

export function uniShape(w: number): Record<string, number> {
  if (w >= 1 && w <= 8)
    return { 'uni-cf': 4, 'uni-sim': 2.5, 'uni-pp': 2, 'uni-inv': 2, 'uni-plant': 2, 'uni-micro': 1, 'uni-phys2': 0.5 };
  if (w >= 9 && w <= 11)
    return { 'uni-cf': 4.5, 'uni-plant': 5, 'uni-pp': 3.5, 'uni-inv': 1, 'uni-sim': 1, 'uni-micro': 0.75, 'uni-phys2': 0.75 };
  if (w >= 12 && w <= 14)
    return { 'uni-cf': 5.5, 'uni-plant': 4.5, 'uni-pp': 3, 'uni-inv': 2.5, 'uni-sim': 1.5, 'uni-micro': 1, 'uni-phys2': 0.5 };
  if (w === 15) return { 'uni-cf': 5, 'uni-sim': 4, 'uni-plant': 4, 'uni-inv': 2.5, 'uni-rev': 2, 'uni-micro': 1.5 };
  if (w === 16) return { 'uni-rev': 4, 'uni-sim': 8, 'uni-plant': 8, 'uni-cf': 4, 'uni-inv': 3 };
  if (w === 17) return { 'uni-cf': 11, 'uni-inv': 7, 'uni-pp': 5, 'uni-micro': 4 };
  if (w === 18) return { 'uni-inv': 10, 'uni-pp': 8, 'uni-micro': 9 };
  return { 'uni-spring': 1 };
}

// =========================================================================
// 7. DEFAULT DEC 3–10 SCHEDULE (Pre-pinned into Week 9 & Week 10 Controller)
// =========================================================================
export const DEFAULT_MASTER_SLICES: TaskSlicesMap = {
  // Week 9 (Thu Dec 3 – Fri Dec 4)
  'res-p1-gap': { 9: 2.5 },
  'planc-draft': { 9: 0.5 },
  'ielts-d1': { 9: 0.5 },
  'res-p1-method': { 9: 3.5 },
  'fr-ch6-a': { 9: 2 },
  'ielts-d2': { 9: 0.75 },
  'ger-d2': { 9: 0.5 },

  // Week 10 (Sat Dec 5 – Thu Dec 10)
  'res-p1-data': { 10: 1.5 },
  'lang-com-d3': { 10: 0.75 },
  'res-p1-draft': { 10: 2.5 },
  'lang-com-d4': { 10: 0.75 },
  'fr-ch6-b': { 10: 1.5 },
  'planc-excel': { 10: 1 },
  'res-p1-audit': { 10: 2 },
  'lang-com-d6': { 10: 0.75 },
  'res-p1-final': { 10: 1.5 },
  'fr-ch7-a': { 10: 1.5 },
  'planc-send': { 10: 1 },
  'ielts-d7': { 10: 0.75 },
  'res-p1-submit': { 10: 0.25 },
  'fr-ch7-b': { 10: 1.5 },
  'ger-d8': { 10: 0.75 },
  'car-audit1': { 10: 0.75 },
};

export const DEFAULT_MASTER_WEEK_PLANS: WeekDayPlansMap = {
  // Week 9 (Sat Nov 28 – Fri Dec 4): Thu Dec 3 & Fri Dec 4 crunch days
  '2026-11-28': {
    // Thu Dec 3 (8.50h desk)
    'u-inv-anom': '2026-12-03',
    'u-sim1': '2026-12-03',
    'res-p1-gap': '2026-12-03',
    'u-inv-hw1': '2026-12-03',
    'u-ind-d1': '2026-12-03',
    'planc-draft': '2026-12-03',
    'ielts-d1': '2026-12-03',
    // Fri Dec 4 (10.75h desk)
    'res-p1-method': '2026-12-04',
    'u-sim23': '2026-12-04',
    'fr-ch6-a': '2026-12-04',
    'u-ind-d2': '2026-12-04',
    'ielts-d2': '2026-12-04',
    'ger-d2': '2026-12-04',
  },
  // Week 10 (Sat Dec 5 – Fri Dec 11): Sat Dec 5 .. Thu Dec 10 crunch days
  '2026-12-05': {
    // Sat Dec 5 (6.75h)
    'u-campus': '2026-12-05',
    'u-inv-hw2': '2026-12-05',
    'u-cf-d3': '2026-12-05',
    'res-p1-data': '2026-12-05',
    'u-ind-d3': '2026-12-05',
    'lang-com-d3': '2026-12-05',
    // Sun Dec 6 (6.25h)
    'res-p1-draft': '2026-12-06',
    'u-sim3': '2026-12-06',
    'u-ind-d4': '2026-12-06',
    'u-pp-d4': '2026-12-06',
    'lang-com-d4': '2026-12-06',
    // Mon Dec 7 (8.50h)
    'u-inv-mt1': '2026-12-07',
    'u-cf-d5': '2026-12-07',
    'fr-ch6-b': '2026-12-07',
    'u-sim-qa': '2026-12-07',
    'u-ind-d5': '2026-12-07',
    'planc-excel': '2026-12-07',
    'u-inv-hwchk': '2026-12-07',
    // Tue Dec 8 (6.25h)
    'u-inv-sub': '2026-12-08',
    'res-p1-audit': '2026-12-08',
    'u-inv-mt2': '2026-12-08',
    'u-cf-d6': '2026-12-08',
    'u-ind-d6': '2026-12-08',
    'lang-com-d6': '2026-12-08',
    // Wed Dec 9 (8.50h)
    'u-sim-sub': '2026-12-09',
    'u-inv-mt3': '2026-12-09',
    'res-p1-final': '2026-12-09',
    'fr-ch7-a': '2026-12-09',
    'u-ind-d7': '2026-12-09',
    'planc-send': '2026-12-09',
    'ielts-d7': '2026-12-09',
    // Thu Dec 10 (8.00h)
    'res-p1-submit': '2026-12-10',
    'u-inv-mt4': '2026-12-10',
    'u-cf-d8': '2026-12-10',
    'fr-ch7-b': '2026-12-10',
    'u-ind-d8': '2026-12-10',
    'ger-d8': '2026-12-10',
    'car-audit1': '2026-12-10',
  },
};

export const BASE_DONE: string[] = ['bank-py-sql', 'bank-mit401', 'bank-fr15'];

export const BASE_PRIOR: Record<string, number> = {};

export function baseProgress(): LedgerProgress {
  return {
    done: Object.fromEntries(BASE_DONE.map((id) => [id, 1])),
    prior: { ...BASE_PRIOR },
  };
}

export const MILES: MilestoneDef[] = [
  // Horizon 1: Winter Crunch & Finals (Dec 2026 – Feb 2027)
  { h: 1, t: 'Research Phase 1 Proposal PDF delivered to Dr. Mehrabian (Thu Dec 10)', ids: ['res-p1-submit'] },
  { h: 1, t: 'Plan C 12-question scoping memo sent to Arash (Wed Dec 9)', ids: ['planc-send'] },
  { h: 1, t: 'Freund 8e Tier-1 Core completed (Ch. 6, 8, 10–13)', ph: 'F1' },
  { h: 1, t: 'Research Gate 2: All DEA & benchmark solvers converge (Thu Dec 24)', ids: ['res-p2b'] },
  { h: 1, t: 'CRITICAL GATE 4: Research 85% Manuscript Freeze (Tue Jan 12)', ids: ['res-p2e'] },
  { h: 1, t: 'Kharazmi Fall 1405–1406 Finals Window & Research Final PDF (Feb 3)', ids: ['res-p2f'] },

  // Horizon 2: Spring & IELTS 7.0+ (Feb – Jul 2027)
  { h: 2, t: 'Tehran Spring Internship Wave & 3 Iran-Native GitHub Artifacts shipped', ids: ['car-gh1', 'car-gh2', 'car-gh3', 'car-intern-wave'] },
  { h: 2, t: 'SEO Capital Market Principles Exam preparation complete', ids: ['car-seo'] },
  { h: 2, t: 'Abroad IDP IELTS center confirmed via email (by Apr 2027)', ids: ['ielts-idp'] },
  { h: 2, t: 'Quant Phase Q2 finished (MIT 15.401 + Sheppard Econometrics)', ph: 'Q2' },
  { h: 2, t: 'IELTS Band 7.0+ Target Window (Jun 3 – Jul 3, 2027)', ids: ['ielts-i4'] },

  // Horizon 3: German B2 & Quant Phase Q3 (Aug – Dec 2027)
  { h: 3, t: '8-Month German Checkpoint: Solid A2+/B1 mock ≥ 70% (Aug 3, 2027)', ids: ['ger-g3'] },
  { h: 3, t: 'German B2 Official Exam Ready (Nov–Dec 2027)', ids: ['ger-g4'] },
  { h: 3, t: 'Quant Phase Q3 finished (Axler, EE364A, Paleologo, Kelly & Xiu, Stat 110)', ph: 'Q3' },
];

export const HORIZON: Record<1 | 2 | 3, [string, string]> = {
  1: ['Winter Crunch & Finals', 'Dec 3, 2026 to Feb 3, 2027'],
  2: ['Spring & IELTS 7.0+', 'Feb 2027 to Jul 2027'],
  3: ['German B2 & Quant Q3', 'Aug 2027 to Dec 2027'],
};

export const OVERLAPS: [string, string][] = [
  ['Freund 8e Retake (Tier 1–2)', 'Zero-duplication Quant Phase Q1 — covers probability, MLE, Neyman-Pearson & OLS for both university retake and quant foundations.'],
  ['Corporate Finance 20/20 (Dr. Abouei)', 'Builds warm referral channel to Lotus Parsian & Amin/Tamadon/Novin IB while reinforcing MIT 15.401 valuation & WACC.'],
  ['Dr. Mehrabian Empirical DEA Paper', 'CVXPY/SciPy optimization + walk-forward backtests on TSE & Ken French 49 serve as GitHub Artifact #2 and graduate research proof.'],
  ['Commute Audio (5.0 h/wk)', 'Protected non-desk channel for German A1/A2 immersion, IELTS academic shadowing, and Islamic Revolution flashcards.'],
  ['Plan C FX-Spread Workbook', 'Strict Stage-Gate (<=2.5h/wk, zero capital) whose 300k vs 198k Toman FX modeling reinforces Codal/TSETMC valuation skills.'],
  ['Purged: GRE & AI Engineering (0 h/wk)', 'Permanently eliminated to keep sustainable load at 34.0 h/wk and protect IELTS 7.0+ and German B2 timelines.'],
];
