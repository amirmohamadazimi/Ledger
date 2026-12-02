import { useCallback, useEffect, useRef, useState } from 'react';
import type { ActiveTimer } from '../core/types';
import { pad } from '../core/dates';

interface DocumentPiP {
  requestWindow: (opts?: { width?: number; height?: number }) => Promise<Window>;
  window?: Window | null;
}

interface DesktopBridge {
  isDesktop: boolean;
  openMiniTimer: () => void;
  closeMiniTimer: () => void;
  updateMiniTimer: (snapshot: {
    displayText: string;
    modeLabel: string;
    taskTitle: string;
    accentHex: string;
    isPaused: boolean;
    progressPct: number;
    running: boolean;
  }) => void;
  onMiniAction: (cb: (action: 'toggle-pause' | 'complete' | 'relax') => void) => () => void;
  onMiniClosed: (cb: () => void) => () => void;
  startExternalAuth?: (
    bridgeBaseUrl: string,
    state: string,
  ) => Promise<{ idToken: string; accessToken: string | null; state: string }>;
}

declare global {
  interface Window {
    documentPictureInPicture?: DocumentPiP;
    desktopBridge?: DesktopBridge;
  }
}

export interface FloatingTimerSnapshot {
  timer: ActiveTimer | null;
  displayText: string;
  modeLabel: string;
  taskTitle: string;
  accentHex: string;
  isPaused: boolean;
  progressPct: number;
}

interface UseFloatingTimerOptions {
  snapshot: FloatingTimerSnapshot;
  onTogglePause: () => void;
  onComplete: () => void;
  onSwitchRelax: () => void;
  notify: (msg: string) => void;
}

export function playGentleChime(isRelax = false): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = isRelax ? [523.25, 659.25] : [440, 554.37, 659.25];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + i * 0.16;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.48);
    });
  } catch {
    // Audio playback blocked before interaction
  }
}

export function formatCountdown(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  if (safe >= 3600) {
    return `${Math.floor(safe / 3600)}:${pad(Math.floor((safe % 3600) / 60))}:${pad(safe % 60)}`;
  }
  return `${pad(Math.floor(safe / 60))}:${pad(safe % 60)}`;
}

export function useFloatingTimer({
  snapshot,
  onTogglePause,
  onComplete,
  onSwitchRelax,
  notify,
}: UseFloatingTimerOptions) {
  const [isFloating, setIsFloating] = useState(false);
  const [floatMode, setFloatMode] = useState<'doc-pip' | 'video-pip' | null>(null);
  const pipWindowRef = useRef<Window | null>(null);
  const pipNodesRef = useRef<{
    timeEl: HTMLElement;
    modeEl: HTMLElement;
    taskEl: HTMLElement;
    barEl: HTMLElement;
    pauseBtn: HTMLButtonElement;
    relaxBtn: HTMLButtonElement;
  } | null>(null);

  // Canvas fallback refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Latest callbacks in refs so PiP buttons never go stale
  const callbacksRef = useRef({ onTogglePause, onComplete, onSwitchRelax });
  callbacksRef.current = { onTogglePause, onComplete, onSwitchRelax };

  const isElectron = typeof window !== 'undefined' && Boolean(window.desktopBridge?.isDesktop);

  const supported =
    typeof window !== 'undefined' &&
    (isElectron ||
      Boolean(window.documentPictureInPicture?.requestWindow) ||
      Boolean(document.pictureInPictureEnabled));

  // Sync live state with Electron main process (so closing main window pops out floating timer)
  useEffect(() => {
    if (!isElectron || !window.desktopBridge) return;
    window.desktopBridge.updateMiniTimer({
      displayText: snapshot.displayText,
      modeLabel: snapshot.modeLabel,
      taskTitle: snapshot.taskTitle,
      accentHex: snapshot.accentHex,
      isPaused: snapshot.isPaused,
      progressPct: snapshot.progressPct,
      running: Boolean(snapshot.timer),
    });
  }, [
    isElectron,
    snapshot.timer,
    snapshot.displayText,
    snapshot.modeLabel,
    snapshot.taskTitle,
    snapshot.accentHex,
    snapshot.isPaused,
    snapshot.progressPct,
  ]);

  useEffect(() => {
    if (!isElectron || !window.desktopBridge) return;
    const unsubAction = window.desktopBridge.onMiniAction((action) => {
      if (action === 'toggle-pause') callbacksRef.current.onTogglePause();
      else if (action === 'complete') callbacksRef.current.onComplete();
      else if (action === 'relax') callbacksRef.current.onSwitchRelax();
    });
    const unsubClose = window.desktopBridge.onMiniClosed(() => {
      setIsFloating(false);
      setFloatMode(null);
    });
    return () => {
      unsubAction();
      unsubClose();
    };
  }, [isElectron]);

  // Sync live countdown to browser tab / PWA window title
  useEffect(() => {
    if (!snapshot.timer) {
      document.title = 'Program Ledger';
      return;
    }
    const prefix = snapshot.isPaused ? 'Paused' : snapshot.modeLabel;
    document.title = `${snapshot.displayText} · ${prefix} — Program Ledger`;
  }, [snapshot.timer, snapshot.displayText, snapshot.modeLabel, snapshot.isPaused]);

  const drawCanvasFrame = useCallback((snap: FloatingTimerSnapshot) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#0f1419';
    ctx.fillRect(0, 0, w, h);

    // Subtle progress bar along top
    ctx.fillStyle = '#232c38';
    ctx.fillRect(0, 0, w, 6);
    ctx.fillStyle = snap.accentHex;
    ctx.fillRect(0, 0, Math.round((w * snap.progressPct) / 100), 6);

    ctx.fillStyle = snap.accentHex;
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText(snap.isPaused ? `${snap.modeLabel} · Paused` : snap.modeLabel, 24, 42);

    ctx.fillStyle = '#edf1f5';
    ctx.font = '700 68px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(snap.displayText, 24, 118);

    ctx.fillStyle = '#94a1ad';
    ctx.font = '500 17px system-ui, sans-serif';
    const trimmed = snap.taskTitle.length > 34 ? `${snap.taskTitle.slice(0, 33)}…` : snap.taskTitle;
    ctx.fillText(trimmed || 'Program Ledger', 24, 156);
  }, []);

  // Update open floating window on every tick
  useEffect(() => {
    if (floatMode === 'doc-pip' && pipNodesRef.current) {
      const { timeEl, modeEl, taskEl, barEl, pauseBtn, relaxBtn } = pipNodesRef.current;
      timeEl.textContent = snapshot.displayText;
      modeEl.textContent = snapshot.isPaused
        ? `${snapshot.modeLabel} · Paused`
        : snapshot.modeLabel;
      modeEl.style.color = snapshot.accentHex;
      taskEl.textContent = snapshot.taskTitle || 'Deep focus block';
      barEl.style.width = `${snapshot.progressPct}%`;
      barEl.style.background = snapshot.accentHex;
      pauseBtn.textContent = snapshot.isPaused ? 'Resume' : 'Pause';
      relaxBtn.style.display = snapshot.timer?.mode === 'relax10' ? 'none' : 'inline-flex';
    } else if (floatMode === 'video-pip') {
      drawCanvasFrame(snapshot);
    }
  }, [floatMode, snapshot, drawCanvasFrame]);

  const closeFloating = useCallback(() => {
    if (isElectron && window.desktopBridge) {
      window.desktopBridge.closeMiniTimer();
    }
    if (pipWindowRef.current && !pipWindowRef.current.closed) {
      pipWindowRef.current.close();
    }
    pipWindowRef.current = null;
    pipNodesRef.current = null;
    if (document.pictureInPictureElement) {
      document.exitPictureInPicture().catch(() => {});
    }
    setIsFloating(false);
    setFloatMode(null);
  }, [isElectron]);

  const openFloating = useCallback(async () => {
    // 0. Native Windows Desktop App (Electron): true always-on-top mini window that stays open even if main window is closed
    if (isElectron && window.desktopBridge) {
      window.desktopBridge.openMiniTimer();
      setIsFloating(true);
      setFloatMode('doc-pip');
      notify('Floating timer pinned on top. You can minimize or close the main window and it stays visible.');
      return;
    }

    // 1. Best experience on Windows Chrome / Edge: Document Picture-in-Picture
    if (window.documentPictureInPicture?.requestWindow) {
      try {
        if (pipWindowRef.current && !pipWindowRef.current.closed) {
          pipWindowRef.current.focus();
          return;
        }
        const pipWin = await window.documentPictureInPicture.requestWindow({
          width: 320,
          height: 192,
        });
        pipWindowRef.current = pipWin;
        const doc = pipWin.document;
        doc.title = 'Program Ledger Timer';
        doc.body.style.margin = '0';
        doc.body.style.background = '#0c0f14';
        doc.body.style.color = '#edf1f5';
        doc.body.style.fontFamily = 'system-ui, -apple-system, Segoe UI, sans-serif';
        doc.body.style.overflow = 'hidden';

        const barWrap = doc.createElement('div');
        barWrap.style.cssText = 'height:4px;width:100%;background:#1e2632;';
        const barEl = doc.createElement('div');
        barEl.style.cssText = `height:100%;width:${snapshot.progressPct}%;background:${snapshot.accentHex};transition:width 0.3s linear;`;
        barWrap.appendChild(barEl);

        const root = doc.createElement('div');
        root.style.cssText =
          'padding:14px 16px 16px;display:flex;flex-direction:column;justify-content:space-between;height:calc(100vh - 4px);box-sizing:border-box;';

        const topRow = doc.createElement('div');
        topRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;';
        const modeEl = doc.createElement('span');
        modeEl.textContent = snapshot.modeLabel;
        modeEl.style.cssText = `font-size:12px;font-weight:600;color:${snapshot.accentHex};`;
        const brandEl = doc.createElement('span');
        brandEl.textContent = 'Program Ledger';
        brandEl.style.cssText = 'font-size:11px;color:#7e8b99;';
        topRow.append(modeEl, brandEl);

        const timeEl = doc.createElement('div');
        timeEl.textContent = snapshot.displayText;
        timeEl.style.cssText =
          'font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:44px;font-weight:700;letter-spacing:-0.03em;line-height:1.05;margin:4px 0;';

        const taskEl = doc.createElement('div');
        taskEl.textContent = snapshot.taskTitle || 'Deep focus block';
        taskEl.style.cssText =
          'font-size:12px;color:#94a1ad;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:10px;';

        const btnRow = doc.createElement('div');
        btnRow.style.cssText = 'display:flex;gap:8px;align-items:center;';

        const makeBtn = (label: string, primary = false) => {
          const b = doc.createElement('button');
          b.type = 'button';
          b.textContent = label;
          b.style.cssText = primary
            ? 'flex:1;height:34px;border:none;border-radius:7px;background:#2557d6;color:#fff;font-size:12px;font-weight:600;cursor:pointer;'
            : 'height:34px;padding:0 12px;border:1px solid #2b3544;border-radius:7px;background:#161d27;color:#edf1f5;font-size:12px;font-weight:500;cursor:pointer;';
          return b;
        };

        const pauseBtn = makeBtn(snapshot.isPaused ? 'Resume' : 'Pause');
        pauseBtn.addEventListener('click', () => callbacksRef.current.onTogglePause());

        const relaxBtn = makeBtn('Relax 10m');
        relaxBtn.addEventListener('click', () => callbacksRef.current.onSwitchRelax());

        const doneBtn = makeBtn('Finish', true);
        doneBtn.addEventListener('click', () => callbacksRef.current.onComplete());

        btnRow.append(pauseBtn, relaxBtn, doneBtn);
        root.append(topRow, timeEl, taskEl, btnRow);
        doc.body.append(barWrap, root);

        pipNodesRef.current = { timeEl, modeEl, taskEl, barEl, pauseBtn, relaxBtn };
        setIsFloating(true);
        setFloatMode('doc-pip');

        pipWin.addEventListener('pagehide', () => {
          pipWindowRef.current = null;
          pipNodesRef.current = null;
          setIsFloating(false);
          setFloatMode(null);
        });
        notify('Floating timer pinned on top. Minimize this window anytime to keep it over other apps.');
        return;
      } catch {
        // Fall through to video PiP
      }
    }

    // 2. Video Picture-in-Picture fallback (works on Firefox/Safari/older Chromium)
    if (document.pictureInPictureEnabled) {
      try {
        if (!canvasRef.current) {
          const c = document.createElement('canvas');
          c.width = 380;
          c.height = 180;
          canvasRef.current = c;
        }
        drawCanvasFrame(snapshot);
        if (!videoRef.current) {
          const v = document.createElement('video');
          v.muted = true;
          v.playsInline = true;
          v.style.position = 'fixed';
          v.style.opacity = '0';
          v.style.pointerEvents = 'none';
          v.style.width = '1px';
          v.style.height = '1px';
          document.body.appendChild(v);
          videoRef.current = v;
        }
        const stream = canvasRef.current.captureStream(2);
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        await videoRef.current.requestPictureInPicture();
        setIsFloating(true);
        setFloatMode('video-pip');
        videoRef.current.addEventListener(
          'leavepictureinpicture',
          () => {
            setIsFloating(false);
            setFloatMode(null);
          },
          { once: true },
        );
        notify('Floating timer popped out in Picture-in-Picture.');
        return;
      } catch {
        // Ignore and inform user
      }
    }

    notify('Floating Picture-in-Picture is not available in this browser view. Keep this tab open for audio chimes.');
  }, [snapshot, drawCanvasFrame, notify]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      if (pipWindowRef.current && !pipWindowRef.current.closed) {
        pipWindowRef.current.close();
      }
      if (videoRef.current && videoRef.current.parentNode) {
        videoRef.current.parentNode.removeChild(videoRef.current);
      }
    };
  }, []);

  return {
    supported,
    isFloating,
    openFloating,
    closeFloating,
  };
}
