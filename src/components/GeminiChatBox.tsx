import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, MessageSquare, RotateCcw, Send, Sparkles } from 'lucide-react';
import type {
  GamificationSummary,
  GeminiChatMessage,
  IndexedLedger,
  LedgerSettings,
  ScheduleResult,
  TaskDef,
  WeekBudgetOverride,
} from '../core/types';
import {
  buildLedgerChatContext,
  formatChatBlocks,
  MAX_CHAT_MSG_CHARS,
  sanitizeChatHistory,
} from '../core/geminiChat';
import { sendGeminiChat } from '../services/geminiApi';

interface GeminiChatBoxProps {
  weekNumber: number;
  idx: IndexedLedger;
  settings: LedgerSettings;
  budgets: Record<string, WeekBudgetOverride>;
  custom: TaskDef[];
  doneMap: Record<string, number>;
  gamification: GamificationSummary;
  schedule: ScheduleResult;
}

const STORAGE_KEY = 'pl-gemini-chat-v1';

function loadStoredMessages(): GeminiChatMessage[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (m): m is GeminiChatMessage =>
          Boolean(m) &&
          typeof m === 'object' &&
          ((m as GeminiChatMessage).role === 'user' || (m as GeminiChatMessage).role === 'model') &&
          typeof (m as GeminiChatMessage).text === 'string' &&
          Boolean((m as GeminiChatMessage).text.trim()),
      )
      .slice(-20);
  } catch {
    return [];
  }
}

export const GeminiChatBox: React.FC<GeminiChatBoxProps> = ({
  weekNumber,
  idx,
  settings,
  budgets,
  custom,
  doneMap,
  gamification,
  schedule,
}) => {
  const [messages, setMessages] = useState<GeminiChatMessage[]>(loadStoredMessages);
  const [draft, setDraft] = useState('');
  const [includeContext, setIncludeContext] = useState(true);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const ledgerContext = useMemo(
    () =>
      buildLedgerChatContext({
        weekNumber,
        idx,
        settings,
        budgets,
        custom,
        doneMap,
        gamification,
        schedule,
      }),
    [weekNumber, idx, settings, budgets, custom, doneMap, gamification, schedule],
  );

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-20)));
    } catch {
      // ignore storage quota errors
    }
  }, [messages]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, sending]);

  const sendMessage = async (rawText?: string) => {
    const text = (rawText ?? draft).trim();
    if (!text || sending) return;

    const userTurn: GeminiChatMessage = {
      id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      text: text.slice(0, MAX_CHAT_MSG_CHARS),
      ts: Date.now(),
    };

    const nextHistory = [...messages, userTurn];
    setMessages(nextHistory);
    setDraft('');
    setErrorMsg('');
    setSending(true);

    try {
      const wireMessages = sanitizeChatHistory(nextHistory);
      const res = await sendGeminiChat({
        messages: wireMessages,
        ledgerContext: includeContext ? ledgerContext : undefined,
      });

      const modelTurn: GeminiChatMessage = {
        id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'model',
        text: res.reply,
        ts: Date.now(),
      };
      setMessages((prev) => [...prev, modelTurn]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not reach Gemini right now.';
      setErrorMsg(msg);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  const handleReset = () => {
    if (sending) return;
    setMessages([]);
    setErrorMsg('');
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const starters = [
    'Explain how AI works in a few words',
    `Plan my study blocks for week ${weekNumber}`,
    'Quiz me on Sharpe ratio and volatility',
    'How should I balance Quant and University this week?',
  ];

  return (
    <section
      aria-label="Gemini chat"
      className="rounded-xl border border-[var(--line)] bg-[var(--panel)] overflow-hidden"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold m-0 flex items-center gap-2 text-[var(--ink)]">
            <MessageSquare className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
            Gemini Chat
          </h2>
          <p className="text-xs text-[var(--muted)] mt-0.5 mb-0">
            Ask study questions, work through concepts, or brainstorm your schedule in a live conversation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <label className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeContext}
              onChange={(e) => setIncludeContext(e.target.checked)}
              className="w-3.5 h-3.5 accent-[var(--accent)] cursor-pointer"
            />
            <span>Share week {weekNumber} context</span>
          </label>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleReset}
              disabled={sending}
              aria-label="Start new chat"
              className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg border border-[var(--line)] bg-[var(--soft)] text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] transition-colors cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              New chat
            </button>
          )}
        </div>
      </div>

      {/* Transcript area */}
      <div
        ref={scrollRef}
        role="log"
        aria-live="polite"
        aria-label="Chat messages"
        className="px-5 py-4 bg-[var(--bg)]/60 min-h-[220px] max-h-[420px] overflow-y-auto space-y-3"
      >
        {messages.length === 0 ? (
          <div className="py-5 space-y-3">
            <p className="text-xs text-[var(--muted)] m-0">
              Start a conversation below or try one of these prompts:
            </p>
            <div className="flex flex-wrap gap-2">
              {starters.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={sending}
                  onClick={() => void sendMessage(prompt)}
                  className="text-left text-xs px-3 py-2 rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--ink)] hover:border-[var(--accent)] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            const blocks = isUser ? [] : formatChatBlocks(msg.text);
            return (
              <div
                key={msg.id}
                className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={
                    isUser
                      ? 'max-w-[85%] rounded-xl rounded-br-sm bg-[var(--accent)] text-[var(--panel)] px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words'
                      : 'max-w-[90%] rounded-xl rounded-bl-sm border border-[var(--line)] bg-[var(--panel)] text-[var(--ink)] px-4 py-3 text-sm leading-relaxed space-y-2 break-words'
                  }
                >
                  {!isUser && (
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent)]">
                      <Sparkles className="w-3 h-3" aria-hidden="true" />
                      Gemini
                    </div>
                  )}
                  {isUser ? (
                    msg.text
                  ) : (
                    blocks.map((block, idxBlock) =>
                      block.kind === 'list' ? (
                        <ul key={idxBlock} className="list-disc pl-4 m-0 space-y-1 text-sm">
                          {block.items.map((item, idxItem) => (
                            <li key={idxItem}>{item}</li>
                          ))}
                        </ul>
                      ) : (
                        <p key={idxBlock} className="m-0 whitespace-pre-wrap">
                          {block.text}
                        </p>
                      ),
                    )
                  )}
                </div>
              </div>
            );
          })
        )}

        {sending && (
          <div className="flex justify-start">
            <div className="inline-flex items-center gap-2 rounded-xl rounded-bl-sm border border-[var(--line)] bg-[var(--panel)] px-3.5 py-2.5 text-xs text-[var(--muted)]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" aria-hidden="true" />
              Gemini is replying…
            </div>
          </div>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="px-5 py-3.5 border-t border-[var(--line)] bg-[var(--panel)] space-y-2"
      >
        {errorMsg && (
          <p role="alert" className="text-xs font-medium text-[var(--bad)] m-0">
            {errorMsg}
          </p>
        )}

        <div className="flex items-end gap-2">
          <textarea
            rows={2}
            maxLength={MAX_CHAT_MSG_CHARS}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Message Gemini… (Enter to send, Shift+Enter for new line)"
            aria-label="Message Gemini"
            className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-sm text-[var(--ink)] resize-none focus:outline-none focus:border-[var(--accent)]"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            aria-label="Send message to Gemini"
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-lg bg-[var(--accent)] text-[var(--panel)] text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 hover:opacity-95"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            Send
          </button>
        </div>
      </form>
    </section>
  );
};
