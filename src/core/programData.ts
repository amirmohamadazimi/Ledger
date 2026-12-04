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

// Week 1 starts on Saturday 2026-11-28 (7 Azar 1405) so today (Thu Dec 3 / 12 Azar) is Week 1.
export const START = '2026-11-28';
export const BASE_WEEKLY = 34; // Sustainable study cap outside peak Azar crunch
export const MASTER_PLAN_START = '2026-12-04'; // Fri, 13 Azar 1405
export const ROADMAP = 'https://share.gemini.google/ha8uS0ou705u';
export const SCFDOC = 'https://claude.ai/code/artifact/dc8f2dff-623b-434a-9638-874d3822eb00';

// Note: Internal track IDs ('quant', 'uni', 'scf', 'res', 'ai', 'career') stay fixed
// for 100% compatibility with Firestore security rules, saved sessions, and CSS tokens.
// The 'ai' slot holds Languages (IELTS 7.0+ in 6–7m & German Zero-to-B2 in 8m).
export const TRACKS: TrackDef[] = [
  { id: 'quant', name: 'Quant & Stats', long: 'Freund Ch. 6–16 by end of Azar + Quant Research roadmap' },
  { id: 'uni', name: 'University', long: 'Fall 1405–1406 courses, projects, quizzes & exams' },
  { id: 'scf', name: 'Plan C', long: 'Iran–China arbitrage producer credit plan with Arash' },
  { id: 'res', name: 'Research', long: '2-month paper: Proposal Wk 2 -> Final Paper Feb 3 (24 steps)' },
  { id: 'ai', name: 'Languages', long: 'IELTS 7.0+ (6–7m) & German Zero-to-B2 (8m)' },
  { id: 'career', name: 'Career', long: 'Prof Financial Analysis internship & Iran-only finance search' },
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

// 52-week horizon starting Week 1 = Sat Nov 28, 2026 (7 Azar 1405) through Fri Nov 26, 2027
export const PERIODS: PeriodDef[] = [
  {
    a: 1,
    b: 1,
    kind: 'teach',
    name: 'Week 1 Launch (Fri Dec 4 Only — Past Days Cleared)',
    short: 'W1 Launch',
    bud: { quant: 0, uni: 3.5, scf: 1, res: 3.5, ai: 1, career: 0 },
  },
  {
    a: 2,
    b: 2,
    kind: 'teach',
    name: 'Week 2 Crunch — Inv HW, 3 Sim Proj, Proposal, Daily Lang & Inv Midterm',
    short: 'W2 Crunch',
    bud: { quant: 12, uni: 24, scf: 2.5, res: 10.5, ai: 5.5, career: 0.5 },
  },
  {
    a: 3,
    b: 3,
    kind: 'teach',
    name: 'Week 3 — Freund Sprint, Inv Project & ProdPlan Midterm Prep',
    short: 'Azar Sprint',
    bud: { quant: 16, uni: 16, scf: 1, res: 7, ai: 4, career: 0 },
  },
  {
    a: 4,
    b: 4,
    kind: 'teach',
    name: 'Week 4 — Freund Whole Book Cutoff (30 Azar) & ProdPlan Midterm',
    short: 'End Azar',
    bud: { quant: 13, uni: 15, scf: 1, res: 6, ai: 4, career: 1 },
  },
  {
    a: 5,
    b: 6,
    kind: 'teach',
    name: 'Dey Classes — Research Execution & Financial Mgmt Project',
    short: 'Dey',
    bud: { quant: 4, uni: 17, scf: 1, res: 9, ai: 4, career: 0 },
  },
  {
    a: 7,
    b: 7,
    kind: 'exam',
    name: 'Forjeh Study Break & Research 85% Manuscript Freeze',
    short: 'Forjeh',
    bud: { quant: 2, uni: 18, scf: 0, res: 13, ai: 4, career: 0 },
  },
  {
    a: 8,
    b: 10,
    kind: 'exam',
    name: 'Fall Finals Window & Research 2-Month Final Submission (Feb 3)',
    short: 'Finals',
    bud: { quant: 2, uni: 27, scf: 0.5, res: 3.5, ai: 4, career: 0 },
  },
  {
    a: 11,
    b: 11,
    kind: 'break',
    name: 'Between-Term Break & Iran Finance Internship Wave',
    short: 'Break',
    bud: { quant: 6, uni: 0, scf: 2, res: 0, ai: 16, career: 10 },
  },
  {
    a: 12,
    b: 16,
    kind: 'teach',
    name: 'Spring 1 — IELTS Writing/Speaking, German A2 & Iran Internships',
    short: 'Spring 1',
    bud: { quant: 3, uni: 12, scf: 1, res: 0, ai: 15, career: 3 },
    est: true,
  },
  {
    a: 17,
    b: 18,
    kind: 'break',
    name: 'Nowruz 1406 Sprint (IELTS, German A2->B1 & Quant)',
    short: 'Nowruz',
    bud: { quant: 7, uni: 2, scf: 1, res: 0, ai: 18.5, career: 5.5 },
  },
  {
    a: 19,
    b: 28,
    kind: 'teach',
    name: 'Spring 2 — IELTS 7.0+ Push & German B1 Immersion',
    short: 'Spring 2',
    bud: { quant: 3.5, uni: 12.5, scf: 0.5, res: 0, ai: 17, career: 0.5 },
    est: true,
  },
  {
    a: 29,
    b: 31,
    kind: 'exam',
    name: 'Spring Finals & IELTS 7.0+ Exam Window (6–7 Months)',
    short: 'IELTS 7+',
    bud: { quant: 1, uni: 18, scf: 0, res: 0, ai: 15, career: 0 },
    est: true,
  },
  {
    a: 32,
    b: 36,
    kind: 'break',
    name: 'Summer Intensive — German Zero-to-B2 Final Sprint (8 Months)',
    short: 'German B2',
    bud: { quant: 7, uni: 0, scf: 1, res: 0, ai: 25, career: 1 },
    est: true,
  },
  {
    a: 37,
    b: 52,
    kind: 'teach',
    name: 'Post-B2 Quant Research Deepening & Career Scaling',
    short: 'Quant Q2',
    bud: { quant: 10, uni: 15, scf: 1, res: 0, ai: 5, career: 3 },
    est: true,
  },
];

export const DAY_W: {
  teach: Record<PlanTrackId, Record<number, number>>;
  flat: Record<number, number>;
} = {
  teach: {
    quant: { 6: 0.12, 0: 0.14, 1: 0.16, 2: 0.12, 3: 0.14, 4: 0.14, 5: 0.18 },
    uni: { 6: 0.18, 0: 0.12, 1: 0.16, 2: 0.14, 3: 0.16, 4: 0.12, 5: 0.12 },
    scf: { 1: 0.4, 3: 0.3, 4: 0.3 },
    res: { 6: 0.12, 0: 0.18, 2: 0.16, 3: 0.14, 4: 0.18, 5: 0.22 },
    career: { 4: 0.6, 5: 0.4 },
    ai: { 6: 0.18, 0: 0.18, 2: 0.18, 3: 0.14, 4: 0.16, 5: 0.16 },
  },
  flat: { 6: 0.15, 0: 0.15, 1: 0.15, 2: 0.15, 3: 0.15, 4: 0.15, 5: 0.1 },
};

// Fall 1405–1406 teaching weeks from Week 1 (Nov 28) through Week 6 (last class Tue Jan 5 / Wed Jan 6)
export const TERM1: [number, number] = [1, 6];

export const CLASSES: ClassItem[] = [
  { d: 6, s: '08:00', e: '09:30', n: 'Principles of Simulation', fa: 'اصول شبیه‌سازی', at: 'Kharazmi, room 201' },
  { d: 6, s: '10:00', e: '11:30', n: 'Industrial Plant Design', fa: 'طراحی ایجاد صنایع', at: 'Kharazmi, room 112' },
  { d: 6, s: '13:30', e: '15:00', n: 'Financial Management (Corporate Finance)', fa: 'مدیریت مالی / مالی شرکتی', at: 'Kharazmi, room 134' },
  { d: 0, s: '07:30', e: '09:00', n: 'Production Planning', fa: 'برنامه‌ریزی تولید', at: 'other university' },
  { d: 1, s: '08:00', e: '09:30', n: 'Warehouse and Inventory Management', fa: 'مبانی مدیریت انبار و موجودی', at: 'Kharazmi, room 201' },
  { d: 1, s: '10:00', e: '12:00', n: 'Islamic Revolution of Iran', fa: 'انقلاب اسلامی ایران', at: 'Kharazmi, room 215' },
  { d: 2, s: '07:30', e: '09:00', n: 'Production Planning', fa: 'برنامه‌ریزی تولید', at: 'other university' },
  { d: 2, s: '10:00', e: '11:30', n: 'Warehouse and Inventory Management', fa: 'مبانی مدیریت انبار و موجودی', at: 'Kharazmi, room 201' },
  { d: 2, s: '13:30', e: '15:00', n: 'Industrial Plant Design', fa: 'طراحی ایجاد صنایع', at: 'Kharazmi, room 112' },
  { d: 3, s: '08:00', e: '09:30', n: 'Microeconomics', fa: 'اقتصاد خرد', at: 'other university (end time estimate)' },
  { d: 3, s: '10:00', e: '11:30', n: 'Financial Management (Corporate Finance)', fa: 'مدیریت مالی / مالی شرکتی', at: 'Kharazmi, room 134' },
  { d: 3, s: '13:30', e: '15:00', n: 'Principles of Simulation', fa: 'اصول شبیه‌سازی', at: 'Kharazmi, room 201' },
];

export const EVENTS: CalendarEvent[] = [
  { day: '2026-12-04', t: 'Week 1 Plan Launch (Fri 13 Azar) — Load Research .md idea, start Sim 1/3, IndDesign, Plan C & Daily Lang', k: 'info' },
  { day: '2026-12-08', t: 'DUE: Inventory Management Homework (3h estimate, 17 Azar)', k: 'exam' },
  { day: '2026-12-09', t: 'DUE: All 3 Unfinished Simulation Projects (3h total, 18 Azar) + Plan C scoping memo to Arash', k: 'exam' },
  { day: '2026-12-10', t: 'HARD CUTOFF: Research Proposal PDF submitted to advisor (19 Azar)', k: 'mile' },
  { day: '2026-12-11', t: 'Midterm: Inventory Management (20 Azar — Iran Friday! Verify online or Thu 19 / Sat 21 Azar)', k: 'exam' },
  { day: '2026-12-14', t: 'Target: Inventory Management Project complete (5h estimate, 23 Azar)', k: 'info' },
  { day: '2026-12-20', t: 'Midterm: Production Planning (Confirmed Sunday, 29 Azar)', k: 'exam' },
  { day: '2026-12-21', t: 'HARD CUTOFF (End of Azar / Start of Dey): Entire Freund Statistics Book (Ch. 6–16 + Prof Notes) COMPLETE', k: 'mile' },
  { day: '2026-12-25', t: 'Target: Financial Management Project final report & submission (4 Dey)', k: 'info' },
  { day: '2027-01-05', t: 'Last Effective Class & Industrial Design Project Final Submission (15 Dey)', k: 'mile' },
  { day: '2027-01-06', t: "Fall Classes End (Mab'ath holiday) + Preliminary Research Results Pack", k: 'info' },
  { day: '2027-01-07', t: 'Forjeh Pre-Finals Study Break begins (Jan 7–15)', k: 'info' },
  { day: '2027-01-12', t: 'Research Gate: 85% Complete Manuscript Freeze (4 days before finals)', k: 'mile' },
  { day: '2027-01-16', t: 'Fall 1405–1406 Finals Window opens (Jan 16 – Feb 2)', k: 'exam' },
  { day: '2027-01-17', t: 'Exam: Islamic Revolution of Iran, 08:00–10:00', k: 'exam' },
  { day: '2027-01-19', t: 'Exam: Principles of Simulation, 10:00–12:00', k: 'exam' },
  { day: '2027-01-23', t: 'Exam: Industrial Plant Design, 10:00–12:00', k: 'exam' },
  { day: '2027-01-30', t: 'Exam: Financial Management / Corporate Finance (Target 20/20), 10:00–12:00', k: 'exam' },
  { day: '2027-02-01', t: 'Exam: Warehouse and Inventory Management, 10:00–12:00', k: 'exam' },
  { day: '2027-02-03', t: '2-MONTH DEADLINE: Final Research Paper & Replication Package Submitted (14 Bahman)', k: 'mile' },
  { day: '2027-02-11', t: 'Iran Financial & Investment Internship Wave Launch (if Prof internship fallback needed)', k: 'mile' },
  { day: '2027-03-21', t: 'Nowruz 1406 Sprint (IELTS, German A2->B1 & Quant Foundations)', k: 'info' },
  { day: '2027-06-15', t: 'IELTS Band 7.0+ Target Window (6–7 months: Jun–Jul 2027)', k: 'mile' },
  { day: '2027-08-03', t: '8-MONTH TARGET: German Zero-to-B2 Official Exam Readiness (Aug 2027)', k: 'mile' },
];

export const PHASE_NAME: Record<string, string> = {
  FR: 'Freund Statistics Ch. 6–16 + Prof Notes (Done by End of Azar / Dec 21)',
  QR1: 'Quant Research Phase 1 (Notebook, Python, Math & Econometrics)',
  QR2: 'Quant Research Phase 2 (Stochastic Calc, Convex Opt, Alpha & ML)',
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
// 1. QUANT & STATS TRACK (Whole Freund Book by End of Azar + Zero-to-Quant Roadmap)
// =========================================================================
(
  [
    // Freund Mathematical Statistics — Whole Book (Ch. 6–16 + Prof Notes) by Mon Dec 21 (30 Azar / Start of Dey)
    ['fr-ch6-a', '[P0] Freund Ch. 6: Special Probability Densities (Gamma, Exponential, Chi-Sq, Normal)', 2, 'FR', false, 'Week 1 (Fri Dec 4). Currently on Ch. 6 — finish whole book by end of Azar.'],
    ['fr-ch6-b', '[P0] Freund Ch. 6 Wrap-Up: Solve targeted exercises & lock key formulas', 1.5, 'FR', false, 'Week 2 (Mon Dec 7). Completes Ch. 6.'],
    ['fr-ch7', '[P0] Freund Ch. 7: Functions of Random Variables (CDF, Jacobian transformation, MGF)', 3.5, 'FR', false, 'Week 2 (Dec 9–10). Complete Ch. 7 ahead of sampling distributions.'],
    ['fr-ch8', '[P0] Freund Ch. 8: Sampling Distributions (t, chi-square, F, order statistics)', 3.5, 'FR', false, 'Week 2 (Dec 10–11). Core exam chapter.'],
    ['fr-ch9', '[P0] Freund Ch. 9: Decision Theory (minimax, Bayes decision rules & loss functions)', 2.5, 'FR', false, 'Week 2–3 (Dec 11–12). Full-book coverage for 100% score.'],
    ['fr-ch10', '[P0] Freund Ch. 10: Point Estimation (MLE, Method of Moments, sufficiency, Rao-Blackwell)', 4, 'FR', false, 'Week 3 (Dec 12–14). High-weight retake chapter.'],
    ['fr-ch11', '[P0] Freund Ch. 11: Interval Estimation (means, variances, proportions)', 3, 'FR', false, 'Week 3 (Dec 14–15).'],
    ['fr-ch12', '[P0] Freund Ch. 12: Hypothesis Testing Theory (Neyman-Pearson, LRT, power functions)', 3.5, 'FR', false, 'Week 3 (Dec 15–16).'],
    ['fr-ch13', '[P0] Freund Ch. 13: Tests for Means, Variances & Proportions', 3.5, 'FR', false, 'Week 3 (Dec 16–18).'],
    ['fr-ch14', '[P0] Freund Ch. 14: Regression & Correlation (OLS estimation, inference & prediction)', 3.5, 'FR', false, 'Week 4 (Sat Dec 19).'],
    ['fr-ch15', '[P0] Freund Ch. 15: Analysis of Variance (one-way & two-way ANOVA)', 3, 'FR', false, 'Week 4 (Sat–Sun Dec 19–20).'],
    ['fr-ch16', '[P0] Freund Ch. 16: Nonparametric Tests (sign, Wilcoxon, Mann-Whitney, Kruskal-Wallis)', 2.5, 'FR', false, 'Week 4 (Sun Dec 20). Completes final chapter of Freund.'],
    ['fr-notes', '[P0] Professor Statistics Notes: Ingest uploaded notes & solve every worked problem / trap', 3, 'FR', false, 'Week 4 (Sun–Mon Dec 20–21). Dedicated slot for the professor notes you will upload.'],
    ['fr-mock', '[P0] Freund Full-Book Formula Sheet & Full-Score Mock Exam (End-of-Azar Cutoff)', 2, 'FR', false, 'HARD CUTOFF Mon Dec 21 (30 Azar / before 1 Dey). Qualifies for Prof Financial Analysis internship.'],

    // Quant Research Phase 1 — Zero-to-Quant Foundations & Personal Notebook (tick done any topics you already know!)
    ['qr-nb', 'Quant Research Notebook: Import your notebook, tick known topics & lock study milestones', 6, 'QR1', false, 'Dedicated slot for the Quant Research notebook you will provide (starts after Azar Freund sprint).'],
    ['qr-py', 'Quant Python & Data Stack: NumPy vectorization, pandas time-series, SciPy stats & Git (tick done if already fluent)', 8, 'QR1', false, 'Tick done yourself if already mastered from prior weeks.'],
    ['qr-linalg', 'Linear Algebra & Multivariable Calculus for Quants: Eigenvalues, SVD, PCA, covariance matrices, gradients & Hessians', 16, 'QR1', false, 'Core math bridge from Freund Stats into Quant Research.'],
    ['qr-fin', 'Asset Pricing & Market Microstructure: CAPM, Fama-French factors, fixed income, derivatives intuition & order books', 18, 'QR1', false, 'Connects Financial Management (20/20) to quantitative finance.'],
    ['qr-econ', 'Time Series & Financial Econometrics: ARIMA, GARCH (arch), cointegration, Newey-West & Fama-MacBeth regressions', 28, 'QR1', false, 'Applied econometric modeling on Tehran & global financial panels.'],

    // Quant Research Phase 2 — Advanced Quant Research (Post-German B2, Weeks 37–52)
    ['qr-stoch', 'Probability & Stochastic Calculus: Martingales, Brownian motion, Ito lemma, Black-Scholes PDE & Monte Carlo', 32, 'QR2', false, 'Post-B2 deep quant math (starts Week 37).'],
    ['qr-opt', 'Convex Optimization & Portfolio Construction: CVXPY, shrinkage covariance, CVaR & transaction-cost trading', 34, 'QR2', false, 'Direct preparation for Quantitative Researcher roles after Master’s.'],
    ['qr-alpha', 'Alpha Signal Research & Backtesting Hygiene: Factor engineering, purging/embargo, DSR, PBO & walk-forward tests', 30, 'QR2', false, 'Prevents overfitting in empirical quant strategies.'],
    ['qr-ml', 'Machine Learning for Empirical Asset Pricing: Regularized models, tree ensembles, feature importance & regimes', 32, 'QR2', false, 'Modern quantitative research toolkit.'],
    ['qr-cpp', 'Performance Computing & Quant Interview Prep: C++/Numba speedups + Stat 110 & Green Book probability drills', 24, 'QR2', false, 'Prepares technical quant researcher screenings.'],
  ] as [string, string, number, string, boolean, string][]
).forEach(([id, title, hours, ph, opt, note]) =>
  addTask('quant', id, title, hours, {
    grp: PHASE_NAME[ph],
    ph,
    opt,
    note,
    minW: ph === 'QR2' ? 37 : ph === 'QR1' ? 5 : undefined,
    link: ph.startsWith('QR') ? ROADMAP : undefined,
  }),
);

// =========================================================================
// 2. RESEARCH TRACK (24 Granular Atomic Tasks: Proposal Wk 2 -> Paper Feb 3)
// =========================================================================
(
  [
    // Phase 1: Proposal (Coming Week — Hard Cutoff Thu Dec 10)
    ['res-p1-md', '[P0] Research 1/24 (Proposal): Ingest Research Idea .md file, lock exact Research Question & hypotheses', 1.5, 'Phase 1: Proposal (Due Thu Dec 10 · 9 Tasks)', 'Thu Dec 3 (12 Azar). Dedicated step for your Research Idea .md file.'],
    ['res-p1-lit', '[P0] Research 2/24 (Proposal): Scan 3–5 core anchor papers & build structured Gap Matrix', 2, 'Phase 1: Proposal (Due Thu Dec 10 · 9 Tasks)', 'Thu Dec 3 (12 Azar). Identifies exact literature gap.'],
    ['res-p1-prob', '[P0] Research 3/24 (Proposal): Write Problem Statement, motivation & 3 explicit contributions', 1.5, 'Phase 1: Proposal (Due Thu Dec 10 · 9 Tasks)', 'Fri Dec 4 (13 Azar).'],
    ['res-p1-meth', '[P0] Research 4/24 (Proposal): Specify Mathematical Formulation / Empirical Methodology & benchmark models', 2, 'Phase 1: Proposal (Due Thu Dec 10 · 9 Tasks)', 'Fri Dec 4 (13 Azar).'],
    ['res-p1-data', '[P0] Research 5/24 (Proposal): Verify Data Sources, sample window, variables & download feasibility', 1.5, 'Phase 1: Proposal (Due Thu Dec 10 · 9 Tasks)', 'Sat Dec 5 (14 Azar).'],
    ['res-p1-wbs', '[P0] Research 6/24 (Proposal): Build 8-Week Research Workplan, gates & deliverables timeline table', 1, 'Phase 1: Proposal (Due Thu Dec 10 · 9 Tasks)', 'Sun Dec 6 (15 Azar).'],
    ['res-p1-draft', '[P0] Research 7/24 (Proposal): Assemble continuous Full Proposal Draft (Abstract -> References)', 2, 'Phase 1: Proposal (Due Thu Dec 10 · 9 Tasks)', 'Sun Dec 6 (15 Azar).'],
    ['res-p1-audit', '[P0] Research 8/24 (Proposal): Self-Audit notation consistency, citations, clarity & advisor rubric', 1.5, 'Phase 1: Proposal (Due Thu Dec 10 · 9 Tasks)', 'Tue Dec 8 (17 Azar).'],
    ['res-p1-submit', '[P0] Research 9/24 (Proposal): Final proofread, export clean PDF & deliver Proposal to advisor', 1, 'Phase 1: Proposal (Due Thu Dec 10 · 9 Tasks)', 'HARD CUTOFF Thu Dec 10 (19 Azar).'],

    // Phase 2: Complete Paper Execution (2-Month Deadline Wed Feb 3, 2027 — 15 Granular Tasks)
    ['res-p2-lit1', 'Research 10/24: Deep Literature Review (8–12 papers) & structured comparison matrix', 4, 'Phase 2: Paper Execution (Due Wed Feb 3 · 15 Tasks)', 'Week 3. Extract methods, datasets, sample periods & key findings.'],
    ['res-p2-lit2', 'Research 11/24: Draft Literature Review & Theoretical Background section', 3.5, 'Phase 2: Paper Execution (Due Wed Feb 3 · 15 Tasks)', 'Week 3–4. Turn comparison matrix into clean academic prose.'],
    ['res-p2-dl', 'Research 12/24: Build reproducible raw Data Acquisition & Download pipeline', 3.5, 'Phase 2: Paper Execution (Due Wed Feb 3 · 15 Tasks)', 'Week 4. Scripted raw download with saved raw snapshots.'],
    ['res-p2-clean', 'Research 13/24: Data Cleaning, missing-value/outlier checks & Descriptive Statistics table', 3.5, 'Phase 2: Paper Execution (Due Wed Feb 3 · 15 Tasks)', 'Week 4–5. Verify sample integrity before modeling.'],
    ['res-p2-core', 'Research 14/24: Code Core Empirical Model / Solver & run unit verification tests', 4.5, 'Phase 2: Paper Execution (Due Wed Feb 3 · 15 Tasks)', 'Week 5. Core model mathematically matches proposal equations.'],
    ['res-p2-bench', 'Research 15/24: Code Baseline / Benchmark Models & verify zero solver failures', 4, 'Phase 2: Paper Execution (Due Wed Feb 3 · 15 Tasks)', 'Week 5–6. All benchmark comparisons converge cleanly.'],
    ['res-p2-exp', 'Research 16/24: Run Main Empirical Experiments / Out-of-Sample Walk-Forward Backtests', 4.5, 'Phase 2: Paper Execution (Due Wed Feb 3 · 15 Tasks)', 'Week 6. Log full experiment outputs & performance metrics.'],
    ['res-p2-rob', 'Research 17/24: Run Robustness Checks, Sensitivity Analysis & Statistical Significance Tests', 4, 'Phase 2: Paper Execution (Due Wed Feb 3 · 15 Tasks)', 'Week 6–7. Sub-period, parameter sensitivity & t-stat / bootstrap tests.'],
    ['res-p2-figs', 'Research 18/24: Generate Publication-Grade Tables & Figures + cross-check every number', 3.5, 'Phase 2: Paper Execution (Due Wed Feb 3 · 15 Tasks)', 'Week 7. Export high-DPI charts and clean LaTeX/Word tables.'],
    ['res-p2-wmeth', 'Research 19/24: Write Methodology & Data Section (equations, variables & sample)', 3.5, 'Phase 2: Paper Execution (Due Wed Feb 3 · 15 Tasks)', 'Week 7 (Forjeh).'],
    ['res-p2-wres', 'Research 20/24: Write Empirical Results & Robustness Discussion Section', 4, 'Phase 2: Paper Execution (Due Wed Feb 3 · 15 Tasks)', 'Week 7 (Forjeh). Reaches 85% manuscript freeze before finals.'],
    ['res-p2-wintro', 'Research 21/24: Write Introduction, Abstract & Conclusion', 3.5, 'Phase 2: Paper Execution (Due Wed Feb 3 · 15 Tasks)', 'Week 7–8. Align abstract and conclusion tightly with final results.'],
    ['res-p2-bib', 'Research 22/24: Audit Bibliography, Citations, Equation Numbering & Formatting', 2.5, 'Phase 2: Paper Execution (Due Wed Feb 3 · 15 Tasks)', 'Week 8–9. Zero broken refs or formatting glitches.'],
    ['res-p2-rev', 'Research 23/24: Advisor Feedback Pass & Targeted Manuscript Revisions', 3, 'Phase 2: Paper Execution (Due Wed Feb 3 · 15 Tasks)', 'Week 9–10. Incorporate advisor comments cleanly.'],
    ['res-p2-final', 'Research 24/24: Final Proofread, Clean Replication Code/Repo & Submit Paper (2-Month Deadline)', 2.5, 'Phase 2: Paper Execution (Due Wed Feb 3 · 15 Tasks)', 'FINAL 2-MONTH DEADLINE: Wed Feb 3, 2027 (14 Bahman).'],
  ] as [string, string, number, string, string][]
).forEach(([id, title, hours, grp, note]) => addTask('res', id, title, hours, { grp, note }));

// =========================================================================
// 3. PLAN C TRACK (Arash — Iran-vs-China/Abroad Arbitrage Producer Credit, Week 1+)
// =========================================================================
(
  [
    ['planc-scope', '[P2] Plan C (Arash): Map Iran-vs-China/abroad product price arbitrage & producer credit thesis', 1, 'Stage 1: Arbitrage & Credit Design (Starts Week 1)', 'Thu Dec 3 (12 Azar). Kickoff this week alongside internship track.'],
    ['planc-model', '[P2] Plan C (Arash): Build Iran-vs-China price gap, FX spread & producer loan/repayment Excel model', 1.5, 'Stage 1: Arbitrage & Credit Design (Starts Week 1)', 'Mon Dec 7 (16 Azar). Models unit economics & FX sensitivity.'],
    ['planc-memo', '[P2] Plan C (Arash): Send structured deal-scoping, collateral & risk questions to Arash', 1, 'Stage 1: Arbitrage & Credit Design (Starts Week 1)', 'Wed Dec 9 (18 Azar). Clarifies credit mechanics and legal boundaries.'],
    ['planc-terms', 'Plan C (Arash): Define credit underwriting criteria, collateral safeguards & legal/contract template', 4, 'Stage 2: Underwriting & Legal Vetting', 'Ongoing weekly progress (zero capital deployed before legal sign-off).'],
    ['planc-pilot', 'Plan C (Arash): Evaluate 1–2 real Iranian producer cases & structured micro-pilot plan', 8, 'Stage 3: Producer Case Evaluation', 'Ready as Plan C after internship or parallel low-hour venture.'],
  ] as [string, string, number, string, string][]
).forEach(([id, title, hours, grp, note]) =>
  addTask('scf', id, title, hours, { grp, note, link: SCFDOC }),
);

// =========================================================================
// 4. LANGUAGES TRACK (Internal slot 'ai' — IELTS 7.0+ in 6–7m & German Zero-to-B2 in 8m)
// =========================================================================
(
  [
    // Week 1–2 Daily Fluency Routine (Pinned every single active day Fri Dec 4 – Fri Dec 11)
    ['ielts-doc', '[Routine] Daily Lang (Fri Dec 4): Import IELTS mistakes Word doc + 15m German A1 sounds', 1, 'Months 1–2 (Dec–Jan): Daily Language Fluency Routine (IELTS + German A1)', 'Fri Dec 4 (13 Azar). Dedicated step for the mistakes Word doc you will share + daily German start.'],
    ['lang-com1', '[Routine] Daily Lang (Sat Dec 5): Commute German A1 audio shadowing + 15m IELTS Speaking', 0.75, 'Months 1–2 (Dec–Jan): Daily Language Fluency Routine (IELTS + German A1)', 'Sat Dec 5 (14 Azar). Uses campus commute + evening speaking rep.'],
    ['ielts-w1', '[Routine] Daily Lang (Sun Dec 6): Timed IELTS Task 2 paragraph + 15m Speaking + German A1', 0.75, 'Months 1–2 (Dec–Jan): Daily Language Fluency Routine (IELTS + German A1)', 'Sun Dec 6 (15 Azar). Daily Writing & Speaking fluency rep + German A1.'],
    ['ger-a1-1', '[Routine] Daily Lang (Mon Dec 7): German A1 launch (umlauts, sein/haben, 15 cards) + IELTS Speaking', 0.75, 'Months 1–2 (Dec–Jan): Daily Language Fluency Routine (IELTS + German A1)', 'Mon Dec 7 (16 Azar). Daily German Zero-to-B2 rep + IELTS Speaking.'],
    ['lang-d6', '[Routine] Daily Lang (Tue Dec 8): 15m IELTS Speaking + 15m Writing drill + 15m German A1', 0.75, 'Months 1–2 (Dec–Jan): Daily Language Fluency Routine (IELTS + German A1)', 'Tue Dec 8 (17 Azar). Keeps daily fluency streak unbroken.'],
    ['ielts-w2', '[Routine] Daily Lang (Wed Dec 9): IELTS error-checklist rewrite + Speaking + German audio', 0.75, 'Months 1–2 (Dec–Jan): Daily Language Fluency Routine (IELTS + German A1)', 'Wed Dec 9 (18 Azar). Keeps daily fluency streak unbroken.'],
    ['ger-a1-2', '[Routine] Daily Lang (Thu Dec 10): German A1 V2 word order & 20 nouns + 15m IELTS Speaking', 0.75, 'Months 1–2 (Dec–Jan): Daily Language Fluency Routine (IELTS + German A1)', 'Thu Dec 10 (19 Azar). Keeps daily fluency streak unbroken.'],
    ['lang-d7', '[Routine] Daily Lang (Fri Dec 11): 15m IELTS Speaking + 15m Writing rewrite + 15m German A1', 0.75, 'Months 1–2 (Dec–Jan): Daily Language Fluency Routine (IELTS + German A1)', 'Fri Dec 11 (20 Azar). Locks Week 2 7-for-7 daily fluency streak.'],

    // Months 1–2 Core (Dec–Jan, Weeks 3–10)
    ['ielts-m1', 'IELTS Months 1–2 (Dec–Jan): Daily 30m Writing/Speaking error-extinction routine', 15, 'Months 1–2 (Dec–Jan): Daily Language Fluency Routine (IELTS + German A1)', 'Daily 15m Speaking + 15m Writing routine fixing mistakes from your Word doc.'],
    ['ger-a1', 'German Months 1–2 (Dec–Jan): Daily 30m A1 Core (Nicos Weg A1, grammar & 800 words)', 15, 'Months 1–2 (Dec–Jan): Daily Language Fluency Routine (IELTS + German A1)', 'Month 2 checkpoint: solid A1 foundation through daily reps before Spring ramp.'],

    // Months 3–4 (Feb–Mar, Weeks 11–18)
    ['ielts-m34', 'IELTS Months 3–4 (Feb–Mar): Weekly timed Task 1 & Task 2 essays + Speaking Part 2–3 mock recordings', 56, 'Months 3–4 (Feb–Mar): IELTS Ramp & German A2', 'Post-finals ramp; Nowruz sprint locks Band 6.5+ floor.'],
    ['ger-a2', 'German Months 3–4 (Feb–Mar): Complete A2 Grammar, Listening/Reading & Goethe A2 Mock (>=75%)', 72, 'Months 3–4 (Feb–Mar): IELTS Ramp & German A2', 'Month 4 checkpoint: solid A2 complete.'],

    // Months 5–6 (Apr–May, Weeks 19–28)
    ['ielts-m56', 'IELTS Months 5–6 (Apr–May): Externally graded Writing scripts + 8 full Speaking mocks -> Band 7.0+', 75, 'Months 5–6 (Apr–May): IELTS 7.0+ Push & German B1', 'Confirms Writing & Speaking both consistently >= 7.0 before exam.'],
    ['ger-b1', 'German Months 5–6 (Apr–May): Complete B1 Immersion (grammar, writing/speaking templates) & B1 Mock (>=75%)', 95, 'Months 5–6 (Apr–May): IELTS 7.0+ Push & German B1', 'Month 6 checkpoint: solid B1 complete ahead of Summer B2 surge.'],

    // Month 7 (Jun–Jul 2027, Weeks 29–31): IELTS Exam Window + German B2 Bridge
    ['ielts-exam', 'IELTS Month 7 (Jun–Jul 2027): 4 Full Timed Mocks + Sit Official IELTS Band 7.0+ Exam', 30, 'Month 7 (Jun–Jul 2027): Official IELTS 7.0+ Exam', '6–7 month IELTS target window (Jun–Jul 2027).'],
    ['ger-b2-a', 'German B2 Bridge (Late Jun 2027): Start B2 academic vocabulary, complex syntax & listening drills', 15, 'Month 8 (Jul–Aug 2027): German Zero-to-B2 Final Sprint', 'Transitions immediately into full-time German B2 after IELTS.'],

    // Month 8 (Jul–Aug 2027, Weeks 32–36): German Zero-to-B2 Completion
    ['ger-b2-b', 'German Month 8 Intensive (Jul–Aug 2027): Full B2 Mastery (4 skills + 6 full mocks) -> B2 Exam Ready by Aug 3', 125, 'Month 8 (Jul–Aug 2027): German Zero-to-B2 Final Sprint', '8-MONTH TARGET: Zero to B2 by Aug 2027 (25h/wk summer sprint).'],
  ] as [string, string, number, string, string][]
).forEach(([id, title, hours, grp, note]) => addTask('ai', id, title, hours, { grp, note }));

// =========================================================================
// 5. CAREER TRACK (Financial & Investment Specialist in Iran -> Quant Researcher)
// =========================================================================
(
  [
    ['car-audit1', '[P0] Weekly Audit & Re-Plan (Thu Dec 10): Log planned vs actual hours & tune Week 3', 0.5, 2, 'Weekly Governance', 'Thu Dec 10 (19 Azar). Repeats every Thursday evening.'],
    ['car-prof', 'Dr. Abouei Financial Analysis Internship Path: Present full-score Freund Stats & 20/20 Financial Mgmt progress', 1, 4, 'Primary Path: Professor Internship', 'End of Azar / start of Dey check-in after finishing Freund whole book.'],
    ['car-ir-list', 'Iran-Only Internship Target List: Research Iranian investment banks, brokerages & asset managers (Iran only)', 4, 11, 'Fallback Path: Iran Finance Internships', 'Strictly Iran-based financial/investment firms (no abroad internship search).'],
    ['car-ir-cv', 'Financial & Investment Specialist CV + Codal/TSETMC Financial Analysis Sample Workbook', 6, 11, 'Fallback Path: Iran Finance Internships', 'Showcases real Iranian equity/fixed-income & corporate finance modeling.'],
    ['car-ir-apply', 'Iran Finance Internship Application Wave: Apply & follow up across Tehran/Iran firms', 8, 12, 'Fallback Path: Iran Finance Internships', 'Executes immediately after fall finals if professor internship is not secured.'],
    ['car-seo', 'Iran Capital Market Fundamentals & Financial Analysis Interview Prep (Codal, valuation & market rules)', 18, 12, 'Financial Specialist Credentials', 'Prepares technical financial & investment analyst interviews in Iran.'],
  ] as [string, string, number, number, string, string][]
).forEach(([id, title, hours, minW, grp, note]) =>
  addTask('career', id, title, hours, { minW, grp, note }),
);

// =========================================================================
// 6. UNIVERSITY TRACK (Exact Courses, Deadlines & Hour Estimates)
// =========================================================================
export const UNI: [string, string, string][] = [
  ['uni-cf', 'Financial Management / Corporate Finance (Target 20/20 — Project & Quizzes)', 'مدیریت مالی / مالی شرکتی'],
  ['uni-inv', 'Inventory Management (HW 3h Tue Dec 8, Midterm 20 Azar, Project 5h)', 'مدیریت انبار و موجودی'],
  ['uni-pp', 'Production Planning (Sun/Tue 07:30–09:00 · Midterm 29 Azar)', 'برنامه‌ریزی تولید'],
  ['uni-plant', 'Industrial Design (Project ~2h daily until final)', 'طراحی ایجاد صنایع'],
  ['uni-sim', 'Simulation (3 Unfinished Projects — 3h total, due Wed Dec 9)', 'اصول شبیه‌سازی'],
  ['uni-micro', 'Microeconomics', 'اقتصاد خرد'],
  ['uni-rev', 'Islamic Revolution of Iran', 'انقلاب اسلامی ایران'],
  ['uni-spring', 'Spring 1406 Courses', 'دروس نیمسال بهار'],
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
  // Immediate Week 1 & Week 2 Crunch (Fri Dec 4 – Thu Dec 10)
  { id: 'u-inv-anom', t: '[P0] Verify Inventory Midterm date (20 Azar is Iran Friday — confirm online or moved)', h: 0.25, grp: 'Week 1–2 Deadlines (Dec 4–11)', note: 'Fri Dec 4 (13 Azar). Quick check on class Telegram/LMS.' },
  { id: 'u-sim1', t: '[P0] Simulation Unfinished Project 1/3 (1h of 3h total)', h: 1, grp: 'Week 1–2 Deadlines (Dec 4–11)', note: 'Fri Dec 4 (13 Azar). Due coming Wed Dec 9 (3h total estimate).' },
  { id: 'u-ind-d1', t: '[P1] Industrial Design Project: Daily ~2h block (Fri Dec 4)', h: 2, grp: 'Week 1–2 Deadlines (Dec 4–11)', note: 'Almost 2 hours daily until project is final.' },

  { id: 'u-inv-hw1', t: '[P0] Inventory Management HW Part 1/2 (1.5h of 3h total)', h: 1.5, grp: 'Week 1–2 Deadlines (Dec 4–11)', note: 'Sat Dec 5 (14 Azar). Due coming Tue Dec 8 (3h estimate).' },
  { id: 'u-fm-q1', t: '[P0] Financial Management (20/20): Weekly Quiz Prep & worked problem drills', h: 1.5, grp: 'Week 1–2 Deadlines (Dec 4–11)', note: 'Sat Dec 5 (14 Azar). Quizzes & project are critical for 20/20.' },
  { id: 'u-ind-d2', t: '[P1] Industrial Design Project: Daily ~2h block (Sat Dec 5)', h: 2, grp: 'Week 1–2 Deadlines (Dec 4–11)', note: 'Daily 2h progress block.' },

  { id: 'u-inv-hw2', t: '[P0] Inventory Management HW Part 2/2 + Verify & Prepare Tue Dec 8 Submission (1.5h)', h: 1.5, grp: 'Week 1–2 Deadlines (Dec 4–11)', note: 'Sun Dec 6 (15 Azar). Completes 3h Inventory HW 2 days early.' },
  { id: 'u-sim2', t: '[P0] Simulation Unfinished Project 2/3 (1h of 3h total)', h: 1, grp: 'Week 1–2 Deadlines (Dec 4–11)', note: 'Sun Dec 6 (15 Azar). Due coming Wed Dec 9.' },
  { id: 'u-ind-d3', t: '[P1] Industrial Design Project: Daily ~2h block (Sun Dec 6)', h: 2, grp: 'Week 1–2 Deadlines (Dec 4–11)', note: 'Daily 2h progress block.' },

  { id: 'u-sim3', t: '[P0] Simulation Unfinished Project 3/3 + Final Package for Wed Dec 9 (1h)', h: 1, grp: 'Week 1–2 Deadlines (Dec 4–11)', note: 'Mon Dec 7 (16 Azar). Completes all 3 projects (3h total) 2 days early.' },
  { id: 'u-ind-d4', t: '[P1] Industrial Design Project: Daily ~2h block (Mon Dec 7)', h: 2, grp: 'Week 1–2 Deadlines (Dec 4–11)', note: 'Daily 2h progress block.' },

  { id: 'u-inv-sub', t: '[P0] SUBMIT Inventory Management HW (Tue Dec 8 deadline)', h: 0.25, grp: 'Week 1–2 Deadlines (Dec 4–11)', note: 'Tue Dec 8 (17 Azar). Verify submission receipt.' },
  { id: 'u-inv-mt1', t: '[P0] Inventory Midterm Prep 1/3: EOQ, quantity discounts, ROP & formula sheet', h: 2, grp: 'Week 1–2 Deadlines (Dec 4–11)', note: 'Tue Dec 8 (17 Azar). Midterm on 20 Azar (Fri Dec 11).' },
  { id: 'u-pp-rev', t: '[P1] Production Planning: Consolidate Sun/Tue 07:30–09:00 class notes (for 29 Azar midterm)', h: 1, grp: 'Week 1–2 Deadlines (Dec 4–11)', note: 'Tue Dec 8 (17 Azar).' },
  { id: 'u-ind-d5', t: '[P1] Industrial Design Project: Daily ~2h block (Tue Dec 8)', h: 2, grp: 'Week 1–2 Deadlines (Dec 4–11)', note: 'Daily 2h progress block.' },

  { id: 'u-sim-sub', t: '[P0] SUBMIT All 3 Simulation Projects (Wed Dec 9 deadline)', h: 0.25, grp: 'Week 1–2 Deadlines (Dec 4–11)', note: 'Wed Dec 9 (18 Azar). Verify upload/receipt.' },
  { id: 'u-fm-q2', t: '[P0] Financial Management (20/20): Class review, quiz practice & project topic lock', h: 1.5, grp: 'Week 1–2 Deadlines (Dec 4–11)', note: 'Wed Dec 9 (18 Azar).' },
  { id: 'u-inv-mt2', t: '[P0] Inventory Midterm Prep 2/3: Stochastic/newsvendor models & past problems', h: 2, grp: 'Week 1–2 Deadlines (Dec 4–11)', note: 'Wed Dec 9 (18 Azar).' },
  { id: 'u-ind-d6', t: '[P1] Industrial Design Project: Daily ~2h block (Wed Dec 9)', h: 2, grp: 'Week 1–2 Deadlines (Dec 4–11)', note: 'Daily 2h progress block.' },

  { id: 'u-inv-mt3', t: '[P0] Inventory Midterm Prep 3/3: Timed mock exam & formula/error review', h: 2, grp: 'Week 1–2 Deadlines (Dec 4–11)', note: 'Thu Dec 10 (19 Azar). Final prep before 20 Azar midterm.' },
  { id: 'u-inv-proj1', t: '[P1] Inventory Management Project 1/3: Scope topic, gather data & model setup (1.5h of 5h)', h: 1.5, grp: 'Week 1–2 Deadlines (Dec 4–11)', note: 'Thu Dec 10 (19 Azar). 5h total Inventory Project estimate.' },
  { id: 'u-ind-d7', t: '[P1] Industrial Design Project: Daily ~2h block (Thu Dec 10)', h: 2, grp: 'Week 1–2 Deadlines (Dec 4–11)', note: 'Daily 2h progress block.' },
  { id: 'u-ind-d8', t: '[P1] Industrial Design Project: Daily ~2h block (Fri Dec 11)', h: 2, grp: 'Week 1–2 Deadlines (Dec 4–11)', note: 'Daily 2h progress block.' },

  // Post-Week 2 Projects, Midterms & Finals (Dec 12 – Feb 2)
  { id: 'u-inv-proj2', t: '[P1] Inventory Management Project 2/3: Build calculations/spreadsheet & analysis (2h of 5h)', h: 2, grp: 'Projects, Midterms & Finals (Dec 12 – Feb 2)', note: 'Sat Dec 12 (21 Azar).' },
  { id: 'u-inv-proj3', t: '[P1] Inventory Management Project 3/3: Write final report, verify & submit (1.5h of 5h)', h: 1.5, grp: 'Projects, Midterms & Finals (Dec 12 – Feb 2)', note: 'Mon Dec 14 (23 Azar). Completes full 5h Inventory Project.' },
  { id: 'u-fm-proj1', t: '[P0] Financial Management Project 1/3: Scope case/company, collect statements & financial ratios', h: 2, grp: 'Projects, Midterms & Finals (Dec 12 – Feb 2)', note: 'Essential for 20/20 in Financial Management.' },
  { id: 'u-fm-proj2', t: '[P0] Financial Management Project 2/3: Valuation, WACC & capital budgeting model', h: 2.5, grp: 'Projects, Midterms & Finals (Dec 12 – Feb 2)', note: 'Target completion Week 3–4.' },
  { id: 'u-fm-proj3', t: '[P0] Financial Management Project 3/3: Final report polish, slides & submission', h: 2, grp: 'Projects, Midterms & Finals (Dec 12 – Feb 2)', note: 'Target completion Thu/Fri Dec 25.' },
  { id: 'u-pp-mt', t: '[P0] Production Planning Midterm Sprint (Dec 12–19) -> Confirmed Sun Dec 20 (29 Azar)', h: 6, grp: 'Projects, Midterms & Finals (Dec 12 – Feb 2)', note: 'MRP, aggregate planning & scheduling past papers.' },
  { id: 'u-ind-cont', t: '[P1] Industrial Design Project: Continued ~2h/day blocks through final project submission (pre-Jan 5)', h: 28, grp: 'Projects, Midterms & Finals (Dec 12 – Feb 2)', note: 'Maintains ~2h daily cadence until final submission.' },
  { id: 'u-fm-final', t: '[P0] Financial Management (20/20): Full past-paper & quiz compilation review (for Jan 30 exam)', h: 4, grp: 'Projects, Midterms & Finals (Dec 12 – Feb 2)', note: 'Locks 20/20 final exam performance.' },
  { id: 'u-forjeh', t: '[P0] Forjeh Past-Paper Mocks (Jan 7–15): Simulation, Inventory, Micro & Islamic Revolution', h: 14, grp: 'Projects, Midterms & Finals (Dec 12 – Feb 2)', note: 'Full exam readiness ahead of Jan 16 – Feb 2 Finals Window.' },
];

UNI_DELIVERABLES.forEach((d) => {
  TASKS[d.id] = { id: d.id, t: d.t, h: d.h, track: 'uni', grp: d.grp, note: d.note };
});

export function uniShape(w: number): Record<string, number> {
  if (w >= 1 && w <= 3)
    return { 'uni-plant': 6, 'uni-cf': 4, 'uni-inv': 4, 'uni-pp': 3, 'uni-sim': 2, 'uni-micro': 1 };
  if (w >= 4 && w <= 6)
    return { 'uni-plant': 6, 'uni-cf': 5, 'uni-pp': 3, 'uni-inv': 2.5, 'uni-sim': 1.5, 'uni-micro': 1 };
  if (w === 7) return { 'uni-cf': 5, 'uni-sim': 4, 'uni-plant': 4, 'uni-inv': 2.5, 'uni-rev': 2, 'uni-micro': 1.5 };
  if (w === 8) return { 'uni-rev': 4, 'uni-sim': 8, 'uni-plant': 8, 'uni-cf': 4, 'uni-inv': 3 };
  if (w === 9) return { 'uni-cf': 11, 'uni-inv': 7, 'uni-pp': 5, 'uni-micro': 4 };
  if (w === 10) return { 'uni-inv': 10, 'uni-pp': 8, 'uni-micro': 9 };
  return { 'uni-spring': 1 };
}

// =========================================================================
// 7. DEFAULT WEEK 1 & WEEK 2 SCHEDULE (Pre-pinned into Week Controller)
// =========================================================================
export const DEFAULT_MASTER_SLICES: TaskSlicesMap = {
  // Week 1 (Fri Dec 4 ONLY — past Sat–Thu cleared)
  'res-p1-md': { 1: 1.5 },
  'res-p1-lit': { 1: 2 },
  'planc-scope': { 1: 1 },
  'ielts-doc': { 1: 1 },

  // Week 2 (Sat Dec 5 – Fri Dec 11)
  'res-p1-prob': { 2: 1.5 },
  'res-p1-meth': { 2: 2 },
  'res-p1-data': { 2: 1.5 },
  'res-p1-wbs': { 2: 1 },
  'res-p1-draft': { 2: 2 },
  'res-p1-audit': { 2: 1.5 },
  'res-p1-submit': { 2: 1 },
  'fr-ch6-a': { 2: 2 },
  'fr-ch6-b': { 2: 1.5 },
  'fr-ch7': { 2: 3.5 },
  'planc-model': { 2: 1.5 },
  'planc-memo': { 2: 1 },
  'lang-com1': { 2: 0.75 },
  'ielts-w1': { 2: 0.75 },
  'ger-a1-1': { 2: 0.75 },
  'lang-d6': { 2: 0.75 },
  'ielts-w2': { 2: 0.75 },
  'ger-a1-2': { 2: 0.75 },
  'lang-d7': { 2: 0.75 },
  'car-audit1': { 2: 0.5 },
};

export const DEFAULT_MASTER_WEEK_PLANS: WeekDayPlansMap = {
  // Week 1 (Sat Nov 28 – Fri Dec 4): ZERO tasks on past Sat–Thu; ALL active launch work on Fri Dec 4
  '2026-11-28': {
    // Fri Dec 4 (13 Azar — Today in Iran)
    'u-inv-anom': '2026-12-04',
    'res-p1-md': '2026-12-04',
    'res-p1-lit': '2026-12-04',
    'u-sim1': '2026-12-04',
    'u-ind-d1': '2026-12-04',
    'planc-scope': '2026-12-04',
    'ielts-doc': '2026-12-04',
  },
  // Week 2 (Sat Dec 5 – Fri Dec 11): Full coming-week crunch + daily Language Fluency Routine
  '2026-12-05': {
    // Sat Dec 5
    'res-p1-prob': '2026-12-05',
    'u-inv-hw1': '2026-12-05',
    'u-fm-q1': '2026-12-05',
    'u-ind-d2': '2026-12-05',
    'lang-com1': '2026-12-05',
    // Sun Dec 6
    'res-p1-meth': '2026-12-06',
    'res-p1-data': '2026-12-06',
    'u-inv-hw2': '2026-12-06',
    'u-sim2': '2026-12-06',
    'u-ind-d3': '2026-12-06',
    'ielts-w1': '2026-12-06',
    // Mon Dec 7
    'res-p1-wbs': '2026-12-07',
    'res-p1-draft': '2026-12-07',
    'u-sim3': '2026-12-07',
    'fr-ch6-a': '2026-12-07',
    'u-ind-d4': '2026-12-07',
    'ger-a1-1': '2026-12-07',
    // Tue Dec 8 (DUE: Inventory HW)
    'u-inv-sub': '2026-12-08',
    'u-inv-mt1': '2026-12-08',
    'res-p1-audit': '2026-12-08',
    'u-pp-rev': '2026-12-08',
    'u-ind-d5': '2026-12-08',
    'lang-d6': '2026-12-08',
    // Wed Dec 9 (DUE: All 3 Simulation Projects)
    'u-sim-sub': '2026-12-09',
    'u-fm-q2': '2026-12-09',
    'u-inv-mt2': '2026-12-09',
    'fr-ch6-b': '2026-12-09',
    'u-ind-d6': '2026-12-09',
    'ielts-w2': '2026-12-09',
    // Thu Dec 10 (HARD CUTOFF: Research Proposal)
    'res-p1-submit': '2026-12-10',
    'u-inv-mt3': '2026-12-10',
    'u-inv-proj1': '2026-12-10',
    'planc-model': '2026-12-10',
    'u-ind-d7': '2026-12-10',
    'ger-a1-2': '2026-12-10',
    'car-audit1': '2026-12-10',
    // Fri Dec 11 (20 Azar Inventory Midterm + Freund Ch. 7 + Plan C Memo)
    'fr-ch7': '2026-12-11',
    'planc-memo': '2026-12-11',
    'u-ind-d8': '2026-12-11',
    'lang-d7': '2026-12-11',
  },
};

// Clean start: nothing pre-checked as done — you tick off any prior work yourself.
export const BASE_DONE: string[] = [];

export const BASE_PRIOR: Record<string, number> = {};

export function baseProgress(): LedgerProgress {
  return {
    done: {},
    prior: { ...BASE_PRIOR },
  };
}

export const MILES: MilestoneDef[] = [
  // Horizon 1: Winter Crunch, Freund Cutoff & 2-Month Research (Weeks 1–10)
  { h: 1, t: 'Research Proposal PDF delivered to advisor (Thu Dec 10 · Wk 2)', ids: ['res-p1-submit'] },
  { h: 1, t: 'Plan C arbitrage model & scoping memo sent to Arash (Wed Dec 9 · Wk 2)', ids: ['planc-memo'] },
  { h: 1, t: 'Entire Freund Statistics Book (Ch. 6–16 + Prof Notes) COMPLETE by End of Azar (Mon Dec 21 · Wk 4)', ph: 'FR' },
  { h: 1, t: 'Research 85% Manuscript Freeze before Finals (Tue Jan 12 · Wk 7)', ids: ['res-p2-wres'] },
  { h: 1, t: '2-Month Research Paper & Replication Package Submitted (Wed Feb 3 · Wk 10)', ids: ['res-p2-final'] },

  // Horizon 2: Iran Internships, Quant Phase 1 & IELTS 7.0+ (Weeks 11–31)
  { h: 2, t: 'Iran Financial & Investment Internship Wave & Prep Complete', ids: ['car-ir-list', 'car-ir-cv', 'car-ir-apply', 'car-seo'] },
  { h: 2, t: 'German A2 Complete (Month 4 Checkpoint)', ids: ['ger-a2'] },
  { h: 2, t: 'Quant Research Phase 1 Complete (Notebook, Math, Finance & Econometrics)', ph: 'QR1' },
  { h: 2, t: 'German B1 Complete (Month 6 Checkpoint)', ids: ['ger-b1'] },
  { h: 2, t: 'IELTS Band 7.0+ Official Exam Target (6–7 Months: Jun–Jul 2027)', ids: ['ielts-exam'] },

  // Horizon 3: German Zero-to-B2 (8 Months) & Advanced Quant Research (Weeks 32–52)
  { h: 3, t: '8-Month Target: German Zero-to-B2 Exam Ready (Aug 2027 · Wk 36)', ids: ['ger-b2-b'] },
  { h: 3, t: 'Plan C Producer Case Evaluation & Structured Pilot Review', ids: ['planc-pilot'] },
  { h: 3, t: 'Quant Research Phase 2 Complete (Stochastic Calc, Convex Opt, Alpha, ML & Interviews)', ph: 'QR2' },
];

export const HORIZON: Record<1 | 2 | 3, [string, string]> = {
  1: ['Azar Crunch, Freund Cutoff & Research', 'Week 1 (Dec 4) to Week 10 (Feb 3, 2027)'],
  2: ['Iran Internships, Quant 1 & IELTS 7.0+', 'Weeks 11 to 31 (Feb – Jul 2027)'],
  3: ['German B2 (8m) & Quant Research 2', 'Weeks 32 to 52 (Jul – Nov 2027)'],
};

export const OVERLAPS: [string, string][] = [
  ['Freund Statistics Ch. 6–16 (by End of Azar)', 'Targets a full score to qualify for your Financial Management professor’s financial analysis internship while building core Quant probability/inference foundations.'],
  ['Financial Management (20/20 + Project & Quizzes)', 'Directly strengthens corporate valuation & WACC for both Iranian financial analyst interviews and Quant Research asset pricing.'],
  ['2-Month Research Paper (24 Atomic Steps)', 'Hands-on empirical modeling, data cleaning, robustness testing & academic writing double as your flagship quantitative portfolio proof.'],
  ['Plan C (Iran–China Arbitrage Credit with Arash)', 'Starts Week 1 in parallel as a structured Plan C while building real-world Iranian FX, pricing-spread & credit underwriting intuition.'],
  ['IELTS Mistakes Word Doc + German 0->B2 (8m)', 'Dedicated error-extinction loop fixes Writing & Speaking directly for 7.0+ in 6–7 months while German scales from A1 to B2 in 8 months.'],
];
