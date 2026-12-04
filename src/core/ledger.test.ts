import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  currentLedgerHour,
  DAY_ROLLOVER_HOUR,
  dowOf,
  fh,
  fmtRange,
  isValidDayString,
  jalali,
  ledgerDayFromEpoch,
  today,
  toLedgerDay,
  weekNo,
  weekStart,
  weekStartOf,
} from './dates';
import { fmParseAny, exportSessionsCSV } from './focusmeter';
import {
  BASE_DONE,
  BASE_PRIOR,
  BASE_WEEKLY,
  CLASSES,
  DEFAULT_MASTER_SLICES,
  DEFAULT_MASTER_WEEK_PLANS,
  MILES,
  QUEUE,
  START,
  TASKS,
  TR,
  UNI_DELIVERABLES,
} from './programData';
import {
  buildMasterPlanGoogleTasks,
  formatMasterPlanGoogleTaskPayload,
  planGoogleTasksSync,
} from './masterPlanSync';
import {
  budgetOf,
  computeManualStartMs,
  createSeedSessions,
  createSessionFromInput,
  dayTargetOf,
  getBaselineSchedule,
  makeSchedule,
  milestoneStatus,
  parseManualDurationMinutes,
  queryRange,
  reindexSessions,
  relaxSecInRange,
  resolveTask,
  uniPlanOf,
} from './scheduler';
import { computeGamification, computeLocalRecommendations } from './gamification';
import {
  buildGeminiContextSnapshot,
  buildWeekDayBoard,
  findPinnedDayForTask,
  moveTaskToDay,
  planCrossWeekTaskMove,
} from './weekBoard';
import {
  buildLedgerChatContext,
  formatChatBlocks,
  MAX_CHAT_TURNS,
  sanitizeChatHistory,
} from './geminiChat';
import {
  buildSamplePlanJson,
  normalizeImportTrack,
  parseGeminiPlanText,
  toGoogleTaskDueIso,
} from './planImport';
import {
  buildDailyDeepWorkPlan,
  computeLanguageRoutineStreak,
  computeOnePercentTarget,
  DAILY_LANGUAGE_HABITS,
  formatHoursMinutes,
  languageRoutineCompletion,
} from './dailyRoutine';

test('date math and Saturday-start Week 1 alignment (START = 2026-11-28)', () => {
  assert.equal(START, '2026-11-28');
  assert.equal(dowOf(START), 6); // Saturday 2026-11-28
  assert.equal(weekNo(START), 1);
  assert.equal(weekNo('2026-12-03'), 1); // Today Thu Dec 3 is Week 1!
  assert.equal(weekNo('2026-12-04'), 1); // Friday end of Week 1
  assert.equal(weekNo('2026-12-05'), 2); // Saturday start of Week 2
  assert.equal(weekStart(2), '2026-12-05');
  assert.equal(weekStartOf('2026-12-03'), START);
  assert.equal(fmtRange('2026-11-28', '2026-12-04'), '28 Nov to 4 Dec');
  assert.equal(fmtRange('2026-12-05', '2026-12-11'), '5 to 11 Dec');
  assert.equal(fh(1.5), '1.5h');
  assert.equal(fh(0.5), '30m');
  assert.equal(fh(0), '0');
});

test('Jalali calendar conversion matches Nowruz and Azar/Dey cutoff dates', () => {
  assert.deepEqual(jalali('2027-03-21'), [1406, 1, 1]); // 1 Farvardin 1406
  assert.deepEqual(jalali('2026-12-03'), [1405, 9, 12]); // 12 Azar 1405
  assert.deepEqual(jalali('2026-12-21'), [1405, 9, 30]); // 30 Azar 1405 (End of Azar)
  assert.deepEqual(jalali('2026-12-22'), [1405, 10, 1]); // 1 Dey 1405 (Start of Dey)
});

test('Focusmeter CSV and JSON parser handles sessions, blocks, and unfinished skips', () => {
  const csv = [
    'Name: sessions',
    'id,startTime,endTime,totalPausedTime,type,tags,completed,stopped,duration,notes',
    '1,2026-12-03T14:00:00+03:30,2026-12-03T15:00:00+03:30,300,work,"quant,focus",Y,N,3600,"Chapter 6, part 1"',
    '2,1970-01-01T00:00:00Z,1970-01-01T00:00:00Z,0,work,quant,N,Y,1500,unfinished',
    'Name: timeblocks',
    'sessionId,startTime,duration',
    '1,2026-12-03T14:00:00+03:30,1800',
    '1,2026-12-03T14:35:00+03:30,1500',
  ].join('\n');

  const res = fmParseAny(csv);
  assert.equal(res.skipped, 1);
  assert.equal(res.sessions.length, 1);
  assert.equal(res.sessions[0].focus, 3300);
  assert.equal(res.sessions[0].tag, 'quant');
  assert.equal(res.sessions[0].note, 'Chapter 6, part 1');
  assert.equal(res.sessions[0].month, '2026-12');

  const jsonRes = fmParseAny(
    JSON.stringify({
      sessions: [
        {
          id: 'j1',
          startTime: '2026-12-04T10:00:00Z',
          endTime: '2026-12-04T10:50:00Z',
          type: 'work',
          tags: ['scf'],
          completed: true,
          duration: 3000,
          notes: 'Arbitrage model notes',
        },
      ],
    }),
  );
  assert.equal(jsonRes.sessions.length, 1);
  assert.equal(jsonRes.sessions[0].focus, 3000);
  assert.equal(jsonRes.sessions[0].done, true);
});

test('budget scaling, day targets, and university course splits', () => {
  // Week 2 Crunch (Sat Dec 5 – Fri Dec 11)
  const b2 = budgetOf(2, { weekly: BASE_WEEKLY, tagMap: {} }, {});
  assert.equal(b2.quant, 12);
  assert.equal(b2.uni, 24);
  assert.equal(b2.res, 10.5);
  assert.equal(b2.ai, 5.5);

  // Scaling weekly target up from 34 -> 68 doubles period allocations
  const scaled = budgetOf(3, { weekly: 68, tagMap: {} }, {});
  assert.equal(scaled.quant, 32); // 16 * 68/34 = 32

  const customBudgets = {
    [START]: { quant: 10, uni: 3, scf: 2, res: 2, ai: 0, career: 1 },
  };
  assert.equal(budgetOf(1, { weekly: BASE_WEEKLY, tagMap: {} }, customBudgets).quant, 10);

  const sunTarget = dayTargetOf('2026-12-06', { weekly: BASE_WEEKLY, tagMap: {} }, {});
  assert.ok((sunTarget.quant || 0) > 0);

  const uniW2 = uniPlanOf(2, { weekly: BASE_WEEKLY, tagMap: {} }, {});
  assert.ok(uniW2.some((u) => u.id === 'uni-cf' && u.h > 0));
});

test('clean Week 1 start, Freund whole book finishes by End of Azar (Week 4), and all milestones hit target', () => {
  // Nothing pre-checked as done behind the user's back
  assert.equal(BASE_DONE.length, 0);

  const baseline = getBaselineSchedule();
  const emptyDone: Record<string, number> = {};

  // Freund Statistics Ch. 6–16 + Prof Notes + Mock: all active (none optional) and finish by Week 4 (Mon Dec 21 / 30 Azar)
  const freundTasks = Object.values(TASKS).filter((t) => t.ph === 'FR');
  assert.equal(freundTasks.length, 14, 'Expected Ch. 6a, 6b, 7..16, Prof Notes, and Mock');
  assert.ok(freundTasks.every((t) => !t.opt), 'No Freund chapter should be hidden as optional');
  const frMilestone = MILES.find((m) => m.ph === 'FR')!;
  const frProj = milestoneStatus(frMilestone, baseline, emptyDone);
  assert.ok(frProj.w && frProj.w <= 4, `Expected Freund whole book <= Week 4 (Dec 21), got Week ${frProj.w}`);

  // Marking all Freund tasks done flips milestone to done
  const allFrDone = Object.fromEntries(freundTasks.map((t) => [t.id, 1]));
  assert.equal(milestoneStatus(frMilestone, baseline, allFrDone).done, true);

  // Research: 24 granular tasks; Proposal finishes Week 2 (Dec 10); Full Paper finishes Week 10 (Feb 3 = 2 months)
  assert.equal(QUEUE.res.length, 24, 'Expected 24 granular Research tasks');
  const propProj = milestoneStatus(MILES.find((m) => m.ids?.includes('res-p1-submit'))!, baseline, emptyDone);
  assert.equal(propProj.w, 2, `Expected Research Proposal in Week 2, got ${propProj.w}`);
  const paperProj = milestoneStatus(MILES.find((m) => m.ids?.includes('res-p2-final'))!, baseline, emptyDone);
  assert.ok(paperProj.w && paperProj.w <= 10, `Expected 2-Month Research Paper <= Week 10 (Feb 3), got Week ${paperProj.w}`);

  // IELTS 7.0+ in 6–7 months (Weeks 29–31 = Jun–Jul 2027)
  const ieltsProj = milestoneStatus(MILES.find((m) => m.ids?.includes('ielts-exam'))!, baseline, emptyDone);
  assert.ok(ieltsProj.w && ieltsProj.w >= 28 && ieltsProj.w <= 31, `Expected IELTS 7.0+ in Weeks 28–31, got Week ${ieltsProj.w}`);

  // German Zero-to-B2 in 8 months (Week 36 = early Aug 2027)
  const gerProj = milestoneStatus(MILES.find((m) => m.ids?.includes('ger-b2-b'))!, baseline, emptyDone);
  assert.ok(gerProj.w && gerProj.w <= 36, `Expected German Zero-to-B2 <= Week 36 (Aug 2027), got Week ${gerProj.w}`);

  // Increasing weekly hours accelerates Quant Phase 2 completion
  const emptyIdx = reindexSessions({}, {});
  const fastSched = makeSchedule({
    fromW: 1,
    done: emptyDone,
    prior: BASE_PRIOR,
    idx: emptyIdx,
    settings: { weekly: 51, tagMap: {} },
    budgets: {},
    custom: [],
    live: true,
  });
  const qr2 = MILES.find((m) => m.ph === 'QR2')!;
  const slowW = milestoneStatus(qr2, baseline, emptyDone).w!;
  const fastW = milestoneStatus(qr2, fastSched, emptyDone).w!;
  assert.ok(fastW < slowW, `Expected 51h/wk (${fastW}) < 34h/wk (${slowW})`);
});

test('University exact estimates, missing Inventory Project, Industrial Design 2h/day & Production Planning times', () => {
  // Production Planning: Sunday (0) & Tuesday (2), 07:30–09:00
  const ppClasses = CLASSES.filter((c) => c.n === 'Production Planning');
  assert.equal(ppClasses.length, 2);
  assert.deepEqual(
    ppClasses.map((c) => [c.d, c.s, c.e]),
    [
      [0, '07:30', '09:00'],
      [2, '07:30', '09:00'],
    ],
  );

  // Inventory HW = exact 3h total
  const invHwHours = UNI_DELIVERABLES.filter((d) => d.id.startsWith('u-inv-hw')).reduce((s, d) => s + d.h, 0);
  assert.equal(invHwHours, 3);

  // Inventory Project = exact 5h total
  const invProjHours = UNI_DELIVERABLES.filter((d) => d.id.startsWith('u-inv-proj')).reduce((s, d) => s + d.h, 0);
  assert.equal(invProjHours, 5);

  // 3 Unfinished Simulation Projects = exact 3h total
  const simHours = ['u-sim1', 'u-sim2', 'u-sim3'].reduce((s, id) => s + TASKS[id].h, 0);
  assert.equal(simHours, 3);

  // Industrial Design daily blocks = 2h/day
  const indDaily = UNI_DELIVERABLES.filter((d) => /^u-ind-d\d$/.test(d.id));
  assert.equal(indDaily.length, 8);
  assert.ok(indDaily.every((d) => d.h === 2));

  // Financial Management Project & Quiz tasks exist
  assert.ok(TASKS['u-fm-proj1'] && TASKS['u-fm-proj2'] && TASKS['u-fm-proj3']);
  assert.ok(TASKS['u-fm-q1'] && TASKS['u-fm-q2']);
});

test('cross-week task slicing schedules explicit slices into target weeks', () => {
  const emptyIdx = reindexSessions({}, {});
  const customTask = {
    id: 'xslice1',
    t: 'Sliced Quant Project',
    h: 4,
    track: 'quant' as const,
    grp: 'Yours',
    custom: true,
  };
  const sched = makeSchedule({
    fromW: 1,
    done: {},
    prior: BASE_PRIOR,
    idx: emptyIdx,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [customTask],
    taskSlices: {
      xslice1: { 2: 1.5, 4: 2.5 },
    },
    live: true,
  });

  const w2Entry = (sched.plan[2]?.quant || []).find((x) => x.id === 'xslice1');
  const w4Entry = (sched.plan[4]?.quant || []).find((x) => x.id === 'xslice1');
  assert.ok(w2Entry, 'Expected slice in week 2');
  assert.equal(w2Entry.h, 1.5);
  assert.equal(w2Entry.sliced, true);
  assert.ok(w4Entry, 'Expected slice in week 4');
  assert.equal(w4Entry.h, 2.5);
  assert.equal(w4Entry.sliced, true);
  assert.equal(sched.first['xslice1'], 2);
  assert.equal(sched.fin['xslice1'], 4);
});

test('session indexing separates relaxing breaks from net focus hours and exports CSV cleanly', () => {
  const seeds = createSeedSessions('2026-12-03');
  const idx = reindexSessions(seeds, {});
  assert.equal(idx.n, 1); // 1 focus session (relax session excluded from study count)
  assert.equal(idx.relaxCount, 1);
  assert.equal(idx.relaxTotalSec, 10 * 60);

  const r = queryRange(idx, '2026-12-03', '2026-12-04');
  assert.equal(r.tot, 50 * 60);
  assert.equal(r.active, 1);

  const relaxInWeek = relaxSecInRange(idx, '2026-12-03', '2026-12-04');
  assert.equal(relaxInWeek, 10 * 60);

  const csv = exportSessionsCSV(idx, (id) => resolveTask(id, []));
  assert.ok(csv.startsWith('date,start,minutes,track,task_id,task,note,source,tag\n'));
  assert.equal(csv.split('\n').length, 3); // header + 1 focus + 1 relax
});

test('gamification computes XP, levels, streaks, and badges deterministically', () => {
  const seeds = createSeedSessions('2026-12-03');
  const idx = reindexSessions(seeds, {});
  const summary = computeGamification({
    idx,
    doneMap: { a: 1, b: 1, c: 1 },
    taskSlices: { t1: { 1: 1.5, 2: 1.5 } },
    refDay: '2026-12-03',
  });

  assert.ok(summary.xp > 0);
  assert.ok(summary.level >= 1);
  assert.ok(summary.streakDays >= 1);
  assert.equal(summary.pomodorosTotal, 1);
  assert.equal(summary.relaxBreaksToday, 1);
  assert.ok(summary.badges.find((b) => b.id === 'first-pomo')?.unlocked);
  assert.ok(summary.badges.find((b) => b.id === 'balanced-mind')?.unlocked);
  assert.ok(summary.badges.find((b) => b.id === 'cross-week')?.unlocked);
});

test('local time-of-day recommendations return top tasks and suggest relax after heavy focus', () => {
  const heavyFocus = createSessionFromInput({
    startMs: new Date('2026-12-03T10:00:00Z').getTime(),
    minutes: 55,
    track: 'quant',
    task: '',
    note: 'Deep block',
    src: 'pomodoro',
    type: 'work',
  });
  const idx = reindexSessions({ [heavyFocus.key]: heavyFocus }, {});
  const sched = makeSchedule({
    fromW: 1,
    done: {},
    prior: BASE_PRIOR,
    idx,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    live: true,
  });

  const recs = computeLocalRecommendations({
    day: '2026-12-03',
    hourNow: 11.2,
    idx,
    schedule: sched,
    doneMap: {},
    priorMap: BASE_PRIOR,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
  });

  assert.ok(recs.recommendations.length >= 1 && recs.recommendations.length <= 3);
  assert.equal(recs.suggestRelax, true);
  assert.ok(recs.windowSummary.length > 0);
});

test('Week Controller board builds 7 Saturday-to-Friday columns and respects task moves', () => {
  const emptyIdx = reindexSessions({}, {});
  const sched = makeSchedule({
    fromW: 1,
    done: {},
    prior: BASE_PRIOR,
    idx: emptyIdx,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    live: true,
  });

  const board = buildWeekDayBoard({
    week: 1,
    schedule: sched,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    doneMap: {},
    idx: emptyIdx,
    refToday: START,
  });

  assert.equal(board.length, 7);
  assert.equal(board[0].dow, 'Sat');
  assert.equal(board[6].dow, 'Fri');
  assert.equal(board[0].isToday, true);

  const allTasks = board.flatMap((c) => c.tasks);
  assert.ok(allTasks.length >= 2, 'Expected multiple tasks scheduled in week 1');

  const firstTask = allTasks[0];
  const validDays = board.map((c) => c.day);
  const friday = validDays[6];

  const ignored = moveTaskToDay({}, firstTask.id, '2099-01-01', validDays);
  assert.equal(ignored[firstTask.id], undefined);

  const movedOverrides = moveTaskToDay({}, firstTask.id, friday, validDays);
  assert.equal(movedOverrides[firstTask.id], friday);

  const updatedBoard = buildWeekDayBoard({
    week: 1,
    schedule: sched,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    doneMap: {},
    idx: emptyIdx,
    overrides: movedOverrides,
    refToday: START,
  });

  const placedOnFri = updatedBoard[6].tasks.find((t) => t.id === firstTask.id);
  assert.ok(placedOnFri, 'Moved task should appear in Friday column');
  assert.equal(placedOnFri.moved, true);
  assert.ok(updatedBoard[6].plannedTaskHours >= firstTask.hours);
});

test('Week Controller today placement boosts task to #1 in Focus recommendations and exports Gemini briefing', () => {
  const emptyIdx = reindexSessions({}, {});
  const sched = makeSchedule({
    fromW: 1,
    done: {},
    prior: BASE_PRIOR,
    idx: emptyIdx,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    taskSlices: DEFAULT_MASTER_SLICES,
    live: true,
  });

  const w1Tasks = [
    ...(sched.plan[1]?.res || []),
    ...(sched.plan[1]?.scf || []),
    ...(sched.plan[1]?.quant || []),
  ];
  assert.ok(w1Tasks.length >= 1, 'Expected scheduled tasks in week 1');
  const pinnedTask = w1Tasks[0];
  const targetDay = '2026-12-03';

  const recs = computeLocalRecommendations({
    day: targetDay,
    hourNow: 10,
    idx: emptyIdx,
    schedule: sched,
    doneMap: {},
    priorMap: BASE_PRIOR,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    weekDayAssignments: { [pinnedTask.id]: targetDay },
  });

  assert.equal(recs.recommendations[0].taskId, pinnedTask.id);
  assert.ok(recs.recommendations[0].reason.includes('Week Controller'));

  const gam = computeGamification({
    idx: emptyIdx,
    doneMap: {},
    taskSlices: {},
    refDay: targetDay,
  });

  const briefing = buildGeminiContextSnapshot({
    week: 1,
    schedule: sched,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    doneMap: {},
    idx: emptyIdx,
    gamification: gam,
    overrides: { [pinnedTask.id]: targetDay },
  });

  assert.ok(briefing.includes('# Program Ledger — Week 1 Briefing'));
  assert.ok(briefing.includes('## Week Controller (Day-by-Day Plan)'));
  assert.ok(briefing.includes('## Track Pace'));
  assert.ok(briefing.includes('moved'));
});

test('manual focus duration validation and start-time epoch computation', () => {
  assert.deepEqual(parseManualDurationMinutes('1', '30'), { totalMinutes: 90, error: null });
  assert.deepEqual(parseManualDurationMinutes('', '45'), { totalMinutes: 45, error: null });
  assert.deepEqual(parseManualDurationMinutes('2', ''), { totalMinutes: 120, error: null });

  assert.ok(parseManualDurationMinutes('', '').error !== null);
  assert.ok(parseManualDurationMinutes('0', '0').error !== null);
  assert.ok(parseManualDurationMinutes('11', '0').error !== null);

  const explicitMs = computeManualStartMs({
    day: '2026-12-03',
    startTimeHHMM: '14:30',
    totalMinutes: 50,
    refToday: '2026-12-03',
  });
  const dt = new Date(explicitMs);
  assert.equal(dt.getHours(), 14);
  assert.equal(dt.getMinutes(), 30);

  const nowMs = new Date(2026, 11, 3, 16, 0, 0).getTime();
  const autoTodayMs = computeManualStartMs({
    day: '2026-12-03',
    totalMinutes: 50,
    refToday: '2026-12-03',
    nowMs,
  });
  assert.equal(autoTodayMs, nowMs - 50 * 60000);
});

test('Gemini chat helpers sanitize history, format safe blocks, and summarize ledger context', () => {
  const sanitized = sanitizeChatHistory([
    { role: 'system', text: 'ignored' },
    { role: 'user', text: '   ' },
    { role: 'user', text: '  Explain AI  ' },
    { role: 'model', text: 'AI learns patterns from data.' },
  ]);
  assert.deepEqual(sanitized, [
    { role: 'user', text: 'Explain AI' },
    { role: 'model', text: 'AI learns patterns from data.' },
  ]);

  const longTurns = Array.from({ length: MAX_CHAT_TURNS + 5 }, (_, i) => ({
    role: i % 2 === 0 ? 'user' : 'model',
    text: `msg-${i}`,
  }));
  const trimmed = sanitizeChatHistory(longTurns);
  assert.equal(trimmed.length, MAX_CHAT_TURNS);
  assert.equal(trimmed[0].text, 'msg-5');

  const blocks = formatChatBlocks('Intro line.\n\n- First bullet\n- Second bullet\n\nClosing.');
  assert.deepEqual(blocks, [
    { kind: 'paragraph', text: 'Intro line.' },
    { kind: 'list', items: ['First bullet', 'Second bullet'] },
    { kind: 'paragraph', text: 'Closing.' },
  ]);

  const emptyIdx = reindexSessions({}, {});
  const sched = makeSchedule({
    fromW: 1,
    done: {},
    prior: BASE_PRIOR,
    idx: emptyIdx,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    live: true,
  });
  const gam = computeGamification({
    idx: emptyIdx,
    doneMap: {},
    taskSlices: {},
    refDay: '2026-12-03',
  });
  const ctx = buildLedgerChatContext({
    weekNumber: 1,
    idx: emptyIdx,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    doneMap: {},
    gamification: gam,
    schedule: sched,
  });
  assert.ok(ctx.includes('Week 1'));
  assert.ok(ctx.includes('Tracks this week:'));
});

test('Gemini plan digester parses fenced JSON, CSV, and Markdown checklists with duplicate checks', () => {
  const fencedJson = [
    'Sure! Here is your study plan for the next two weeks:',
    '```json',
    buildSamplePlanJson(1),
    '```',
  ].join('\n');

  const jsonRes = parseGeminiPlanText(fencedJson, {
    existingTitles: ['Draft 1-page Supply Chain Finance case outline'],
  });
  assert.equal(jsonRes.error, null);
  assert.equal(jsonRes.format, 'json');
  assert.equal(jsonRes.tasks.length, 2);
  assert.equal(jsonRes.tasks[0].track, 'quant');
  assert.equal(jsonRes.tasks[1].isDuplicate, true);

  const csv = [
    'track,title,hours,slices,day,notes',
    'Research,"Read paper, annotate notes",2,"W1:1;W2:1",2026-12-06,"Focus on gap"',
    'Career,Update Iran Finance CV,1.5,W2:1.5,,Keep to 1 page',
  ].join('\n');
  const csvRes = parseGeminiPlanText(csv);
  assert.equal(csvRes.error, null);
  assert.equal(csvRes.format, 'csv');
  assert.equal(csvRes.tasks.length, 2);
  assert.equal(csvRes.tasks[0].track, 'res');

  const md = [
    '## Plan C',
    '- [ ] Model Iran-China arbitrage spread (2h, W2)',
    '- [ ] [Languages] Review IELTS mistakes Word doc (90m, 2026-12-08)',
  ].join('\n');
  const mdRes = parseGeminiPlanText(md);
  assert.equal(mdRes.error, null);
  assert.equal(mdRes.format, 'markdown');
  assert.equal(mdRes.tasks.length, 2);
  assert.equal(mdRes.tasks[0].track, 'scf');
  assert.equal(mdRes.tasks[1].track, 'ai');

  assert.ok(parseGeminiPlanText('').error !== null);
  assert.equal(normalizeImportTrack('IELTS Speaking'), 'ai');
  assert.equal(normalizeImportTrack('German B2'), 'ai');
  assert.equal(toGoogleTaskDueIso('2026-12-08'), '2026-12-08T00:00:00.000Z');
  assert.equal(toGoogleTaskDueIso('bad-date'), undefined);
});

test('Revised Master Plan Google Tasks sync, end-of-Azar Freund due dates, and Week 1–2 pinned boards', () => {
  assert.equal(TR.ai.name, 'Languages');
  assert.equal(BASE_WEEKLY, 34);

  const allTasks = buildMasterPlanGoogleTasks();
  assert.ok(allTasks.length >= 80, `Expected full granular Master Plan task set, got ${allTasks.length}`);

  // Every Freund Google Task is due on or before Mon Dec 21, 2026 (30 Azar / before 1 Dey)
  const freundGoogleTasks = allTasks.filter((t) => t.title.includes('Freund') || t.title.includes('Professor Statistics Notes'));
  assert.ok(freundGoogleTasks.length >= 13, 'Expected all Freund chapters + Prof Notes in Google Tasks');
  assert.ok(
    freundGoogleTasks.every((t) => t.dueDay <= '2026-12-21'),
    'Every Freund task must finish on or before Mon Dec 21 (end of Azar)',
  );

  // All 24 granular Research tasks exist in Google Tasks
  const researchGoogleTasks = allTasks.filter((t) => t.track === 'res');
  assert.equal(researchGoogleTasks.length, 24, 'Expected all 24 granular Research tasks in Google Tasks');

  // Key deadlines & missing Inventory Project exist in Google Tasks
  assert.ok(allTasks.some((t) => t.dueDay === '2026-12-08' && t.title.includes('SUBMIT Inventory Management HW')));
  assert.ok(allTasks.some((t) => t.dueDay === '2026-12-09' && t.title.includes('SUBMIT All 3 Simulation Projects')));
  assert.ok(allTasks.some((t) => t.dueDay === '2026-12-10' && t.title.includes('Research 9/24')));
  assert.ok(allTasks.some((t) => t.title.includes('Inventory Management Project 1/3')));
  assert.ok(allTasks.some((t) => t.title.includes('Inventory Management Project 3/3')));
  assert.ok(allTasks.some((t) => t.dueDay === '2027-08-03' && t.title.includes('German Zero-to-B2')));

  for (const t of allTasks) {
    const payload = formatMasterPlanGoogleTaskPayload(t);
    assert.ok(payload.dueIso && payload.dueIso.endsWith('T00:00:00.000Z'), `Invalid dueIso for ${t.id}`);
    assert.ok(payload.notes.includes('Master Plan'));
  }

  // Deduplication skips matching titles
  const crunchTasks = allTasks.filter((t) => t.scope === 'crunch8d');
  const existing = [
    { title: `  ${crunchTasks[0].title.toLowerCase()}  ` },
    { title: crunchTasks[1].title },
  ];
  const plan = planGoogleTasksSync(crunchTasks, existing);
  assert.equal(plan.alreadySyncedCount, 2);
  assert.equal(plan.toCreate.length, crunchTasks.length - 2);

  // Pre-pinned Week 1 (Thu Dec 3 / Fri Dec 4) and Week 2 (Sat Dec 5 .. Thu Dec 10) boards
  const emptyIdx = reindexSessions({}, {});
  const sched = makeSchedule({
    fromW: 1,
    done: {},
    prior: BASE_PRIOR,
    idx: emptyIdx,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    taskSlices: DEFAULT_MASTER_SLICES,
    live: true,
  });

  const w1Board = buildWeekDayBoard({
    week: 1,
    schedule: sched,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    doneMap: {},
    idx: emptyIdx,
    overrides: DEFAULT_MASTER_WEEK_PLANS['2026-11-28'],
    refToday: '2026-12-04',
  });

  // CRITICAL: ZERO tasks on ALL 6 past days Sat Nov 28 – Thu Dec 3 in Week 1
  const pastCols = w1Board.filter((c) => c.day < '2026-12-04');
  assert.equal(pastCols.length, 6);
  for (const col of pastCols) {
    assert.equal(col.isPast, true);
    assert.equal(
      col.tasks.length,
      0,
      `Past day ${col.day} must have 0 tasks, found: ${col.tasks.map((t) => t.id).join(', ')}`,
    );
  }

  // Also verify rollover guard: even if an incomplete task is pinned to past Thu Dec 3, it rolls onto Fri Dec 4
  const rolledBoard = buildWeekDayBoard({
    week: 1,
    schedule: sched,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    doneMap: {},
    idx: emptyIdx,
    overrides: { ...DEFAULT_MASTER_WEEK_PLANS['2026-11-28'], 'u-sim1': '2026-12-03' },
    refToday: '2026-12-04',
  });
  assert.equal(rolledBoard.find((c) => c.day === '2026-12-03')!.tasks.length, 0);
  assert.ok(rolledBoard.find((c) => c.day === '2026-12-04')!.tasks.some((t) => t.id === 'u-sim1'));

  const friDec4 = w1Board.find((c) => c.day === '2026-12-04')!;
  assert.equal(friDec4.isToday, true);
  assert.equal(friDec4.isPast, false);
  assert.ok(friDec4.tasks.some((t) => t.id === 'res-p1-md'));
  assert.ok(friDec4.tasks.some((t) => t.id === 'u-sim1' && t.hours === 1));
  assert.ok(friDec4.tasks.some((t) => t.id === 'u-ind-d1' && t.hours === 2));
  assert.ok(friDec4.tasks.some((t) => t.id === 'planc-scope'));
  assert.ok(friDec4.tasks.some((t) => t.id === 'ielts-doc'));

  // Zero Google Tasks scheduled on past Thu Dec 3
  assert.ok(
    allTasks.every((gt) => gt.dueDay >= '2026-12-04'),
    'Every Master Plan Google Task must be due on or after Fri Dec 4',
  );

  const w2Board = buildWeekDayBoard({
    week: 2,
    schedule: sched,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    doneMap: {},
    idx: emptyIdx,
    overrides: DEFAULT_MASTER_WEEK_PLANS['2026-12-05'],
    refToday: '2026-12-05',
  });
  const thuDec10 = w2Board.find((c) => c.day === '2026-12-10')!;
  assert.ok(thuDec10.tasks.some((t) => t.id === 'u-inv-proj1'));
  assert.ok(thuDec10.tasks.some((t) => t.id === 'res-p1-submit'));
  assert.ok(thuDec10.tasks.some((t) => t.id === 'car-audit1'));

  // Every single active day Fri Dec 4 – Fri Dec 11 has a daily Language Fluency Routine task
  const activeEightDays = [
    '2026-12-04',
    '2026-12-05',
    '2026-12-06',
    '2026-12-07',
    '2026-12-08',
    '2026-12-09',
    '2026-12-10',
    '2026-12-11',
  ];
  const combinedCols = [...w1Board, ...w2Board];
  for (const d of activeEightDays) {
    const col = combinedCols.find((c) => c.day === d)!;
    assert.ok(
      col.tasks.some((t) => t.track === 'ai'),
      `Expected daily Language routine task on ${d}`,
    );
    assert.ok(
      allTasks.some((gt) => gt.dueDay === d && gt.track === 'ai'),
      `Expected daily Language Google Task on ${d}`,
    );
  }
});

test('1% better every day compounding study target math and ceiling', () => {
  const day1 = computeOnePercentTarget({ day: '2026-12-04', baseHours: 4 });
  assert.equal(day1.dayNumber, 1);
  assert.equal(day1.todayTargetHours, 4);
  assert.equal(day1.nextDayTargetHours, 4.04);
  assert.equal(day1.deltaToTomorrowMin, 2);
  assert.equal(formatHoursMinutes(4.04), '4h 02m');

  const day2 = computeOnePercentTarget({ day: '2026-12-05', baseHours: 4 });
  assert.equal(day2.dayNumber, 2);
  assert.equal(day2.todayTargetHours, 4.04);
  assert.equal(day2.deltaFromYesterdayMin, 2);

  const day31 = computeOnePercentTarget({ day: '2027-01-03', baseHours: 4 });
  assert.equal(day31.dayNumber, 31);
  assert.equal(day31.todayTargetHours, 5.39); // 4 * 1.01^30 = 5.3914

  const capped = computeOnePercentTarget({ day: '2027-11-01', baseHours: 5, maxHours: 9.5 });
  assert.equal(capped.todayTargetHours, 9.5);
  assert.equal(capped.capped, true);
});

test('class-aware Deep Work planner avoids every class interval and matches day tasks', () => {
  const hhmmToMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));

  // Class-free Thursday Dec 3
  const thuPlan = buildDailyDeepWorkPlan({
    day: '2026-12-03',
    tasksForDay: [
      { id: 'res-p1-md', title: '[P0] Research 1/24', track: 'res', hours: 1.5, done: false },
      { id: 'u-ind-d1', title: '[P1] Industrial Design Project', track: 'uni', hours: 2, done: false },
      { id: 'ielts-doc', title: '[Routine] Daily Lang', track: 'ai', hours: 1, done: false },
    ],
    targetHours: 5,
    hourNow: 9,
    isToday: true,
  });
  assert.equal(thuPlan.dayType, 'class-free');
  assert.ok(thuPlan.blocks.length >= 3);
  assert.ok(thuPlan.blocks.some((b) => b.taskId === 'res-p1-md'));

  // Heavy campus Tuesday Dec 8 (07:30-09:00, 10:00-11:30, 13:30-15:00)
  const tuePlan = buildDailyDeepWorkPlan({
    day: '2026-12-08',
    tasksForDay: [
      { id: 'res-p1-audit', title: '[P0] Research 8/24', track: 'res', hours: 1.5, done: false },
      { id: 'u-inv-mt2', title: '[P0] Inventory Midterm Prep 2/3', track: 'uni', hours: 2, done: false },
      { id: 'lang-d6', title: '[Routine] Daily Lang', track: 'ai', hours: 0.75, done: false },
    ],
    targetHours: 4.2,
  });
  assert.equal(tuePlan.classes.length, 3);
  assert.equal(tuePlan.dayType, 'heavy-class');
  assert.ok(tuePlan.blocks.length >= 2);
  for (const block of tuePlan.blocks) {
    for (const c of tuePlan.classes) {
      const cStart = hhmmToMin(c.s);
      const cEnd = hhmmToMin(c.e);
      const overlaps = block.startMin < cEnd && block.endMin > cStart;
      assert.equal(overlaps, false, `Deep work ${block.start}-${block.end} overlaps class ${c.s}-${c.e}`);
    }
  }
});

test('daily Language Fluency Routine completion and streak calculation', () => {
  assert.equal(DAILY_LANGUAGE_HABITS.length, 4);
  const partial = languageRoutineCompletion(['ielts-speaking', 'german-core']);
  assert.equal(partial.doneCount, 2);
  assert.equal(partial.doneMinutes, 35);
  assert.equal(partial.fluencyFloorMet, true);

  const streak = computeLanguageRoutineStreak(
    {
      '2026-12-01': ['ielts-speaking', 'german-core'],
      '2026-12-02': ['ielts-speaking', 'ielts-writing', 'german-core'],
      '2026-12-03': ['ielts-speaking', 'lang-immersion'],
    },
    '2026-12-03',
  );
  assert.equal(streak, 3);

  // If today is still in progress (0 done), yesterday's unbroken streak is preserved
  const preservedStreak = computeLanguageRoutineStreak(
    {
      '2026-12-01': ['ielts-speaking', 'german-core'],
      '2026-12-02': ['ielts-speaking', 'german-core'],
      '2026-12-03': [],
    },
    '2026-12-03',
  );
  assert.equal(preservedStreak, 2);
});

test('03:00 AM study-day rollover keeps 00:00–02:59 on the previous study day', () => {
  assert.equal(DAY_ROLLOVER_HOUR, 3);

  const late2359 = new Date(2026, 11, 4, 23, 59, 0);
  const midnight0000 = new Date(2026, 11, 5, 0, 0, 0);
  const late0259 = new Date(2026, 11, 5, 2, 59, 0);
  const morning0300 = new Date(2026, 11, 5, 3, 0, 0);

  assert.equal(toLedgerDay(late2359), '2026-12-04');
  assert.equal(toLedgerDay(midnight0000), '2026-12-04');
  assert.equal(toLedgerDay(late0259), '2026-12-04');
  assert.equal(toLedgerDay(morning0300), '2026-12-05');

  assert.equal(today(late0259), '2026-12-04');
  assert.equal(today(morning0300), '2026-12-05');

  assert.equal(currentLedgerHour(new Date(2026, 11, 5, 0, 30, 0)), 24.5);
  assert.equal(currentLedgerHour(new Date(2026, 11, 5, 2, 45, 0)), 26.75);
  assert.equal(currentLedgerHour(new Date(2026, 11, 5, 3, 0, 0)), 3);

  // Epoch-based rollover with +03:30 Tehran offset (210 min)
  const tehran0130 = Math.floor(Date.parse('2026-12-05T01:30:00+03:30') / 1000);
  const tehran0305 = Math.floor(Date.parse('2026-12-05T03:05:00+03:30') / 1000);
  assert.equal(ledgerDayFromEpoch(tehran0130, 210), '2026-12-04');
  assert.equal(ledgerDayFromEpoch(tehran0305, 210), '2026-12-05');

  assert.equal(isValidDayString('2026-12-16'), true);
  assert.equal(isValidDayString('2026-02-31'), false);
  assert.equal(isValidDayString('not-a-date'), false);
});

test('late-night sessions and manual logs between 00:00 and 02:59 stay on prior study day and split at 03:00', () => {
  // 01:15 AM local UTC+0 on Dec 5 belongs to Dec 4 study day
  const start0115 = Math.floor(Date.parse('2026-12-05T01:15:00Z') / 1000);
  const lateSession = {
    key: 'late1',
    month: '2026-12',
    s: start0115,
    e: start0115 + 3000,
    tz: 0,
    type: 'work' as const,
    tag: 'quant',
    track: 'quant' as const,
    task: '',
    done: true,
    stop: false,
    target: 3000,
    paused: 0,
    focus: 3000,
    blocks: [[start0115, 3000] as [number, number]],
    note: 'Late night Freund problems',
    src: 'pomodoro' as const,
  };

  // 02:30 to 03:20 UTC+0 crosses the 03:00 AM rollover boundary: 30m on Dec 4, 20m on Dec 5
  const start0230 = Math.floor(Date.parse('2026-12-05T02:30:00Z') / 1000);
  const crossingSession = {
    ...lateSession,
    key: 'cross1',
    s: start0230,
    e: start0230 + 3000,
    blocks: [[start0230, 3000] as [number, number]],
  };

  const idx = reindexSessions({ late1: lateSession, cross1: crossingSession }, {});
  assert.equal(idx.byDay['2026-12-04']?.quant, 3000 + 1800);
  assert.equal(idx.byDay['2026-12-05']?.quant, 1200);
  assert.equal(idx.list['2026-12-04']?.length, 2);

  // Manual focus log at 01:30 on study day 2026-12-04 should land on 2026-12-05 01:30 local -> indexed under 2026-12-04
  const manualStartMs = computeManualStartMs({
    day: '2026-12-04',
    startTimeHHMM: '01:30',
    totalMinutes: 45,
    refToday: '2026-12-04',
  });
  const manualSess = createSessionFromInput({
    startMs: manualStartMs,
    minutes: 45,
    track: 'res',
    task: '',
    note: 'Late paper notes',
    src: 'typed',
    type: 'work',
  });
  const manualIdx = reindexSessions({ [manualSess.key]: manualSess }, {});
  assert.equal(manualIdx.byDay['2026-12-04']?.res, 45 * 60);
  assert.equal(manualIdx.byDay['2026-12-03']?.res, undefined);

  // Local recommendations recognize post-midnight hourNow >= 24 as late-night study day
  const sched = makeSchedule({
    fromW: 1,
    done: {},
    prior: BASE_PRIOR,
    idx: manualIdx,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    live: true,
  });
  const lateRecs = computeLocalRecommendations({
    day: '2026-12-04',
    hourNow: 25.5,
    idx: manualIdx,
    schedule: sched,
    doneMap: {},
    priorMap: BASE_PRIOR,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
  });
  assert.ok(lateRecs.windowSummary.includes('03:00 AM'));
});

test('cross-week task move supports any valid calendar date without ghosting across weeks', () => {
  const emptyIdx = reindexSessions({}, {});

  // 1. Invalid calendar date rejected cleanly
  const invalid = planCrossWeekTaskMove({
    taskId: 'u-sim1',
    sourceDay: '2026-12-04',
    targetDay: '2026-02-31',
    taskHours: 1,
    taskTrack: 'uni',
    weekPlans: DEFAULT_MASTER_WEEK_PLANS,
    taskSlices: DEFAULT_MASTER_SLICES,
  });
  assert.equal(invalid.changed, false);

  // 2. Move a uni task from Week 1 Friday Dec 4 to Week 3 Wednesday Dec 16
  const uniMove = planCrossWeekTaskMove({
    taskId: 'u-sim1',
    sourceDay: '2026-12-04',
    targetDay: '2026-12-16',
    taskHours: 1,
    taskTrack: 'uni',
    weekPlans: DEFAULT_MASTER_WEEK_PLANS,
    taskSlices: DEFAULT_MASTER_SLICES,
  });
  assert.equal(uniMove.changed, true);
  assert.equal(uniMove.isCrossWeek, true);
  assert.equal(uniMove.sourceWeek, 1);
  assert.equal(uniMove.targetWeek, 3);
  assert.equal(uniMove.updatedWeekPlans['2026-11-28']?.['u-sim1'], undefined);
  assert.equal(uniMove.updatedWeekPlans['2026-12-12']?.['u-sim1'], '2026-12-16');

  const mergedPlansAfterUni = {
    ...DEFAULT_MASTER_WEEK_PLANS,
    ...uniMove.updatedWeekPlans,
  };
  assert.equal(findPinnedDayForTask(mergedPlansAfterUni, 'u-sim1'), '2026-12-16');

  // 3. Move a queue-track task (res-p1-md) from Week 1 Friday Dec 4 to Week 2 Saturday Dec 5 (adjacent day across week edge)
  const queueMove = planCrossWeekTaskMove({
    taskId: 'res-p1-md',
    sourceDay: '2026-12-04',
    targetDay: '2026-12-05',
    taskHours: 1.5,
    taskTrack: 'res',
    weekPlans: mergedPlansAfterUni,
    taskSlices: DEFAULT_MASTER_SLICES,
  });
  assert.equal(queueMove.changed, true);
  assert.equal(queueMove.isCrossWeek, true);
  assert.equal(queueMove.sourceWeek, 1);
  assert.equal(queueMove.targetWeek, 2);
  assert.equal(queueMove.updatedWeekPlans['2026-11-28']?.['res-p1-md'], undefined);
  assert.equal(queueMove.updatedWeekPlans['2026-12-05']?.['res-p1-md'], '2026-12-05');
  assert.equal(queueMove.updatedTaskSlices?.[1], undefined);
  assert.equal(queueMove.updatedTaskSlices?.[2], 1.5);

  const nextWeekPlans = { ...mergedPlansAfterUni, ...queueMove.updatedWeekPlans };
  const nextSlices = { ...DEFAULT_MASTER_SLICES, 'res-p1-md': queueMove.updatedTaskSlices! };

  const sched = makeSchedule({
    fromW: 1,
    done: {},
    prior: BASE_PRIOR,
    idx: emptyIdx,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    taskSlices: nextSlices,
    live: true,
  });

  // Verify board rendering across W1, W2, W3 with allWeekPlans: zero ghosts!
  const w1Board = buildWeekDayBoard({
    week: 1,
    schedule: sched,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    doneMap: {},
    idx: emptyIdx,
    allWeekPlans: nextWeekPlans,
    refToday: '2026-12-04',
  });
  const w2Board = buildWeekDayBoard({
    week: 2,
    schedule: sched,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    doneMap: {},
    idx: emptyIdx,
    allWeekPlans: nextWeekPlans,
    refToday: '2026-12-04',
  });
  const w3Board = buildWeekDayBoard({
    week: 3,
    schedule: sched,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    doneMap: {},
    idx: emptyIdx,
    allWeekPlans: nextWeekPlans,
    refToday: '2026-12-04',
  });

  assert.equal(w1Board.flatMap((c) => c.tasks).some((t) => t.id === 'u-sim1'), false);
  assert.equal(w1Board.flatMap((c) => c.tasks).some((t) => t.id === 'res-p1-md'), false);
  assert.ok(w2Board.find((c) => c.day === '2026-12-05')!.tasks.some((t) => t.id === 'res-p1-md'));
  assert.ok(w3Board.find((c) => c.day === '2026-12-16')!.tasks.some((t) => t.id === 'u-sim1'));
});
