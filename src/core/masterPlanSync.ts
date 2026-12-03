import type { GoogleTaskItem, PlanTrackId } from './types';
import { TR } from './programData';
import { fh } from './dates';
import { toGoogleTaskDueIso } from './planImport';

export const MASTER_PLAN_VERSION = '2026-12-03-v1';
export const MASTER_PLAN_LIST_TITLE = 'Program Ledger — Master Plan';

export type MasterPlanScope = 'crunch8d' | 'winterWbs' | 'roadmap2027';

export interface MasterPlanGoogleTask {
  id: string;
  scope: MasterPlanScope;
  track: PlanTrackId;
  priority: 'P0' | 'P1' | 'P2' | 'Commute';
  title: string;
  dueDay: string; // YYYY-MM-DD
  hours: number;
  notes: string;
}

export interface MasterPlanScopeMeta {
  id: MasterPlanScope;
  label: string;
  dateRange: string;
  description: string;
}

export const MASTER_PLAN_SCOPES: MasterPlanScopeMeta[] = [
  {
    id: 'crunch8d',
    label: 'Immediate 8-Day Crunch',
    dateRange: 'Thu Dec 3 – Thu Dec 10, 2026',
    description:
      'Every daily deliverable (Inventory HW, 3 Sim Projects, Research Proposal PDF, Inventory Midterm Prep, Industrial Design, CorpFin 20/20, Freund Ch. 6–7, Plan C memo, IELTS & German launch).',
  },
  {
    id: 'winterWbs',
    label: 'Winter Research, Freund Stats & Finals',
    dateRange: 'Dec 11, 2026 – Feb 3, 2027',
    description:
      'Research Phase 2A–2F WBS (Gates 2, 3, 85% Freeze Jan 12, Final Delivery Feb 3), Freund Tier 1–2 (Ch. 8, 10–13, 7, 14), Production Planning Midterm (Dec 20), Industrial Design freeze & Finals.',
  },
  {
    id: 'roadmap2027',
    label: '2027 IELTS 7.0+, German B2, Career & Quant',
    dateRange: 'Feb – Dec 2027',
    description:
      'Tehran Internship Wave, 3 Iran-Native GitHub Artifacts, SEO Exam, Plan C Stage-Gates, IELTS Phases I2–I4 + Apr IDP confirmation, German Phases G2–G4 (B1 Aug 3 -> B2 Nov–Dec) & Quant Q2–Q3.',
  },
];

export function normalizeGoogleTaskTitle(title: string): string {
  return String(title || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/** Complete ordered list of Master Development Plan tasks ready for Google Tasks sync. */
export function buildMasterPlanGoogleTasks(): MasterPlanGoogleTask[] {
  return [
    // =========================================================================
    // SCOPE 1: IMMEDIATE 8-DAY CRUNCH (Thu Dec 3 – Thu Dec 10, 2026)
    // =========================================================================
    // Thu, Dec 3 (12 Azar — 8.50h desk)
    {
      id: 'mp-d1-1',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P0',
      title: '[P0] Verify Inventory Midterm anomaly (Fri 20 Azar vs Thu 19 / Sat 21)',
      dueDay: '2026-12-03',
      hours: 0.25,
      notes: 'Check class Telegram & LMS today. Fri 20 Azar is Iran weekend — confirm online vs Thu 19 / Sat 21 Azar.',
    },
    {
      id: 'mp-d1-2',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P0',
      title: '[P0] Simulation Project 1: Audit all 3 prompts, setup software & finish Project 1',
      dueDay: '2026-12-03',
      hours: 2,
      notes: 'Part of 7.25h build across all 3 Simulation Projects due Wed Dec 9.',
    },
    {
      id: 'mp-d1-3',
      scope: 'crunch8d',
      track: 'res',
      priority: 'P0',
      title: '[P0] Research Proposal: Review Memo 5 + Keshav Pass 1 (Murthi 1997, Portela 2004, Lim 2014) & Gap Matrix',
      dueDay: '2026-12-03',
      hours: 2.5,
      notes: 'Exit criteria: completed 3-paper Gap Matrix for Dr. Mehrabian Phase 1 Proposal.',
    },
    {
      id: 'mp-d1-4',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P0',
      title: '[P0] Inventory HW Part 1: Read problem set, derive equations & solve Part 1',
      dueDay: '2026-12-03',
      hours: 1.5,
      notes: 'Inventory HW due Tue Dec 8; target completion Sat Dec 5 (3-day buffer).',
    },
    {
      id: 'mp-d1-5',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P1',
      title: '[P1] Industrial Plant Design Session 1: Map Prof. Sabt slides & Solar Fund into weekly deliverables',
      dueDay: '2026-12-03',
      hours: 1.5,
      notes: 'Breaks term feasibility report into daily 1–1.5h deliverables.',
    },
    {
      id: 'mp-d1-6',
      scope: 'crunch8d',
      track: 'scf',
      priority: 'P2',
      title: '[P2] Plan C: Draft 12-question deal-scoping memo for Arash',
      dueDay: '2026-12-03',
      hours: 0.5,
      notes: 'Trim-eligible if P0 blocks overrun. Capped <=2.5h/wk, zero capital.',
    },
    {
      id: 'mp-d1-7',
      scope: 'crunch8d',
      track: 'ai',
      priority: 'P1',
      title: '[P1] IELTS: 10-sentence GRA diagnostic rewrite targeting recurring errors',
      dueDay: '2026-12-03',
      hours: 0.5,
      notes: 'Phase I1 Error Extinction (target EFSR >= 60%). Trim-eligible if P0 overruns.',
    },

    // Fri, Dec 4 (13 Azar — 10.75h desk)
    {
      id: 'mp-d2-1',
      scope: 'crunch8d',
      track: 'res',
      priority: 'P0',
      title: '[P0] Research Proposal: Problem Statement, RDM+/Cross-Efficiency DEA vs Sharpe/CVaR/1/N methodology',
      dueDay: '2026-12-04',
      hours: 3.5,
      notes: 'Exit criteria: clean mathematical LP formulation & benchmark comparison table.',
    },
    {
      id: 'mp-d2-2',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P0',
      title: '[P0] Simulation Projects 2 & 3: Finish Project 2 completely & build core model for Project 3',
      dueDay: '2026-12-04',
      hours: 2.5,
      notes: 'Keeps all 3 Simulation Projects 2 days ahead of Wed Dec 9 deadline.',
    },
    {
      id: 'mp-d2-3',
      scope: 'crunch8d',
      track: 'quant',
      priority: 'P1',
      title: '[P1] Freund Stats Ch. 6: Remaining sections (Gamma/Exp/Chi-Sq/Normal) + cross-check 82+10p notes',
      dueDay: '2026-12-04',
      hours: 2,
      notes: 'Freund 8e Tier-1 retake core.',
    },
    {
      id: 'mp-d2-4',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P1',
      title: '[P1] Industrial Design: Forecasting & location calculations block',
      dueDay: '2026-12-04',
      hours: 1.5,
      notes: 'Daily deliverable block toward Solar Project Fund feasibility report.',
    },
    {
      id: 'mp-d2-5',
      scope: 'crunch8d',
      track: 'ai',
      priority: 'P1',
      title: '[P1] IELTS: Timed 20m Task 2 paragraph + 15m recorded Speaking Part 2 + EFSR count',
      dueDay: '2026-12-04',
      hours: 0.75,
      notes: 'Log Error-Free Sentence Ratio (EFSR).',
    },
    {
      id: 'mp-d2-6',
      scope: 'crunch8d',
      track: 'ai',
      priority: 'P2',
      title: '[P2] German A1 Launch: Sounds, umlauts, sein/haben (DW Nicos Weg Ep. 1–2)',
      dueDay: '2026-12-04',
      hours: 0.5,
      notes: 'German Phase G1 A1.1 survival start.',
    },

    // Sat, Dec 5 (14 Azar — 6.75h)
    {
      id: 'mp-d3-1',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P0',
      title: '[P0] Campus Actions: Collect Dr. Abouei CorpFin syllabus/quizzes, Stats retake scope & Saman eligibility',
      dueDay: '2026-12-05',
      hours: 0.5,
      notes: 'Also check Golestan calendar amendment on campus.',
    },
    {
      id: 'mp-d3-2',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P0',
      title: '[P0] Inventory HW Part 2: Complete, verify calculations & format PDF (3 days early)',
      dueDay: '2026-12-05',
      hours: 2,
      notes: 'Finished 3 full days ahead of Tue Dec 8 submission.',
    },
    {
      id: 'mp-d3-3',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P0',
      title: '[P0] Corporate Finance 20/20: Post-class consolidation + worked valuation/WACC problems',
      dueDay: '2026-12-05',
      hours: 1.5,
      notes: 'Dr. Abouei 20/20 track + Berk & DeMarzo practice.',
    },
    {
      id: 'mp-d3-4',
      scope: 'crunch8d',
      track: 'res',
      priority: 'P0',
      title: '[P0] Research Proposal: Verify TSE ticker pipeline (pytse-client/finpy-tse) + Ken French 49 schema',
      dueDay: '2026-12-05',
      hours: 1.5,
      notes: 'Confirms data feasibility before Sunday full draft.',
    },
    {
      id: 'mp-d3-5',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P1',
      title: '[P1] Industrial Design: Daily deliverable block (Sat Dec 5)',
      dueDay: '2026-12-05',
      hours: 1,
      notes: 'Steady daily progress on Industrial Plant Design.',
    },
    {
      id: 'mp-d3-6',
      scope: 'crunch8d',
      track: 'ai',
      priority: 'Commute',
      title: '[Commute] German A1 audio (25m) + IELTS academic collocation/shadowing (20m) — Sat',
      dueDay: '2026-12-05',
      hours: 0.75,
      notes: 'Non-desk commute audio envelope.',
    },

    // Sun, Dec 6 (15 Azar — 6.25h)
    {
      id: 'mp-d4-1',
      scope: 'crunch8d',
      track: 'res',
      priority: 'P0',
      title: '[P0] Research Proposal Full Draft: Abstract, RQ, Data, Empirical Design & 8-Week WBS',
      dueDay: '2026-12-06',
      hours: 2.5,
      notes: 'Continuous full draft ready for Tuesday 5 Cs self-audit.',
    },
    {
      id: 'mp-d4-2',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P0',
      title: '[P0] Simulation Project 3: Finish Project 3, run replication & sensitivity checks',
      dueDay: '2026-12-06',
      hours: 1.5,
      notes: 'All 3 Simulation models complete before Monday QA.',
    },
    {
      id: 'mp-d4-3',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P1',
      title: '[P1] Industrial Design: Daily deliverable block (Sun Dec 6)',
      dueDay: '2026-12-06',
      hours: 1,
      notes: 'Steady daily progress.',
    },
    {
      id: 'mp-d4-4',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P1',
      title: '[P1] Production Planning: Same-day lecture consolidation (prevents 29 Azar cram)',
      dueDay: '2026-12-06',
      hours: 0.5,
      notes: 'Prevents cramming before confirmed Sun Dec 20 midterm.',
    },
    {
      id: 'mp-d4-5',
      scope: 'crunch8d',
      track: 'ai',
      priority: 'Commute',
      title: '[Commute] German A1 phrases + IELTS Speaking cue-card rehearsal — Sun',
      dueDay: '2026-12-06',
      hours: 0.75,
      notes: 'Non-desk commute audio envelope.',
    },

    // Mon, Dec 7 (16 Azar — 8.50h desk)
    {
      id: 'mp-d5-1',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P0',
      title: '[P0] Inventory Midterm Prep Block 1: EOQ, quantity discounts, ROP, safety-stock formula sheet',
      dueDay: '2026-12-07',
      hours: 2,
      notes: 'First of 4 structured prep blocks ahead of Inventory Midterm.',
    },
    {
      id: 'mp-d5-2',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P0',
      title: '[P0] Corporate Finance 20/20: Practice problem set + quiz formula sheet',
      dueDay: '2026-12-07',
      hours: 1.5,
      notes: 'Maintains 20/20 trajectory.',
    },
    {
      id: 'mp-d5-3',
      scope: 'crunch8d',
      track: 'quant',
      priority: 'P1',
      title: '[P1] Freund Stats Ch. 6 Finish: Solve 12–15 targeted Ch. 6 exercises + preview Ch. 7 CDF',
      dueDay: '2026-12-07',
      hours: 1.5,
      notes: 'Closes out Freund Ch. 6.',
    },
    {
      id: 'mp-d5-4',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P0',
      title: '[P0] Simulation Final QA: Format plots, tables & zip/PDF package for all 3 projects (2 days early)',
      dueDay: '2026-12-07',
      hours: 1,
      notes: 'Submission-ready package finished 2 days before Wed Dec 9 deadline.',
    },
    {
      id: 'mp-d5-5',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P1',
      title: '[P1] Industrial Design: Daily deliverable block (Mon Dec 7)',
      dueDay: '2026-12-07',
      hours: 1,
      notes: 'Steady daily progress.',
    },
    {
      id: 'mp-d5-6',
      scope: 'crunch8d',
      track: 'scf',
      priority: 'P2',
      title: '[P2] Plan C: Build FX-spread & landed-cost Excel skeleton (300k vs 198k Toman sensitivity)',
      dueDay: '2026-12-07',
      hours: 1,
      notes: 'Trim-eligible. Zero capital exposure.',
    },
    {
      id: 'mp-d5-7',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P0',
      title: '[P0] Inventory HW Final Check: Proofread & print/upload check for Tue Dec 8 submission',
      dueDay: '2026-12-07',
      hours: 0.5,
      notes: 'Eliminates last-minute submission glitches.',
    },

    // Tue, Dec 8 (17 Azar — 6.25h — DUE: Inventory HW)
    {
      id: 'mp-d6-1',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P0',
      title: '[P0] SUBMIT Warehouse & Inventory Management HW + verify receipt',
      dueDay: '2026-12-08',
      hours: 0.25,
      notes: 'HARD DEADLINE Tue Dec 8 (17 Azar).',
    },
    {
      id: 'mp-d6-2',
      scope: 'crunch8d',
      track: 'res',
      priority: 'P0',
      title: '[P0] Research Proposal Self-Audit: Keshav 5 Cs, tighten math notation & clean citations',
      dueDay: '2026-12-08',
      hours: 2,
      notes: 'Quality pass before Wednesday final PDF export.',
    },
    {
      id: 'mp-d6-3',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P0',
      title: '[P0] Inventory Midterm Prep Block 2: Stochastic models, newsvendor/service-level & past exams',
      dueDay: '2026-12-08',
      hours: 1.5,
      notes: 'Midterm prep block 2/4.',
    },
    {
      id: 'mp-d6-4',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P0',
      title: '[P0] Corporate Finance 20/20: Pre-class reading & worked examples',
      dueDay: '2026-12-08',
      hours: 1,
      notes: 'Preparation for Wednesday class.',
    },
    {
      id: 'mp-d6-5',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P1',
      title: '[P1] Industrial Design: Daily deliverable block (Tue Dec 8)',
      dueDay: '2026-12-08',
      hours: 1,
      notes: 'Steady daily progress.',
    },
    {
      id: 'mp-d6-6',
      scope: 'crunch8d',
      track: 'ai',
      priority: 'Commute',
      title: '[Commute] German A1 vocab + IELTS shadowing — Tue',
      dueDay: '2026-12-08',
      hours: 0.75,
      notes: 'Non-desk commute audio envelope.',
    },

    // Wed, Dec 9 (18 Azar — 8.50h — DUE: All 3 Simulation Projects)
    {
      id: 'mp-d7-1',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P0',
      title: '[P0] SUBMIT All 3 Simulation Projects & verify upload/receipt',
      dueDay: '2026-12-09',
      hours: 0.25,
      notes: 'HARD DEADLINE Wed Dec 9 (18 Azar).',
    },
    {
      id: 'mp-d7-2',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P0',
      title: '[P0] Inventory Midterm Prep Block 3: Timed 90-min mock exam + error drill',
      dueDay: '2026-12-09',
      hours: 2,
      notes: 'Midterm prep block 3/4.',
    },
    {
      id: 'mp-d7-3',
      scope: 'crunch8d',
      track: 'res',
      priority: 'P0',
      title: '[P0] Research Proposal Finalization: Proofread, export clean PDF & draft Dr. Mehrabian email',
      dueDay: '2026-12-09',
      hours: 1.5,
      notes: 'Ready for Thursday hard cutoff handoff.',
    },
    {
      id: 'mp-d7-4',
      scope: 'crunch8d',
      track: 'quant',
      priority: 'P1',
      title: '[P1] Freund Stats Ch. 7: 1-variable transformation technique + note check',
      dueDay: '2026-12-09',
      hours: 1.5,
      notes: 'Trim-eligible if P0 blocks overrun.',
    },
    {
      id: 'mp-d7-5',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P1',
      title: '[P1] Industrial Design: Feasibility/financial modeling block (Wed Dec 9)',
      dueDay: '2026-12-09',
      hours: 1.5,
      notes: 'Solar Project Fund financial model.',
    },
    {
      id: 'mp-d7-6',
      scope: 'crunch8d',
      track: 'scf',
      priority: 'P2',
      title: '[P2] Plan C: Send structured 12-question deal-scoping memo to Arash',
      dueDay: '2026-12-09',
      hours: 1,
      notes: 'Stage-Gate 1 handoff to Arash.',
    },
    {
      id: 'mp-d7-7',
      scope: 'crunch8d',
      track: 'ai',
      priority: 'P1',
      title: '[P1] IELTS: Timed Task 1/2 paragraph rewrite + 15m recorded Speaking cue card',
      dueDay: '2026-12-09',
      hours: 0.75,
      notes: 'Phase I1 weekly check.',
    },

    // Thu, Dec 10 (19 Azar — 8.00h — HARD CUTOFF: Research Proposal)
    {
      id: 'mp-d8-1',
      scope: 'crunch8d',
      track: 'res',
      priority: 'P0',
      title: '[P0] HARD CUTOFF: Deliver finalized Research Phase 1 Proposal PDF to Dr. Mehrabian',
      dueDay: '2026-12-10',
      hours: 0.25,
      notes: 'NON-NEGOTIABLE CUTOFF Thu Dec 10 (19 Azar).',
    },
    {
      id: 'mp-d8-2',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P0',
      title: '[P0] Inventory Midterm Final Review: Light formula sheet & mistake-log review',
      dueDay: '2026-12-10',
      hours: 2,
      notes: 'Midterm prep block 4/4 (light review before Fri/Sat exam).',
    },
    {
      id: 'mp-d8-3',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P0',
      title: '[P0] Corporate Finance 20/20: Weekly synthesis + quiz simulation',
      dueDay: '2026-12-10',
      hours: 1.5,
      notes: 'Consolidates week 10 CorpFin concepts.',
    },
    {
      id: 'mp-d8-4',
      scope: 'crunch8d',
      track: 'quant',
      priority: 'P1',
      title: '[P1] Freund Stats: Ch. 7 selected problems + Ch. 8 preview',
      dueDay: '2026-12-10',
      hours: 1.5,
      notes: 'Prepares Dec 11–14 Ch. 8 Sampling Distributions sprint.',
    },
    {
      id: 'mp-d8-5',
      scope: 'crunch8d',
      track: 'uni',
      priority: 'P1',
      title: '[P1] Industrial Design: Weekly milestone consolidation (Thu Dec 10)',
      dueDay: '2026-12-10',
      hours: 1.5,
      notes: 'Locks Week 10 Industrial Plant Design deliverable.',
    },
    {
      id: 'mp-d8-6',
      scope: 'crunch8d',
      track: 'ai',
      priority: 'P2',
      title: '[P2] German A1 Desk: V2 word-order rule, present verbs, 20 nouns with articles (der/die/das)',
      dueDay: '2026-12-10',
      hours: 0.75,
      notes: 'German Phase G1 desk anchor.',
    },
    {
      id: 'mp-d8-7',
      scope: 'crunch8d',
      track: 'career',
      priority: 'P0',
      title: '[P0] Weekly Audit & Re-Plan Ritual (20:30–21:15): Planned vs actual hours & lock Wk 2 Golestan slots',
      dueDay: '2026-12-10',
      hours: 0.75,
      notes: 'First weekly governance ritual. Update Program Ledger and verify next week capacity.',
    },

    // =========================================================================
    // SCOPE 2: WINTER RESEARCH WBS, FREUND STATS & FINALS (Dec 11 – Feb 3)
    // =========================================================================
    {
      id: 'mp-w-fr8',
      scope: 'winterWbs',
      track: 'quant',
      priority: 'P0',
      title: '[P0] Freund 8e Ch. 8: Sampling Distributions (t, chi-square, F)',
      dueDay: '2026-12-14',
      hours: 9,
      notes: 'Tier-1 Stats retake core (Dec 11–14).',
    },
    {
      id: 'mp-w-res2a',
      scope: 'winterWbs',
      track: 'res',
      priority: 'P0',
      title: '[P0] Research Phase 2A: Keshav Pass 2–3 on 8–10 papers + TSE & Ken French 49 ingestion pipeline',
      dueDay: '2026-12-17',
      hours: 9.5,
      notes: 'Exit: reproducible TSE + Ken French 49 datasets.',
    },
    {
      id: 'mp-w-fr10',
      scope: 'winterWbs',
      track: 'quant',
      priority: 'P0',
      title: '[P0] Freund 8e Ch. 10: Point Estimation (MLE, MoM, sufficiency)',
      dueDay: '2026-12-18',
      hours: 10.5,
      notes: 'Tier-1 Stats retake core (Dec 15–18).',
    },
    {
      id: 'mp-w-ppmt',
      scope: 'winterWbs',
      track: 'uni',
      priority: 'P0',
      title: '[P0] Midterm: Production Planning (Confirmed Sunday, 29 Azar)',
      dueDay: '2026-12-20',
      hours: 6,
      notes: 'Complete 6h Production Planning midterm sprint Dec 12–19.',
    },
    {
      id: 'mp-w-fr11',
      scope: 'winterWbs',
      track: 'quant',
      priority: 'P0',
      title: '[P0] Freund 8e Ch. 11: Interval Estimation (Azar Tier-1 Floor / Yalda)',
      dueDay: '2026-12-21',
      hours: 8,
      notes: 'End-of-Azar Tier-1 floor (Ch. 6, 8, 10–11 locked).',
    },
    {
      id: 'mp-w-fr12',
      scope: 'winterWbs',
      track: 'quant',
      priority: 'P0',
      title: '[P0] Freund 8e Ch. 12: Hypothesis Testing Theory (Neyman-Pearson, LRT)',
      dueDay: '2026-12-24',
      hours: 9,
      notes: 'Use Wed Dec 23 Birth of Imam Ali holiday as deep-work buffer.',
    },
    {
      id: 'mp-w-res2b',
      scope: 'winterWbs',
      track: 'res',
      priority: 'P0',
      title: '[P0] Research Gate 2 (Phase 2B): All DEA/RDM+, Cross-Efficiency & CVaR/1/N solvers converge in CVXPY/SciPy',
      dueDay: '2026-12-24',
      hours: 9.5,
      notes: 'GATE 2 (Thu Dec 24): Zero solver failures across all models.',
    },
    {
      id: 'mp-w-fr13',
      scope: 'winterWbs',
      track: 'quant',
      priority: 'P0',
      title: '[P0] Freund 8e Ch. 13: Tests for Means, Variances & Proportions',
      dueDay: '2026-12-26',
      hours: 8.5,
      notes: 'Completes Freund 8e Tier-1 core.',
    },
    {
      id: 'mp-w-fr7',
      scope: 'winterWbs',
      track: 'quant',
      priority: 'P1',
      title: '[P1] Freund 8e Ch. 7 Full: Multi-variable Jacobian & MGF transformations',
      dueDay: '2026-12-30',
      hours: 8,
      notes: 'Tier-2 Dey coverage (Dec 27–30).',
    },
    {
      id: 'mp-w-res2c',
      scope: 'winterWbs',
      track: 'res',
      priority: 'P0',
      title: '[P0] Research Phase 2C: Walk-forward backtests (24m/36m) on TSE + Ken French 49 + log trials for DSR/PBO',
      dueDay: '2026-12-31',
      hours: 8.5,
      notes: 'Complete out-of-sample walk-forward results.',
    },
    {
      id: 'mp-w-fr14',
      scope: 'winterWbs',
      track: 'quant',
      priority: 'P1',
      title: '[P1] Freund 8e Ch. 14: Regression & Correlation (OLS inference)',
      dueDay: '2027-01-04',
      hours: 8.5,
      notes: 'Tier-2 Dey coverage (Dec 31–Jan 4).',
    },
    {
      id: 'mp-w-ind',
      scope: 'winterWbs',
      track: 'uni',
      priority: 'P0',
      title: '[P0] Industrial Plant Design + Solar Project Fund feasibility freeze (last effective class)',
      dueDay: '2027-01-05',
      hours: 12,
      notes: 'Freeze report before Kharazmi classes end Wed Jan 6 (Mabath).',
    },
    {
      id: 'mp-w-res2d',
      scope: 'winterWbs',
      track: 'res',
      priority: 'P0',
      title: '[P0] Research Gate 3 (Phase 2D): Regime splits, Newey-West/bootstrap Sharpe & send Preliminary Results Pack',
      dueDay: '2027-01-06',
      hours: 8.5,
      notes: 'GATE 3 (Wed Jan 6): Preliminary tables sent to Dr. Mehrabian.',
    },
    {
      id: 'mp-w-res2e',
      scope: 'winterWbs',
      track: 'res',
      priority: 'P0',
      title: '[P0] CRITICAL GATE 4: Research 85% LaTeX/Overleaf Manuscript Freeze (4 days pre-finals)',
      dueDay: '2027-01-12',
      hours: 12,
      notes: 'Phase 2E Forjeh sprint (Jan 8–12). Enters Finals Quarantine afterward.',
    },
    {
      id: 'mp-w-forjeh',
      scope: 'winterWbs',
      track: 'uni',
      priority: 'P0',
      title: '[P0] Forjeh Past-Paper Mocks: CorpFin 20/20, Simulation, Inventory, Micro & Islamic Revolution',
      dueDay: '2027-01-15',
      hours: 18,
      notes: 'Finals Window opens Sat Jan 16 (26 Dey) through Tue Feb 2 (13 Bahman).',
    },
    {
      id: 'mp-w-finals',
      scope: 'winterWbs',
      track: 'uni',
      priority: 'P0',
      title: '[P0] Kharazmi Fall 1405–1406 Finals Window (Jan 16 – Feb 2; CorpFin 20/20 on Jan 30)',
      dueDay: '2027-02-02',
      hours: 40,
      notes: 'Exams: Jan 17 Rev, Jan 19 Sim, Jan 23 IndDesign, Jan 24 Mid-Shaban recovery, Jan 30 CorpFin, Feb 1 Inventory.',
    },
    {
      id: 'mp-w-res2f',
      scope: 'winterWbs',
      track: 'res',
      priority: 'P0',
      title: '[P0] FINAL DELIVERY: Research Phase 2 Paper PDF & GitHub Replication Repo to Dr. Mehrabian',
      dueDay: '2027-02-03',
      hours: 5,
      notes: 'Phase 2F polish & submission on Wed Feb 3, 2027 (14 Bahman).',
    },

    // =========================================================================
    // SCOPE 3: 2027 IELTS, GERMAN, CAREER, PLAN C & QUANT ROADMAP (Feb–Dec 2027)
    // =========================================================================
    {
      id: 'mp-27-gh1',
      scope: 'roadmap2027',
      track: 'career',
      priority: 'P1',
      title: '[P1] GitHub Artifact 1: Codal & TSETMC Fundamental Valuation Workbook (198k vs 300k FX)',
      dueDay: '2027-02-09',
      hours: 8,
      notes: 'Iran-native portfolio artifact ahead of Tehran Internship Wave.',
    },
    {
      id: 'mp-27-gh3',
      scope: 'roadmap2027',
      track: 'career',
      priority: 'P1',
      title: '[P1] GitHub Artifact 3: Tehran Fixed-Income & Gold ETF (Gohar/Ayar) Inflation-Hedge Dashboard',
      dueDay: '2027-02-10',
      hours: 8,
      notes: 'Third Iran-native portfolio artifact alongside DEA Paper repo.',
    },
    {
      id: 'mp-27-intern',
      scope: 'roadmap2027',
      track: 'career',
      priority: 'P0',
      title: '[P0] Tehran Internship Wave Launch: Kian, Mofid, Agah, Saman, Lotus Parsian & Amin/Tamadon/Novin (via Dr. Abouei)',
      dueDay: '2027-02-11',
      hours: 10,
      notes: 'Also Charisma/Firoozeh/Eghtesad Bidar/Alpha; fallback Tadbir Pardaz/Mabna. Verify Saman military exemption.',
    },
    {
      id: 'mp-27-planc',
      scope: 'roadmap2027',
      track: 'scf',
      priority: 'P2',
      title: '[P2] Plan C Stage-Gate 2: Vet Arash written Q1–12 answers & contract/collateral with commercial attorney',
      dueDay: '2027-02-20',
      hours: 6,
      notes: 'Strict <=2.5h/wk cap; zero personal capital before legal vetting.',
    },
    {
      id: 'mp-27-seo',
      scope: 'roadmap2027',
      track: 'career',
      priority: 'P1',
      title: '[P1] SEO Capital Market Principles Exam Prep (1405 two-volume prep books / Ariana Ghalam)',
      dueDay: '2027-03-19',
      hours: 24,
      notes: 'Self-study across Bahman–Esfand 1405.',
    },
    {
      id: 'mp-27-ielts2',
      scope: 'roadmap2027',
      track: 'ai',
      priority: 'P0',
      title: '[P0] IELTS Phase I2 (Feb–Mar, 11.5h/wk): 6-step writing rewrite loop + Speaking Part 2 -> EFSR >= 70%',
      dueDay: '2027-03-31',
      hours: 75,
      notes: 'Use Nowruz 1406 break (Mar 21) for IELTS + Quant Q2 sprint.',
    },
    {
      id: 'mp-27-idp',
      scope: 'roadmap2027',
      track: 'ai',
      priority: 'P0',
      title: '[P0] IELTS Logistics Gate: Confirm abroad IDP test center via email (Dubai / Istanbul / Yerevan)',
      dueDay: '2027-04-15',
      hours: 2,
      notes: 'Mandatory April 2027 confirmation for June/July official exam.',
    },
    {
      id: 'mp-27-ielts3',
      scope: 'roadmap2027',
      track: 'ai',
      priority: 'P0',
      title: '[P0] IELTS Phase I3 (Apr–May, 11.5h/wk): 12 externally graded scripts + 8 speaking mocks -> Band >= 7.0',
      dueDay: '2027-05-31',
      hours: 95,
      notes: 'Hit Band 7.0+ consistently before sitting abroad.',
    },
    {
      id: 'mp-27-ger2',
      scope: 'roadmap2027',
      track: 'ai',
      priority: 'P1',
      title: '[P1] German Phase G2 (Mar–Jun, 6h/wk): Complete A1 -> Solid A2 + Goethe A1/A2 mocks',
      dueDay: '2027-06-30',
      hours: 100,
      notes: 'Sets launchpad for July–August German Super-Intensive.',
    },
    {
      id: 'mp-27-ielts4',
      scope: 'roadmap2027',
      track: 'ai',
      priority: 'P0',
      title: '[P0] IELTS Phase I4: 4 Full Timed Mocks + Official IELTS Band 7.0+ Exam Abroad',
      dueDay: '2027-07-03',
      hours: 60,
      notes: 'Target window: Jun 3 – Jul 3, 2027.',
    },
    {
      id: 'mp-27-q2',
      scope: 'roadmap2027',
      track: 'quant',
      priority: 'P1',
      title: '[P1] Quant Phase Q2 (Feb–Jul): MIT 15.401 remaining 8 modules + Kevin Sheppard Financial Econometrics',
      dueDay: '2027-07-31',
      hours: 60,
      notes: 'arch GARCH + linearmodels Fama-MacBeth/Newey-West on TSE/Ken French.',
    },
    {
      id: 'mp-27-ger3',
      scope: 'roadmap2027',
      track: 'ai',
      priority: 'P0',
      title: '[P0] 8-Month German Checkpoint (Phase G3 Summer Surge, 24–28h/wk): Solid A2+/B1 mock >= 70%',
      dueDay: '2027-08-03',
      hours: 210,
      notes: 'Tue Aug 3, 2027 (12 Mordad 1406) checkpoint. Verify TestDaF/Goethe/OSD B2 center 3m ahead.',
    },
    {
      id: 'mp-27-q3',
      scope: 'roadmap2027',
      track: 'quant',
      priority: 'P1',
      title: '[P1] Quant Phase Q3 (Aug–Dec, 10–15h/wk): Axler LADR 4e, EE364A Convex Opt/Boyd, Paleologo, Kelly & Xiu, Stat 110',
      dueDay: '2027-12-15',
      hours: 205,
      notes: 'Deep quantitative investing & interview preparation.',
    },
    {
      id: 'mp-27-ger4',
      scope: 'roadmap2027',
      track: 'ai',
      priority: 'P0',
      title: '[P0] German Phase G4 (Sep–Dec, 18–20h/wk): Official German B2 Ready (TestDaF / Goethe / ÖSD B2)',
      dueDay: '2027-12-15',
      hours: 290,
      notes: 'Target B2 readiness window: Nov–Dec 2027.',
    },
  ];
}

export function formatMasterPlanGoogleTaskPayload(task: MasterPlanGoogleTask): {
  title: string;
  notes: string;
  dueIso: string | undefined;
} {
  const header = `[${TR[task.track].name} · ${fh(task.hours)} · Master Plan]`;
  const combinedNotes = task.notes ? `${header}\n${task.notes}` : header;
  return {
    title: task.title,
    notes: combinedNotes,
    dueIso: toGoogleTaskDueIso(task.dueDay),
  };
}

/** Pure deduplication planner: skips any task whose normalized title already exists in the target Google Tasks list. */
export function planGoogleTasksSync(
  desiredTasks: MasterPlanGoogleTask[],
  existingGoogleTasks: Pick<GoogleTaskItem, 'title'>[],
): {
  toCreate: MasterPlanGoogleTask[];
  alreadySyncedCount: number;
} {
  const existingSet = new Set(existingGoogleTasks.map((t) => normalizeGoogleTaskTitle(t.title)));
  const seenInBatch = new Set<string>();
  const toCreate: MasterPlanGoogleTask[] = [];
  let alreadySyncedCount = 0;

  for (const task of desiredTasks) {
    const key = normalizeGoogleTaskTitle(task.title);
    if (!key) continue;
    if (existingSet.has(key) || seenInBatch.has(key)) {
      alreadySyncedCount += 1;
      continue;
    }
    seenInBatch.add(key);
    toCreate.push(task);
  }

  return { toCreate, alreadySyncedCount };
}
