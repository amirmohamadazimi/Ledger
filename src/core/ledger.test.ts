import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, dowOf, fh, fmtRange, jalali, weekNo, weekStart, weekStartOf } from './dates';
import { fmParseAny, exportSessionsCSV } from './focusmeter';
import {
  BASE_DONE,
  BASE_PRIOR,
  BASE_WEEKLY,
  DEFAULT_MASTER_SLICES,
  DEFAULT_MASTER_WEEK_PLANS,
  MILES,
  START,
  TASKS,
  TR,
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
import { buildGeminiContextSnapshot, buildWeekDayBoard, moveTaskToDay } from './weekBoard';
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

test('date math and Saturday-start week alignment', () => {
  assert.equal(dowOf(START), 6); // Saturday 2026-10-03
  assert.equal(weekNo(START), 1);
  assert.equal(weekNo('2026-10-09'), 1); // Friday end of week 1
  assert.equal(weekNo('2026-10-10'), 2); // Saturday start of week 2
  assert.equal(weekStart(2), '2026-10-10');
  assert.equal(weekStartOf('2026-10-08'), START);
  assert.equal(fmtRange('2026-10-03', '2026-10-09'), '3 to 9 Oct');
  assert.equal(fmtRange('2026-10-31', '2026-11-06'), '31 Oct to 6 Nov');
  assert.equal(fh(1.5), '1.5h');
  assert.equal(fh(0.5), '30m');
  assert.equal(fh(0), '0');
});

test('Jalali calendar conversion matches Nowruz and Autumn start', () => {
  assert.deepEqual(jalali('2027-03-21'), [1406, 1, 1]); // 1 Farvardin 1406
  assert.deepEqual(jalali('2026-10-03'), [1405, 7, 11]); // 11 Mehr 1405
});

test('Focusmeter CSV and JSON parser handles sessions, blocks, and unfinished skips', () => {
  const csv = [
    'Name: sessions',
    'id,startTime,endTime,totalPausedTime,type,tags,completed,stopped,duration,notes',
    '1,2026-10-05T14:00:00+03:30,2026-10-05T15:00:00+03:30,300,work,"quant,focus",Y,N,3600,"Chapter 5, part 1"',
    '2,1970-01-01T00:00:00Z,1970-01-01T00:00:00Z,0,work,quant,N,Y,1500,unfinished',
    'Name: timeblocks',
    'sessionId,startTime,duration',
    '1,2026-10-05T14:00:00+03:30,1800',
    '1,2026-10-05T14:35:00+03:30,1500',
  ].join('\n');

  const res = fmParseAny(csv);
  assert.equal(res.skipped, 1);
  assert.equal(res.sessions.length, 1);
  assert.equal(res.sessions[0].focus, 3300);
  assert.equal(res.sessions[0].tag, 'quant');
  assert.equal(res.sessions[0].note, 'Chapter 5, part 1');
  assert.equal(res.sessions[0].month, '2026-10');

  const jsonRes = fmParseAny(
    JSON.stringify({
      sessions: [
        {
          id: 'j1',
          startTime: '2026-10-06T10:00:00Z',
          endTime: '2026-10-06T10:50:00Z',
          type: 'work',
          tags: ['scf'],
          completed: true,
          duration: 3000,
          notes: 'Buyer notes',
        },
      ],
    }),
  );
  assert.equal(jsonRes.sessions.length, 1);
  assert.equal(jsonRes.sessions[0].focus, 3000);
  assert.equal(jsonRes.sessions[0].done, true);
});

test('budget scaling, day targets, and university course splits', () => {
  // Week 9 is Azar Crunch (44.0 h/wk at BASE_WEEKLY = 34): quant 13.5, uni 16.5, scf 0.5, res 9.5, ai 3.5, career 0.5
  const b9 = budgetOf(9, { weekly: BASE_WEEKLY, tagMap: {} }, {});
  assert.equal(b9.quant, 13.5);
  assert.equal(b9.uni, 16.5);
  assert.equal(b9.res, 9.5);
  assert.equal(b9.ai, 3.5);

  // Scaling weekly target up from 34 -> 68 doubles period allocations
  const scaled = budgetOf(1, { weekly: 68, tagMap: {} }, {});
  assert.equal(scaled.quant, 20); // 10 * 68/34 = 20

  const customBudgets = {
    [START]: { quant: 10, uni: 3, scf: 2, res: 2, ai: 0, career: 1 },
  };
  assert.equal(budgetOf(1, { weekly: BASE_WEEKLY, tagMap: {} }, customBudgets).quant, 10);

  const sunTarget = dayTargetOf('2026-10-04', { weekly: BASE_WEEKLY, tagMap: {} }, {});
  assert.ok((sunTarget.quant || 0) > 0);

  const uniW9 = uniPlanOf(9, { weekly: BASE_WEEKLY, tagMap: {} }, {});
  assert.ok(uniW9.some((u) => u.id === 'uni-cf' && u.h === 4.5));
});

test('dynamic scheduler respects completed tasks, weekly budget, and milestone projections', () => {
  const baseline = getBaselineSchedule();
  const f1Milestone = MILES.find((m) => m.ph === 'F1')!;
  const baseDoneMap = Object.fromEntries(BASE_DONE.map((id) => [id, 1]));
  const baseF1 = milestoneStatus(f1Milestone, baseline, baseDoneMap);
  assert.ok(baseF1.w && baseF1.w >= 1);

  const allF1Done = { ...baseDoneMap };
  Object.values(TASKS)
    .filter((t) => t.ph === 'F1')
    .forEach((t) => {
      allF1Done[t.id] = 1;
    });
  const afterF1 = milestoneStatus(f1Milestone, baseline, allF1Done);
  assert.equal(afterF1.done, true);

  const emptyIdx = reindexSessions({}, {});
  const fastSched = makeSchedule({
    fromW: 1,
    done: baseDoneMap,
    prior: BASE_PRIOR,
    idx: emptyIdx,
    settings: { weekly: 51, tagMap: {} },
    budgets: {},
    custom: [],
    live: true,
  });
  const q3 = MILES.find((m) => m.ph === 'Q3')!;
  const slowW = milestoneStatus(q3, baseline, baseDoneMap).w!;
  const fastW = milestoneStatus(q3, fastSched, baseDoneMap).w!;
  assert.ok(fastW < slowW, `Expected 51h/wk (${fastW}) < 34h/wk (${slowW})`);
});

test('cross-week task slicing schedules explicit slices into target weeks', () => {
  const emptyIdx = reindexSessions({}, {});
  const baseDoneMap = Object.fromEntries(BASE_DONE.map((id) => [id, 1]));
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
    done: baseDoneMap,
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
  const seeds = createSeedSessions('2026-12-01');
  const idx = reindexSessions(seeds, {});
  assert.equal(idx.n, 5); // 5 study sessions (relax session excluded from study count)
  assert.equal(idx.relaxCount, 1);
  assert.equal(idx.relaxTotalSec, 10 * 60);

  const r = queryRange(idx, addDays('2026-12-01', -4), addDays('2026-12-01', 1));
  assert.equal(r.tot, (50 + 50 + 50 + 50 + 45) * 60);
  assert.ok(r.active >= 4);

  const relaxInWeek = relaxSecInRange(idx, addDays('2026-12-01', -4), addDays('2026-12-01', 1));
  assert.equal(relaxInWeek, 10 * 60);

  const csv = exportSessionsCSV(idx, (id) => resolveTask(id, []));
  assert.ok(csv.startsWith('date,start,minutes,track,task_id,task,note,source,tag\n'));
  assert.equal(csv.split('\n').length, 7); // header + 5 focus + 1 relax
});

test('gamification computes XP, levels, streaks, and badges deterministically', () => {
  const seeds = createSeedSessions('2026-12-01');
  const idx = reindexSessions(seeds, {});
  const summary = computeGamification({
    idx,
    doneMap: { a: 1, b: 1, c: 1 },
    taskSlices: { t1: { 1: 1.5, 2: 1.5 } },
    refDay: '2026-12-01',
  });

  assert.ok(summary.xp > 0);
  assert.ok(summary.level >= 1);
  assert.ok(summary.streakDays >= 1);
  assert.equal(summary.pomodorosTotal, 5); // 50m x 4 + 45m are all >= 45m
  assert.equal(summary.relaxBreaksToday, 1);
  assert.ok(summary.badges.find((b) => b.id === 'first-pomo')?.unlocked);
  assert.ok(summary.badges.find((b) => b.id === 'balanced-mind')?.unlocked);
  assert.ok(summary.badges.find((b) => b.id === 'cross-week')?.unlocked);
});

test('local time-of-day recommendations return top tasks and suggest relax after heavy focus', () => {
  const heavyFocus = createSessionFromInput({
    startMs: new Date('2026-12-01T10:00:00Z').getTime(),
    minutes: 55,
    track: 'quant',
    task: '',
    note: 'Deep block',
    src: 'pomodoro',
    type: 'work',
  });
  const idx = reindexSessions({ [heavyFocus.key]: heavyFocus }, {});
  const baseDoneMap = Object.fromEntries(BASE_DONE.map((id) => [id, 1]));
  const sched = makeSchedule({
    fromW: 9,
    done: baseDoneMap,
    prior: BASE_PRIOR,
    idx,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    live: true,
  });

  const recs = computeLocalRecommendations({
    day: '2026-12-01',
    hourNow: 11.2,
    idx,
    schedule: sched,
    doneMap: baseDoneMap,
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
  const baseDoneMap = Object.fromEntries(BASE_DONE.map((id) => [id, 1]));
  const sched = makeSchedule({
    fromW: 1,
    done: baseDoneMap,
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
    doneMap: baseDoneMap,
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

  // Moving to an invalid day outside the week is safely ignored
  const ignored = moveTaskToDay({}, firstTask.id, '2099-01-01', validDays);
  assert.equal(ignored[firstTask.id], undefined);

  // Moving to Friday places the task in Friday's column with moved=true
  const movedOverrides = moveTaskToDay({}, firstTask.id, friday, validDays);
  assert.equal(movedOverrides[firstTask.id], friday);

  const updatedBoard = buildWeekDayBoard({
    week: 1,
    schedule: sched,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    doneMap: baseDoneMap,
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
  const baseDoneMap = Object.fromEntries(BASE_DONE.map((id) => [id, 1]));
  const sched = makeSchedule({
    fromW: 9,
    done: baseDoneMap,
    prior: BASE_PRIOR,
    idx: emptyIdx,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    live: true,
  });

  const w9Tasks = [
    ...(sched.plan[9]?.career || []),
    ...(sched.plan[9]?.res || []),
    ...(sched.plan[9]?.scf || []),
    ...(sched.plan[9]?.quant || []),
  ];
  assert.ok(w9Tasks.length >= 1, 'Expected scheduled tasks in week 9');
  const pinnedTask = w9Tasks[0];
  const targetDay = '2026-12-01';

  const recs = computeLocalRecommendations({
    day: targetDay,
    hourNow: 10,
    idx: emptyIdx,
    schedule: sched,
    doneMap: baseDoneMap,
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
    doneMap: baseDoneMap,
    taskSlices: {},
    refDay: targetDay,
  });

  const briefing = buildGeminiContextSnapshot({
    week: 9,
    schedule: sched,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    doneMap: baseDoneMap,
    idx: emptyIdx,
    gamification: gam,
    overrides: { [pinnedTask.id]: targetDay },
  });

  assert.ok(briefing.includes('# Program Ledger — Week 9 Briefing'));
  assert.ok(briefing.includes('## Week Controller (Day-by-Day Plan)'));
  assert.ok(briefing.includes('## Track Pace'));
  assert.ok(briefing.includes('[moved]'));
});

test('manual focus duration validation and start-time epoch computation', () => {
  assert.deepEqual(parseManualDurationMinutes('1', '30'), { totalMinutes: 90, error: null });
  assert.deepEqual(parseManualDurationMinutes('', '45'), { totalMinutes: 45, error: null });
  assert.deepEqual(parseManualDurationMinutes('2', ''), { totalMinutes: 120, error: null });

  const emptyRes = parseManualDurationMinutes('', '');
  assert.ok(emptyRes.error !== null && emptyRes.totalMinutes === 0);

  const zeroRes = parseManualDurationMinutes('0', '0');
  assert.ok(zeroRes.error !== null && zeroRes.totalMinutes === 0);

  const tooBigRes = parseManualDurationMinutes('11', '0');
  assert.ok(tooBigRes.error !== null);

  const explicitMs = computeManualStartMs({
    day: '2026-12-02',
    startTimeHHMM: '14:30',
    totalMinutes: 50,
    refToday: '2026-12-02',
  });
  const dt = new Date(explicitMs);
  assert.equal(dt.getHours(), 14);
  assert.equal(dt.getMinutes(), 30);

  const nowMs = new Date(2026, 11, 2, 16, 0, 0).getTime();
  const autoTodayMs = computeManualStartMs({
    day: '2026-12-02',
    totalMinutes: 50,
    refToday: '2026-12-02',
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
  const baseDoneMap = Object.fromEntries(BASE_DONE.map((id) => [id, 1]));
  const sched = makeSchedule({
    fromW: 9,
    done: baseDoneMap,
    prior: BASE_PRIOR,
    idx: emptyIdx,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    live: true,
  });
  const gam = computeGamification({
    idx: emptyIdx,
    doneMap: baseDoneMap,
    taskSlices: {},
    refDay: '2026-12-02',
  });
  const ctx = buildLedgerChatContext({
    weekNumber: 9,
    idx: emptyIdx,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    doneMap: baseDoneMap,
    gamification: gam,
    schedule: sched,
  });
  assert.ok(ctx.includes('Week 9'));
  assert.ok(ctx.includes('Tracks this week:'));
});

test('Gemini plan digester parses fenced JSON, CSV, and Markdown checklists with duplicate checks', () => {
  // 1. Fenced JSON inside conversational Gemini prose
  const fencedJson = [
    'Sure! Here is your study plan for the next two weeks:',
    '```json',
    buildSamplePlanJson(9),
    '```',
    'Let me know if you want to adjust any hours.',
  ].join('\n');

  const jsonRes = parseGeminiPlanText(fencedJson, {
    existingTitles: ['Draft 1-page Supply Chain Finance case outline'],
  });
  assert.equal(jsonRes.error, null);
  assert.equal(jsonRes.format, 'json');
  assert.equal(jsonRes.tasks.length, 2);
  assert.equal(jsonRes.tasks[0].track, 'quant');
  assert.equal(jsonRes.tasks[0].hours, 3);
  assert.deepEqual(jsonRes.tasks[0].slices, { 9: 1.5, 10: 1.5 });
  assert.equal(jsonRes.tasks[0].isDuplicate, false);
  assert.equal(jsonRes.tasks[1].track, 'scf');
  assert.equal(jsonRes.tasks[1].isDuplicate, true);

  // 2. CSV format with quoted commas and multi-week slices
  const csv = [
    'track,title,hours,slices,day,notes',
    'Research,"Read Keshav paper, annotate notes",2,"W10:1;W11:1",2026-12-06,"Focus on 3-pass method"',
    'Career,Update Quant CV bullets,1.5,W10:1.5,,Keep to 1 page',
  ].join('\n');
  const csvRes = parseGeminiPlanText(csv);
  assert.equal(csvRes.error, null);
  assert.equal(csvRes.format, 'csv');
  assert.equal(csvRes.tasks.length, 2);
  assert.equal(csvRes.tasks[0].track, 'res');
  assert.equal(csvRes.tasks[0].title, 'Read Keshav paper, annotate notes');
  assert.deepEqual(csvRes.tasks[0].slices, { 10: 1, 11: 1 });
  assert.equal(csvRes.tasks[0].day, '2026-12-06');
  assert.equal(csvRes.tasks[1].track, 'career');

  // 3. Markdown checklist format
  const md = [
    '## Supply Chain Finance',
    '- [ ] Review factoring vs reverse factoring (2h, W10)',
    '- [ ] [AI] Fine-tune small classifier prototype (90m, 2026-12-08)',
  ].join('\n');
  const mdRes = parseGeminiPlanText(md);
  assert.equal(mdRes.error, null);
  assert.equal(mdRes.format, 'markdown');
  assert.equal(mdRes.tasks.length, 2);
  assert.equal(mdRes.tasks[0].track, 'scf');
  assert.equal(mdRes.tasks[0].hours, 2);
  assert.deepEqual(mdRes.tasks[0].slices, { 10: 2 });
  assert.equal(mdRes.tasks[1].track, 'ai');
  assert.equal(mdRes.tasks[1].hours, 1.5);
  assert.equal(mdRes.tasks[1].day, '2026-12-08');

  // 4. Empty / invalid input returns clean error
  assert.ok(parseGeminiPlanText('').error !== null);
  assert.ok(parseGeminiPlanText('just a random sentence with no tasks').error !== null);
  assert.equal(normalizeImportTrack('Machine Learning'), 'ai');
  assert.equal(normalizeImportTrack('IELTS Speaking'), 'ai');
  assert.equal(normalizeImportTrack('German A1'), 'ai');
  assert.equal(toGoogleTaskDueIso('2026-12-08'), '2026-12-08T00:00:00.000Z');
  assert.equal(toGoogleTaskDueIso('bad-date'), undefined);
});

test('Master Development Plan tasks, Dec 3–10 crunch schedule, and Google Tasks deduplication', () => {
  // GRE & AI Engineering are permanently purged; 'ai' slot represents Languages (IELTS & German)
  assert.equal(TR.ai.name, 'Languages');
  assert.equal(BASE_WEEKLY, 34);

  const allTasks = buildMasterPlanGoogleTasks();
  assert.ok(allTasks.length >= 60, `Expected full Master Plan task set, got ${allTasks.length}`);

  const crunchTasks = allTasks.filter((t) => t.scope === 'crunch8d');
  assert.ok(crunchTasks.length >= 30, 'Expected all 8-day crunch tasks from Dec 3 to Dec 10');
  assert.ok(crunchTasks.some((t) => t.dueDay === '2026-12-03' && t.title.includes('Inventory Midterm anomaly')));
  assert.ok(crunchTasks.some((t) => t.dueDay === '2026-12-08' && t.title.includes('SUBMIT Warehouse & Inventory')));
  assert.ok(crunchTasks.some((t) => t.dueDay === '2026-12-09' && t.title.includes('SUBMIT All 3 Simulation')));
  assert.ok(crunchTasks.some((t) => t.dueDay === '2026-12-10' && t.title.includes('Dr. Mehrabian')));

  // Every Google Task payload produces valid RFC 3339 due date and track/hours metadata note
  for (const t of allTasks) {
    const payload = formatMasterPlanGoogleTaskPayload(t);
    assert.ok(payload.dueIso && payload.dueIso.endsWith('T00:00:00.000Z'), `Invalid dueIso for ${t.id}`);
    assert.ok(payload.notes.includes('Master Plan'));
  }

  // Deduplication skips matching titles (case-insensitive & whitespace-insensitive)
  const existing = [
    { title: `  ${crunchTasks[0].title.toLowerCase()}  ` },
    { title: crunchTasks[1].title },
  ];
  const plan = planGoogleTasksSync(crunchTasks, existing);
  assert.equal(plan.alreadySyncedCount, 2);
  assert.equal(plan.toCreate.length, crunchTasks.length - 2);

  // Pre-pinned Week 9 (Thu Dec 3 / Fri Dec 4) and Week 10 (Sat Dec 5 .. Thu Dec 10) boards include crunch deliverables
  const emptyIdx = reindexSessions({}, {});
  const baseDoneMap = Object.fromEntries(BASE_DONE.map((id) => [id, 1]));
  const sched = makeSchedule({
    fromW: 9,
    done: baseDoneMap,
    prior: BASE_PRIOR,
    idx: emptyIdx,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    taskSlices: DEFAULT_MASTER_SLICES,
    live: true,
  });

  const w9Board = buildWeekDayBoard({
    week: 9,
    schedule: sched,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    doneMap: baseDoneMap,
    idx: emptyIdx,
    overrides: DEFAULT_MASTER_WEEK_PLANS['2026-11-28'],
    refToday: '2026-12-03',
  });
  const thuDec3 = w9Board.find((c) => c.day === '2026-12-03')!;
  assert.ok(thuDec3.tasks.some((t) => t.id === 'u-inv-anom'));
  assert.ok(thuDec3.tasks.some((t) => t.id === 'res-p1-gap'));

  const w10Board = buildWeekDayBoard({
    week: 10,
    schedule: sched,
    settings: { weekly: BASE_WEEKLY, tagMap: {} },
    budgets: {},
    custom: [],
    doneMap: baseDoneMap,
    idx: emptyIdx,
    overrides: DEFAULT_MASTER_WEEK_PLANS['2026-12-05'],
    refToday: '2026-12-05',
  });
  const thuDec10 = w10Board.find((c) => c.day === '2026-12-10')!;
  assert.ok(thuDec10.tasks.some((t) => t.id === 'res-p1-submit'));
  assert.ok(thuDec10.tasks.some((t) => t.id === 'car-audit1'));
});





