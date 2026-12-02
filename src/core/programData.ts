import type {
  CalendarEvent,
  ClassItem,
  LedgerProgress,
  MilestoneDef,
  PeriodDef,
  PlanTrackId,
  QueueTrackId,
  TaskDef,
  TrackDef,
  TrackId,
} from './types';

export const START = '2026-10-03';
export const BASE_WEEKLY = 16;
export const ROADMAP = 'https://claude.ai/artifact/1AfRuQivUuM7CfPEiAUgqK';
export const SCFDOC = 'https://claude.ai/code/artifact/dc8f2dff-623b-434a-9638-874d3822eb00';
export const AICOURSE = 'https://bardia.ai/ai-course/?v=3';

export const TRACKS: TrackDef[] = [
  { id: 'quant', name: 'Quant', long: 'Quant roadmap (first priority)' },
  { id: 'uni', name: 'University', long: 'University courses' },
  { id: 'scf', name: 'SCF', long: 'SCF project with Arash' },
  { id: 'res', name: 'Research', long: 'Research proposal for Dr. Mehrabian' },
  { id: 'ai', name: 'AI', long: 'AI engineering course' },
  { id: 'career', name: 'Career', long: 'Internship and career steps' },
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
  { a: 1, b: 8, kind: 'teach', name: 'Autumn term, first half', short: 'Autumn 1', bud: { quant: 6, uni: 4, scf: 2.5, res: 2.5, ai: 0, career: 1 } },
  { a: 9, b: 14, kind: 'teach', name: 'Autumn term, second half', short: 'Autumn 2', bud: { quant: 7, uni: 5, scf: 2, res: 1, ai: 0, career: 1 } },
  { a: 15, b: 15, kind: 'exam', name: 'Study week before exams', short: 'Study', bud: { quant: 3, uni: 13, scf: 0, res: 0, ai: 0, career: 0 } },
  { a: 16, b: 18, kind: 'exam', name: 'Autumn exams', short: 'Exams', bud: { quant: 3, uni: 13, scf: 0, res: 0, ai: 0, career: 0 } },
  { a: 19, b: 19, kind: 'break', name: 'Break between terms', short: 'Break', bud: { quant: 13, uni: 0, scf: 4, res: 2, ai: 4, career: 1 }, est: true },
  { a: 20, b: 24, kind: 'teach', name: 'Spring term starts', short: 'Spring 1', bud: { quant: 6, uni: 4, scf: 2, res: 1.5, ai: 2, career: 0.5 }, est: true },
  { a: 25, b: 26, kind: 'break', name: 'Nowruz holidays', short: 'Nowruz', bud: { quant: 10, uni: 1, scf: 2, res: 3, ai: 4, career: 0 } },
  { a: 27, b: 36, kind: 'teach', name: 'Spring term', short: 'Spring 2', bud: { quant: 6.5, uni: 4, scf: 1, res: 2, ai: 2, career: 0.5 }, est: true },
  { a: 37, b: 39, kind: 'exam', name: 'Spring exams', short: 'Exams', bud: { quant: 3, uni: 13, scf: 0, res: 0, ai: 0, career: 0 }, est: true },
  { a: 40, b: 52, kind: 'break', name: 'Summer', short: 'Summer', bud: { quant: 11, uni: 0, scf: 2, res: 2, ai: 9, career: 0 }, est: true },
];

export const DAY_W: {
  teach: Record<PlanTrackId, Record<number, number>>;
  flat: Record<number, number>;
} = {
  teach: {
    quant: { 0: 0.5, 4: 5 / 12, 5: 1 / 12 },
    uni: { 6: 0.375, 1: 0.25, 3: 0.375 },
    scf: { 2: 0.6, 4: 0.4 },
    res: { 1: 0.6, 5: 0.4 },
    career: { 5: 1 },
    ai: { 1: 0.5, 5: 0.5 },
  },
  flat: { 6: 0.154, 0: 0.154, 1: 0.154, 2: 0.154, 3: 0.154, 4: 0.154, 5: 0.076 },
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
  { day: '2027-01-09', t: 'Study week starts. No classes (estimated from exam dates)', k: 'info' },
  { day: '2027-01-17', t: 'Exam: Islamic Revolution of Iran, 08:00 to 10:00', k: 'exam' },
  { day: '2027-01-19', t: 'Exam: Principles of Simulation, 10:00 to 12:00', k: 'exam' },
  { day: '2027-01-23', t: 'Exam: Industrial Plant Design, 10:00 to 12:00', k: 'exam' },
  { day: '2027-01-30', t: 'Exam: Corporate Finance, 10:00 to 12:00', k: 'exam' },
  { day: '2027-02-01', t: 'Exam: Warehouse and Inventory Management, 10:00 to 12:00', k: 'exam' },
  { day: '2027-02-13', t: 'Spring term starts (estimate)', k: 'info' },
  { day: '2027-03-21', t: 'Nowruz', k: 'info' },
  { day: '2027-04-02', t: 'Six months: full plan review', k: 'mile' },
];

const QUANT_RAW: { id: string; t: string; h: number; ph: string; opt: number }[] = [
  { id: 'z-terminal', t: 'Files, folders and the terminal, from zero', h: 2, ph: '00', opt: 0 },
  { id: 'p0t1', t: 'Git: save your work step by step', h: 2, ph: '00', opt: 0 },
  { id: 'p0t0', t: 'GitHub account and six project repositories', h: 1, ph: '00', opt: 0 },
  { id: 'p0t2', t: 'A clean Python setup for each project', h: 2, ph: '00', opt: 0 },
  { id: 'p0t3', t: 'Install the databases: PostgreSQL, DBeaver, DuckDB', h: 1, ph: '00', opt: 0 },
  { id: 'p0t4', t: 'Get real market data onto your computer', h: 2, ph: '00', opt: 0 },
  { id: 'g-stock', t: 'What a stock, an exchange and a trade are', h: 3, ph: 'G0', opt: 0 },
  { id: 'g-bar', t: 'Read one row of market data', h: 3, ph: 'G0', opt: 0 },
  { id: 'g-return', t: 'What a return is, by hand', h: 3, ph: 'G0', opt: 0 },
  { id: 'g-adjust', t: 'Why prices get adjusted', h: 3, ph: 'G0', opt: 0 },
  { id: 'g-risk', t: 'Risk and volatility in plain numbers', h: 4, ph: 'G0', opt: 0 },
  { id: 'g-bench', t: 'Compared to what? Index, risk-free rate, inflation, Sharpe ratio', h: 4, ph: 'G0', opt: 0 },
  { id: 'g-portfolio', t: 'What a portfolio is', h: 3, ph: 'G0', opt: 0 },
  { id: 'g-tse', t: 'How the Tehran market is different', h: 4, ph: 'G0', opt: 0 },
  { id: 'g-shape', t: 'Three shapes of market data', h: 2, ph: 'G0', opt: 0 },
  { id: 'g-backtest', t: 'Signal, strategy, backtest: three words the plan keeps using', h: 4, ph: 'G0', opt: 0 },
  { id: 'g-job', t: 'What a quant analyst does all day', h: 3, ph: 'G0', opt: 0 },
  { id: 'p1-py0', t: 'Python and NumPy from zero', h: 10, ph: '01', opt: 0 },
  { id: 'p1t0', t: 'pandas basics (McKinney chapter 5)', h: 8, ph: '01', opt: 0 },
  { id: 'p1t1', t: 'Loading and cleaning data (McKinney chapters 6 and 7)', h: 9, ph: '01', opt: 0 },
  { id: 'p1t2', t: 'Joining and reshaping tables (McKinney chapter 8)', h: 8, ph: '01', opt: 0 },
  { id: 'p1t3', t: 'Charts and group-by (McKinney chapters 9 and 10)', h: 8, ph: '01', opt: 0 },
  { id: 'p1t4', t: 'Time series in pandas (McKinney chapter 11). Do it twice', h: 12, ph: '01', opt: 0 },
  { id: 'p1t5', t: 'Finish numpy-100 and the pandas exercises', h: 8, ph: '01', opt: 0 },
  { id: 'p1t6', t: 'Vectorisation: no loops over rows', h: 4, ph: '01', opt: 0 },
  { id: 'p1t7', t: 'SQL from zero', h: 6, ph: '01', opt: 0 },
  { id: 'p1t8', t: 'Window functions: the SQL that quants are asked', h: 10, ph: '01', opt: 0 },
  { id: 'p1-realsql', t: 'Redo the window queries on real bars', h: 3, ph: '01', opt: 0 },
  { id: 'p1t9', t: 'Thirty medium SQL problems, timed', h: 8, ph: '01', opt: 0 },
  { id: 'p1t10', t: 'From notebooks to proper code', h: 6, ph: '01', opt: 0 },
  { id: 'p1t11', t: 'Optional course: HKUST Python and Statistics for Financial Analysis', h: 6, ph: '01', opt: 1 },
  { id: 'p1proj', t: 'Project: Market Data Warehouse', h: 14, ph: '01', opt: 0 },
  { id: 'm-school', t: 'School maths, refreshed', h: 8, ph: '02', opt: 0 },
  { id: 'm-stats', t: 'Average, spread, and moving together', h: 4, ph: '02', opt: 0 },
  { id: 'p2t0', t: 'Vectors, combinations and independence', h: 5, ph: '02', opt: 0 },
  { id: 'p2t1', t: 'Matrices as machines that move vectors', h: 5, ph: '02', opt: 0 },
  { id: 'p2t2', t: 'Solving Ax = b: when there is one answer, none, or many', h: 6, ph: '02', opt: 0 },
  { id: 'p2t3', t: 'Projections and the best-fit line', h: 6, ph: '02', opt: 0 },
  { id: 'p2t4', t: 'Eigenvalues and eigenvectors', h: 6, ph: '02', opt: 0 },
  { id: 'p2t5', t: 'Portfolio variance as a formula, and when a covariance table is usable', h: 5, ph: '02', opt: 0 },
  { id: 'p2t6', t: 'SVD and PCA, coded from scratch', h: 7, ph: '02', opt: 0 },
  { id: 'p2t7', t: 'Calculus in one variable: slopes and approximations', h: 5, ph: '02', opt: 0 },
  { id: 'p2t8', t: 'Calculus in many variables: gradient and Hessian', h: 6, ph: '02', opt: 0 },
  { id: 'p2t9', t: 'Finding the best point under a rule: Lagrange multipliers', h: 5, ph: '02', opt: 0 },
  { id: 'p2t10', t: 'Equations about slopes, only the part you will need', h: 4, ph: '02', opt: 0 },
  { id: 'p2t11', t: 'Convexity: which problems are safe to solve', h: 4, ph: '02', opt: 0 },
  { id: 'p2t12', t: "Walking downhill: gradient descent and Newton's method", h: 5, ph: '02', opt: 0 },
  { id: 'p2t13', t: 'A portfolio optimiser you can reuse', h: 6, ph: '02', opt: 0 },
  { id: 's-describe', t: 'Describing data: histogram, median, percentiles, the bell curve', h: 5, ph: '03', opt: 0 },
  { id: 's-prob', t: 'Probability from zero: coins, dice and simulation', h: 8, ph: '03', opt: 0 },
  { id: 'p3t0', t: 'All of Statistics chapters 1 to 3, with simulations', h: 12, ph: '03', opt: 0 },
  { id: 'p3t1', t: 'Harvard Stat 110, alongside Wasserman', h: 10, ph: '03', opt: 0 },
  { id: 'p3t2', t: 'All of Statistics chapters 4 and 5: why averages settle down', h: 8, ph: '03', opt: 0 },
  { id: 'p3t3', t: 'All of Statistics chapters 6 to 8: estimates and how sure you are', h: 12, ph: '03', opt: 0 },
  { id: 'p3t4', t: 'All of Statistics chapters 9 and 10: testing, and testing many things', h: 10, ph: '03', opt: 0 },
  { id: 'p3t5', t: 'Regression with real data', h: 10, ph: '03', opt: 0 },
  { id: 'p3t6', t: 'Time series: does the past predict the future?', h: 12, ph: '03', opt: 0 },
  { id: 'p3t7', t: 'Volatility models: ARCH and GARCH', h: 8, ph: '03', opt: 0 },
  { id: 'p3t8', t: 'Optional course: Michigan Statistics with Python, or MIT 18.650', h: 8, ph: '03', opt: 1 },
  { id: 'p3proj', t: 'Project: Stylized Facts of the Tehran Stock Exchange', h: 12, ph: '03', opt: 0 },
  { id: 'p4t0', t: "How financial markets work: Shiller's course", h: 10, ph: '04', opt: 0 },
  { id: 'p4t1', t: 'The things people trade, and how each one pays', h: 8, ph: '04', opt: 0 },
  { id: 'p4t2', t: 'Tehran market rules, in depth', h: 7, ph: '04', opt: 0 },
  { id: 'p4t3', t: 'How trading really happens: the order book and costs', h: 6, ph: '04', opt: 0 },
  { id: 'p4t4', t: 'Return arithmetic, exactly right', h: 5, ph: '04', opt: 0 },
  { id: 'p4t5', t: 'Code every performance measure from scratch', h: 8, ph: '04', opt: 0 },
  { id: 'p4t6', t: 'EDHEC course 1: Introduction to Portfolio Construction', h: 12, ph: '04', opt: 0 },
  { id: 'p4t7', t: 'EDHEC course 2: Advanced Portfolio Construction', h: 12, ph: '04', opt: 0 },
  { id: 'p4t8', t: 'The list of ways a backtest lies', h: 6, ph: '04', opt: 0 },
  { id: 'p4t9', t: 'Value at Risk and expected shortfall, three ways', h: 8, ph: '04', opt: 0 },
  { id: 'p4proj', t: 'Project: Portfolio Construction and Backtest Engine', h: 16, ph: '04', opt: 0 },
  { id: 'f-option', t: 'Options from zero, with one real Tehran contract', h: 4, ph: '05', opt: 0 },
  { id: 'f-walk', t: 'Randomness over time: coin-flip walks', h: 4, ph: '05', opt: 0 },
  { id: 'p5t0', t: 'From random walk to the standard price model', h: 16, ph: '05', opt: 0 },
  { id: 'p5t1', t: 'Pricing with a tree: the binomial model', h: 10, ph: '05', opt: 0 },
  { id: 'p5t2', t: 'The Black-Scholes formula and what it assumes', h: 12, ph: '05', opt: 0 },
  { id: 'p5t3', t: "The Greeks: how an option's price reacts", h: 10, ph: '05', opt: 0 },
  { id: 'p5t4', t: 'Implied volatility and the smile', h: 8, ph: '05', opt: 0 },
  { id: 'p5t5', t: 'Pricing by simulation: Monte Carlo done properly', h: 10, ph: '05', opt: 0 },
  { id: 'p5t6', t: 'Columbia course: Financial Engineering and Risk Management, part 1', h: 12, ph: '05', opt: 0 },
  { id: 'p5t7', t: 'Bonds and interest rates', h: 6, ph: '05', opt: 0 },
  { id: 'p5proj', t: 'Project: Options Pricing and Volatility Lab', h: 16, ph: '05', opt: 0 },
  { id: 'r-factor', t: 'What a factor is, and how to read a research paper', h: 4, ph: '06', opt: 0 },
  { id: 'p6t0', t: 'Read three real papers', h: 10, ph: '06', opt: 0 },
  { id: 'p6t1', t: 'Build the research pipeline', h: 10, ph: '06', opt: 0 },
  { id: 'p6t2', t: 'Measuring whether a signal works', h: 10, ph: '06', opt: 0 },
  { id: 'p6t3', t: 'Overfitting: when a great backtest is only luck', h: 8, ph: '06', opt: 0 },
  { id: 'ml0', t: 'Machine learning from zero', h: 6, ph: '06', opt: 0 },
  { id: 'p6t6', t: 'Optional course if machine learning is new', h: 10, ph: '06', opt: 1 },
  { id: 'p6t4', t: 'Machine learning on market data, done right', h: 12, ph: '06', opt: 0 },
  { id: 'p6t5', t: 'A practical machine learning toolkit', h: 10, ph: '06', opt: 0 },
  { id: 'p6proj', t: 'Project: Cross-Sectional Factor Research on the TSE', h: 18, ph: '06', opt: 0 },
  { id: 'p7t0', t: 'Polish all five repositories', h: 10, ph: '07', opt: 0 },
  { id: 'p7t1', t: 'Two research notes as PDFs', h: 10, ph: '07', opt: 0 },
  { id: 'p7t2', t: 'A one-page CV built around the projects', h: 4, ph: '07', opt: 0 },
  { id: 'p7t3', t: 'LinkedIn, and the message to Sajad', h: 2, ph: '07', opt: 0 },
  { id: 'p7t4', t: 'Interview practice: probability puzzles', h: 10, ph: '07', opt: 0 },
  { id: 'p7t5', t: 'Interview practice: SQL against the clock', h: 5, ph: '07', opt: 0 },
  { id: 'p7t6', t: 'Interview practice: Python and pandas', h: 8, ph: '07', opt: 0 },
  { id: 'p7t7', t: 'Explain each project in five minutes', h: 4, ph: '07', opt: 0 },
  { id: 'p7t8', t: 'Three recorded practice interviews', h: 3, ph: '07', opt: 0 },
];

export const PHASE_NAME: Record<string, string> = {
  '00': 'Set the bench',
  G0: 'Ground zero',
  '01': 'Python and SQL',
  '02': 'Maths',
  '03': 'Statistics',
  '04': 'Markets and backtests',
  '05': 'Financial maths',
  '06': 'Signal research',
  '07': 'Get hired',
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

QUANT_RAW.forEach((q) =>
  addTask('quant', q.id, q.t, q.h, {
    grp: `Phase ${q.ph}: ${PHASE_NAME[q.ph]}`,
    ph: q.ph,
    opt: Boolean(q.opt),
    link: `${ROADMAP}#t-${q.id}`,
  }),
);

(
  [
    ['scf1', 'Step 1. Pick the user and the decision', 2],
    ['scf2', 'Step 2. Learn the words of supply chain finance', 8],
    ['scf3', 'Step 3. Write the data dictionary', 3],
    ['scf4', 'Step 4. One page for Arash, then meet him', 2],
    ['scf5', 'Step 5. Five questions, each as a number', 4],
    ['scf6', 'Step 6. Extend the data, only as needed', 20],
    ['scf7', 'Step 7. First report, shown to one reader', 10],
  ] as [string, string, number][]
).forEach(([id, title, hours], idx) =>
  addTask('scf', id, title, hours, {
    grp: idx < 4 ? 'Before the meeting (no code)' : 'After Arash answers on buyer data',
    link: SCFDOC,
  }),
);

(
  [
    ['res-read', 'Read "How to Read a Paper" (Keshav) and set up Zotero', 1.5, 'Get ready'],
    ['res-p24', "Read Dr. Mehrabian's 2024 paper (Mean-CVaR with a cardinality limit), first pass", 2, 'Get ready'],
    ['res-p22', 'Read his 2022 paper (risk-to-return in efficient portfolios), first pass', 2, 'Get ready'],
    ['res-mv', 'Markowitz mean-variance: the idea and one small example', 3, 'Get ready'],
    ['res-cvar', 'CVaR and the cardinality limit: the idea (Rockafellar and Uryasev)', 3, 'Get ready'],
    ['res-idea', 'Write the idea and the gap in one paragraph', 2, 'The proposal'],
    ['res-prop', 'Draft the two-page proposal', 4, 'The proposal'],
    ['res-email', 'Email Dr. Mehrabian and ask for a 15-minute meeting', 1, 'The proposal'],
    ['res-meet', 'Prepare for the meeting, and meet', 2, 'After the email'],
    ['res-dea', 'DEA: the CCR and BCC models', 5, 'After the email'],
    ['res-toy', 'Try it small: a Mean-CVaR portfolio of 10 Tehran stocks in cvxpy', 4, 'After the email'],
    ['res-revise', 'Fix the proposal and the timeline after the meeting', 3, 'After the email'],
    ['res-work', 'The paper itself, if he agrees: data, model, test, writing', 60, 'The paper'],
  ] as [string, string, number, string][]
).forEach(([id, title, hours, grp]) => addTask('res', id, title, hours, { grp }));

const AI_WEEKS = [
  "Roadmap, core ideas, and the AI engineer's role",
  'Maths by intuition: vectors, matrices, probability, statistics',
  'Machine learning basics: data, loss, gradient descent',
  'Neural networks and backpropagation',
  'How large language models work: tokens, embeddings, the transformer',
  'Lab 1: build a small GPT from scratch',
  'Lab 2 and Project 0: train a small model on Persian text',
  'The life of an LLM: pre-training to reasoning models',
  'Engineering basics: terminal, JSON, APIs, Git, Docker',
  'Engineering basics 2: Python scripts, debugging, tests',
  'Reading a research paper: first paper critique',
  'Term 1 review and midterm 1',
  'Prompt engineering: the principles',
  'Advanced prompting and reasoning models',
  'APIs 1: messages, parameters, cost, streaming',
  'APIs 2: structured output, tools, caching, batch',
  'Software engineering for LLM systems: tests, CI, versions',
  'Product design and user experience for AI',
  'No-code tools and mini-project 1',
  'Embeddings, semantic search, vector databases',
  'RAG: chunking, hybrid retrieval, reranking',
  'Statistics for evaluation',
  'Advanced RAG and mini-project 2',
  'Term 2 review and midterm 2',
  'Agents: basics and workflow patterns',
  'Tool design and MCP',
  'Advanced agents: memory, planning, many agents',
  'Coding agents',
  'Agent safety and the agent project',
  'Evals: data, metrics, LLM as judge',
  'Observability, security and safety',
  'Images, audio and speech',
  'Law, ethics and AI governance',
  'Fine-tuning: when and how',
  'Open-weight models',
  'Term 3 review, exam 3, capstone proposal',
  'LoRA lab and Project 4',
  'Local AI 1: hardware and quantisation',
  'Inside inference: batching, KV cache',
  'Local AI 2: Ollama, llama.cpp, local RAG',
  'Local AI 3: serving with vLLM and Docker',
  'Data engineering and privacy',
  'System design at scale',
  'Production architecture and LLMOps',
  'Capstone build 1',
  'Capstone build 2',
  'Capstone build 3: evaluation and red team',
  'Term 4 review and final exam',
  'Capstone report',
  'Capstone defence',
  'Portfolio and interview practice',
  'Year review and the next 90 days',
];
const AI_SHORT: Record<number, number> = { 2: 4, 9: 3, 10: 3 };

AI_WEEKS.forEach((title, i) => {
  const n = i + 1;
  const term = n <= 12 ? 1 : n <= 24 ? 2 : n <= 36 ? 3 : 4;
  addTask('ai', `ai${n}`, `Week ${n}. ${title}`, AI_SHORT[n] || 11, {
    grp: `Term ${term}`,
    link: `${AICOURSE}#week-${n}`,
    note: AI_SHORT[n] ? 'You already know most of this. Skim it.' : '',
  });
});

(
  [
    ['c6', "Read what the finance professor's firm does, and write five lines on it", 1, 1, 'The finance professor'],
    ['c3', 'CV, one page, first version', 2, 2, 'Public work'],
    ['c7', 'Talk to the finance professor once: one real question about markets', 0.5, 4, 'The finance professor'],
    ['c2', 'One-page market note on a Tehran stock, to show him', 4, 5, 'The finance professor'],
    ['c4', 'Ask the finance professor about the internship, with the note and the CV', 1, 9, 'The finance professor'],
    ['c8', 'CV, second version: add the SCF report and the proposal', 1, 19, 'Public work'],
    ['c5', 'Short message to Sajad: what I built, and what to focus on next', 0.5, 19, 'Public work'],
  ] as [string, string, number, number, string][]
).forEach(([id, title, hours, minW, grp]) => addTask('career', id, title, hours, { minW, grp }));

export const UNI: [string, string, string][] = [
  ['uni-cf', 'Corporate Finance', 'مالی شرکتی'],
  ['uni-sim', 'Principles of Simulation', 'اصول شبیه‌سازی'],
  ['uni-plant', 'Industrial Plant Design', 'طراحی ایجاد صنایع'],
  ['uni-inv', 'Warehouse and Inventory Management', 'مبانی مدیریت انبار و موجودی'],
  ['uni-pp', 'Production Planning', 'برنامه‌ریزی تولید'],
  ['uni-micro', 'Microeconomics', 'اقتصاد خرد'],
  ['uni-rev', 'Islamic Revolution of Iran', 'انقلاب اسلامی ایران'],
  ['uni-spring', 'Later terms (courses not chosen yet)', ''],
];

UNI.forEach(([id, title, fa]) => {
  TASKS[id] = { id, t: title, fa, track: 'uni', h: 0, grp: 'Courses' };
});

export function uniShape(w: number): Record<string, number> {
  if (w >= 1 && w <= 8)
    return { 'uni-cf': 1.5, 'uni-sim': 0.75, 'uni-pp': 0.5, 'uni-inv': 0.5, 'uni-micro': 0.5, 'uni-plant': 0.25 };
  if (w >= 9 && w <= 14)
    return { 'uni-cf': 1.5, 'uni-sim': 1, 'uni-pp': 0.75, 'uni-inv': 0.75, 'uni-micro': 0.5, 'uni-plant': 0.5 };
  if (w === 15) return { 'uni-rev': 4, 'uni-sim': 6, 'uni-plant': 3 };
  if (w === 16) return { 'uni-rev': 1, 'uni-sim': 4, 'uni-plant': 5, 'uni-cf': 3 };
  if (w === 17) return { 'uni-cf': 8, 'uni-inv': 3, 'uni-pp': 2 };
  if (w === 18) return { 'uni-inv': 5, 'uni-pp': 3, 'uni-micro': 5 };
  return { 'uni-spring': 1 };
}

export const BASE_DONE: string[] = [
  'z-terminal',
  'p0t1',
  'p0t2',
  'p0t3',
  'p0t4',
  'p1t6',
  'p1t7',
  'p1proj',
];

export const BASE_PRIOR: Record<string, number> = {
  p1t8: 9,
  p1t9: 1,
  p1t0: 3,
};

export function baseProgress(): LedgerProgress {
  return {
    done: Object.fromEntries(BASE_DONE.map((id) => [id, 1])),
    prior: { ...BASE_PRIOR },
  };
}

export const MILES: MilestoneDef[] = [
  { h: 1, t: 'The project repos are on GitHub', ids: ['p0t0'] },
  { h: 1, t: 'Ground zero finished: you know the market words', ph: 'G0' },
  { h: 1, t: 'SCF: one page for Arash, and the meeting', ids: ['scf4'] },
  { h: 1, t: 'Proposal emailed to Dr. Mehrabian', ids: ['res-email'] },
  { h: 1, t: 'Asked the finance professor about the internship', ids: ['c4'] },
  { h: 1, t: 'Autumn exams passed', fixed: 18 },
  { h: 2, t: 'Quant Phase 01 finished: pandas, SQL, clean code', ph: '01' },
  { h: 2, t: 'SCF: first report read by one real reader', ids: ['scf7'] },
  { h: 2, t: 'Research: toy model run and proposal fixed after the meeting', ids: ['res-revise'] },
  { h: 2, t: 'Six-month review and a new plan', fixed: 26 },
  { h: 3, t: 'AI course Term 1 finished: a small language model built', ids: ['ai12'] },
  { h: 3, t: 'Quant CV gate: Project 3 shipped. Write to Sajad', ids: ['p4proj'] },
];

export const HORIZON: Record<1 | 2 | 3, [string, string]> = {
  1: ['This term', 'To the end of the autumn exams'],
  2: ['Six months', 'To 2 April 2027'],
  3: ['One year', 'To October 2027'],
};

export const OVERLAPS: [string, string][] = [
  ['Corporate Finance class', 'The finance professor sees your level. It also covers the money basics of quant Phase 04.'],
  ['Ground zero (quant)', 'This is the market knowledge the finance professor looks for. It is also steps 1 and 2 of the research reading path.'],
  ['Principles of Simulation class', 'Random numbers and simulation come back in quant Phases 03 and 05.'],
  ['SCF project', 'A real project on market data with a real reader. It is your third public project.'],
  ['Research proposal', "Portfolio optimisation is quant Phase 02 and Phase 04 work. A paper also helps the master's applications."],
  ['AI course weeks 2 and 3', 'The same maths and machine-learning basics as quant Phase 02 and the task "Machine learning from zero".'],
  ['Production Planning and Inventory classes', 'Linear programming is the method behind the research topic.'],
];
