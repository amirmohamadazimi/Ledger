import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured. Add it in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isTransientGeminiError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return (
    raw.includes('503') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('high demand') ||
    raw.includes('500') ||
    raw.includes('INTERNAL') ||
    raw.includes('overloaded') ||
    raw.includes('ECONNRESET') ||
    raw.includes('ETIMEDOUT') ||
    raw.includes('fetch failed')
  );
}

async function generateWithRetry(
  ai: GoogleGenAI,
  request: {
    contents: Parameters<GoogleGenAI['models']['generateContent']>[0]['contents'];
    config: Parameters<GoogleGenAI['models']['generateContent']>[0]['config'];
  },
) {
  const attempts: { model: string; delayMs: number }[] = [
    { model: PRIMARY_MODEL, delayMs: 0 },
    { model: PRIMARY_MODEL, delayMs: 650 },
    { model: FALLBACK_MODEL, delayMs: 300 },
  ];

  let lastErr: unknown;
  for (const step of attempts) {
    if (step.delayMs > 0) {
      await new Promise((r) => setTimeout(r, step.delayMs));
    }
    try {
      return await ai.models.generateContent({
        model: step.model,
        contents: request.contents,
        config: request.config,
      });
    } catch (err) {
      lastErr = err;
      if (!isTransientGeminiError(err)) {
        throw err;
      }
    }
  }
  throw lastErr;
}

function sendGeminiError(res: express.Response, err: unknown) {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY')) {
    return res.status(503).json({ error: raw });
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return res.status(403).json({
      error: 'Gemini API key was rejected. Check your key in Settings > Secrets.',
    });
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return res.status(429).json({
      error: 'Gemini quota reached right now. Wait a moment or check your API key in Settings > Secrets.',
    });
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
    return res.status(503).json({
      error: 'Gemini is experiencing high demand right now. Please try again in a few seconds.',
    });
  }
  return res.status(500).json({
    error: `Gemini request failed: ${raw.slice(0, 220)}`,
  });
}

function safeJsonParse<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw.trim()) as T;
  } catch {
    return fallback;
  }
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '256kb' }));

  // Allow native Electron (.exe), Capacitor (.apk), and GitHub Pages origins to call /api/* securely
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (
      origin &&
      (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ||
        origin === 'capacitor://localhost' ||
        /^https:\/\/[a-z0-9-]+\.github\.io$/i.test(origin))
    ) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      if (req.method === 'OPTIONS') {
        return res.sendStatus(204);
      }
    }
    return next();
  });

  // 1. Time-of-day top task recommendations for the simple Focus Center
  app.post('/api/gemini/recommend', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      if (!body || typeof body !== 'object') {
        return res.status(400).json({ error: 'Invalid request body.' });
      }
      const localTime = String(body.localTime || '').slice(0, 40);
      const dayLabel = String(body.dayLabel || '').slice(0, 60);
      const classesToday = Array.isArray(body.classesToday) ? body.classesToday.slice(0, 10) : [];
      const candidateTasks = Array.isArray(body.candidateTasks) ? body.candidateTasks.slice(0, 25) : [];
      const dayTargets = body.dayTargets && typeof body.dayTargets === 'object' ? body.dayTargets : {};
      const loggedTodayMin = Number(body.loggedTodayMin) || 0;
      const relaxTodayMin = Number(body.relaxTodayMin) || 0;
      const recentPeakHours = Array.isArray(body.recentPeakHours) ? body.recentPeakHours.slice(0, 6) : [];

      const ai = getGeminiClient();
      const response = await generateWithRetry(ai, {
        contents: JSON.stringify({
          localTime,
          dayLabel,
          classesToday,
          dayTargets,
          loggedTodayMin,
          relaxTodayMin,
          recentPeakHours,
          candidateTasks,
        }),
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a concise, calm study strategist inside Program Ledger. ' +
            'Pick the 3 most important tasks for the user to tackle RIGHT NOW given the current time of day, fixed classes today, remaining weekly targets, and candidate open tasks. ' +
            'Match task cognitive load to the time window (deep math/coding in fresh or quiet windows, lighter reading/outreach/review between classes or late evening). ' +
            'Use exact taskId values from candidateTasks. Keep reasons under 16 words, plain human language, zero hype.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              windowSummary: {
                type: Type.STRING,
                description: 'Short 1-sentence guidance for this exact time of day (e.g. Afternoon deep-work window after Simulation class).',
              },
              suggestRelax: {
                type: Type.BOOLEAN,
                description: 'True if user has logged heavy focus without a recent relax break.',
              },
              recommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    taskId: { type: Type.STRING },
                    title: { type: Type.STRING },
                    track: { type: Type.STRING },
                    reason: { type: Type.STRING },
                    suggestedPomodoros: { type: Type.INTEGER },
                  },
                  required: ['taskId', 'title', 'track', 'reason', 'suggestedPomodoros'],
                },
              },
            },
            required: ['windowSummary', 'suggestRelax', 'recommendations'],
          },
        },
      });

      const parsed = safeJsonParse(response.text, {
        windowSummary: 'Focus on your highest-priority open block.',
        suggestRelax: false,
        recommendations: [],
      });
      return res.json(parsed);
    } catch (err) {
      return sendGeminiError(res, err);
    }
  });

  // 2. Deep study-hours & pacing analysis
  app.post('/api/gemini/analyze', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      if (!body || typeof body !== 'object') {
        return res.status(400).json({ error: 'Invalid request body.' });
      }
      const summaryPayload = {
        weekNumber: Number(body.weekNumber) || 1,
        weeklyTargetHours: Number(body.weeklyTargetHours) || 16,
        loggedWeekHours: Number(body.loggedWeekHours) || 0,
        relaxWeekMinutes: Number(body.relaxWeekMinutes) || 0,
        activeDays: Number(body.activeDays) || 0,
        streakDays: Number(body.streakDays) || 0,
        level: Number(body.level) || 1,
        trackBreakdown: body.trackBreakdown || {},
        hourlyPattern: Array.isArray(body.hourlyPattern) ? body.hourlyPattern.slice(0, 24) : [],
        upcomingMilestones: Array.isArray(body.upcomingMilestones) ? body.upcomingMilestones.slice(0, 8) : [],
        googleTasksOpenCount: Number(body.googleTasksOpenCount) || 0,
      };

      const ai = getGeminiClient();
      const response = await generateWithRetry(ai, {
        contents: JSON.stringify(summaryPayload),
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are an analytical academic & quant study coach reviewing a student\'s real logged hours, track targets, 50/10 Pomodoro relax balance, peak study hours, and milestone drift. ' +
            'Be specific with their actual numbers. Give direct, actionable insights without generic motivational fluff.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: { type: Type.STRING, description: 'Sharp 1-sentence diagnosis of their week.' },
              strengths: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '2-3 concrete wins backed by numbers.',
              },
              risks: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '2-3 bottlenecks or neglected tracks.',
              },
              adjustments: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '2-3 concrete actions for the next 48 hours (including task slicing or 50/10 pacing).',
              },
              relaxCheck: {
                type: Type.STRING,
                description: '1 sentence evaluating their focus-to-relax balance.',
              },
            },
            required: ['headline', 'strengths', 'risks', 'adjustments', 'relaxCheck'],
          },
        },
      });

      const parsed = safeJsonParse(response.text, {
        headline: 'Reviewing your weekly study distribution.',
        strengths: [],
        risks: [],
        adjustments: [],
        relaxCheck: 'Pair each 50-minute focus block with a 10-minute relaxing reset.',
      });
      return res.json(parsed);
    } catch (err) {
      return sendGeminiError(res, err);
    }
  });

  // 3. Natural-language Gemini Task Manager (add, complete, slice across weeks, or queue to Google Tasks)
  app.post('/api/gemini/manage', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const prompt = String(body?.prompt || '').trim().slice(0, 1000);
      if (!prompt) {
        return res.status(400).json({ error: 'Enter a request for Gemini first.' });
      }
      const context = body?.context && typeof body.context === 'object' ? body.context : {};

      const ai = getGeminiClient();
      const response = await generateWithRetry(ai, {
        contents: JSON.stringify({ userRequest: prompt, context }),
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are the Task & Study Manager inside Program Ledger. ' +
            'The user may ask you to define new tasks (single or a multi-task study breakdown), analyze their hours, complete existing tasks, slice a task\'s hours across specific week numbers (e.g. weeks 9, 10, 11), start a 50/10 Pomodoro, or draft a Google Task. ' +
            'Valid queue tracks for add_task are ONLY: quant, scf, res, ai, career. ' +
            'When defining tasks, break larger topics into clear, actionable add_task items with realistic hour estimates (0.5h–6h each) and optional { week, hours } slices when helpful. ' +
            'When slicing an existing task, provide taskId from context.openTasks and an array of { week, hours } pairs where hours > 0. ' +
            'Only include actions the user requested or clearly asked you to propose. Keep reply concise (2-4 sentences).',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING },
              actions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    type: {
                      type: Type.STRING,
                      enum: ['add_task', 'toggle_done', 'slice_task', 'add_google_task', 'start_pomodoro'],
                    },
                    track: { type: Type.STRING },
                    title: { type: Type.STRING },
                    hours: { type: Type.NUMBER },
                    taskId: { type: Type.STRING },
                    done: { type: Type.BOOLEAN },
                    notes: { type: Type.STRING },
                    slices: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          week: { type: Type.INTEGER },
                          hours: { type: Type.NUMBER },
                        },
                        required: ['week', 'hours'],
                      },
                    },
                  },
                  required: ['type'],
                },
              },
            },
            required: ['reply', 'actions'],
          },
        },
      });

      const parsed = safeJsonParse(response.text, {
        reply: 'I reviewed your ledger.',
        actions: [],
      });
      return res.json(parsed);
    } catch (err) {
      return sendGeminiError(res, err);
    }
  });

  // 4. Multi-turn Gemini Study Chat (uses server-side GEMINI_API_KEY via @google/genai)
  app.post('/api/gemini/chat', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      if (!body || typeof body !== 'object' || !Array.isArray(body.messages)) {
        return res.status(400).json({ error: 'Invalid chat request.' });
      }

      const cleaned: { role: 'user' | 'model'; parts: { text: string }[] }[] = [];
      for (const rawTurn of body.messages.slice(-20)) {
        if (!rawTurn || typeof rawTurn !== 'object') continue;
        const turn = rawTurn as Record<string, unknown>;
        const role = turn.role === 'user' || turn.role === 'model' ? turn.role : null;
        const text = typeof turn.text === 'string' ? turn.text.trim().slice(0, 4000) : '';
        if (!role || !text) continue;
        cleaned.push({ role, parts: [{ text }] });
      }

      if (cleaned.length === 0 || cleaned[cleaned.length - 1].role !== 'user') {
        return res.status(400).json({ error: 'Enter a message for Gemini first.' });
      }

      const ledgerContext =
        typeof body.ledgerContext === 'string' ? body.ledgerContext.trim().slice(0, 3000) : '';

      const systemInstruction =
        'You are a clear, concise, helpful study & general assistant embedded inside Program Ledger. ' +
        'Answer directly in plain, well-structured language (short paragraphs or crisp bullet points, no unnecessary filler or hype). ' +
        (ledgerContext
          ? `\n\nThe user chose to share their current Program Ledger snapshot for context (use it when relevant to their question):\n${ledgerContext}`
          : '');

      const ai = getGeminiClient();
      const response = await generateWithRetry(ai, {
        contents: cleaned,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction,
        },
      });

      const reply = (response.text || '').trim();
      if (!reply) {
        return res.status(502).json({ error: 'Gemini returned an empty reply. Please try again.' });
      }
      return res.json({ reply });
    } catch (err) {
      return sendGeminiError(res, err);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: hmrDisabled ? false : true,
        ws: { server: httpServer },
        watch: hmrDisabled ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Program Ledger server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
