import React, { useRef } from 'react';
import {
  Cloud,
  CloudOff,
  Download,
  FileSpreadsheet,
  HardDriveDownload,
  ListTodo,
  LogOut,
  MonitorSmartphone,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { FocusSession, IndexedLedger, LedgerState, TaskDef } from '../core/types';
import { exportSessionsCSV, fmParseAny } from '../core/focusmeter';
import { resolveTask } from '../core/scheduler';
import { PWAInstallButton } from './PWAInstallButton';
import { GoogleSignInButton } from './GoogleSignInButton';

interface DataModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  tasksToken: string | null;
  state: LedgerState;
  idx: IndexedLedger;
  custom: TaskDef[];
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onOpenMasterPlanSync: () => void;
  onImportSessions: (sessions: FocusSession[]) => Promise<{ added: number; kept: number }>;
  onRestoreBackup: (backup: Partial<LedgerState>) => Promise<void>;
  onResetLocal: () => void;
  notify: (msg: string) => void;
}

function downloadBlob(filename: string, data: string, mime: string) {
  const blob = new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const DataModal: React.FC<DataModalProps> = ({
  open,
  onClose,
  user,
  tasksToken,
  state,
  idx,
  custom,
  onSignIn,
  onSignOut,
  onOpenMasterPlanSync,
  onImportSessions,
  onRestoreBackup,
  onResetLocal,
  notify,
}) => {
  const fmInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const handleFocusmeterFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = fmParseAny(text);
      if (!parsed.sessions.length) {
        notify('No finished sessions were found in that file.');
        return;
      }
      const { added, kept } = await onImportSessions(parsed.sessions);
      notify(
        `Imported ${added} new ${added === 1 ? 'session' : 'sessions'}. ${kept} already stored.`,
      );
      onClose();
    } catch {
      notify('Could not read that Focusmeter file. Export as CSV or JSON from Focusmeter and retry.');
    }
  };

  const handleExportCSV = () => {
    const csv = exportSessionsCSV(idx, (id) => resolveTask(id, custom));
    downloadBlob('program-ledger-log.csv', csv, 'text/csv;charset=utf-8');
    notify('Saved program-ledger-log.csv.');
  };

  const handleExportBackup = () => {
    const payload = JSON.stringify(
      {
        version: 2,
        exportedAt: new Date().toISOString(),
        ...state,
      },
      null,
      2,
    );
    downloadBlob('program-ledger-backup.json', payload, 'application/json;charset=utf-8');
    notify('Saved full ledger backup JSON.');
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as Partial<LedgerState>;
      await onRestoreBackup(parsed);
      onClose();
    } catch {
      notify('Could not read backup JSON file.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="data-modal-title"
        className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-lg border border-[var(--line)] bg-[var(--panel)] p-5 max-h-[88dvh] overflow-y-auto shadow-xl"
      >
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--line)]">
          <h2 id="data-modal-title" className="font-display text-lg font-semibold m-0">
            Sync, Install &amp; Data
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Sync and Data panel"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-md text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--soft)] cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 pt-4">
          {/* Cloud sync across Android & Windows */}
          <div>
            <h3 className="font-display text-sm font-semibold m-0 flex items-center gap-2">
              {user ? (
                <Cloud className="w-4 h-4 text-[var(--good)]" aria-hidden="true" />
              ) : (
                <CloudOff className="w-4 h-4 text-[var(--muted)]" aria-hidden="true" />
              )}
              Android &amp; Windows Cloud Sync
            </h3>
            <p className="text-xs text-[var(--muted)] mt-1 mb-3">
              {user
                ? `Signed in as ${user.email}. Live 50/10 timer, logged time, task slices, and budgets sync in real time across Android and Windows alongside Google Tasks.`
                : 'Currently saving on this device only. Sign in with Google to sync your ledger across Android and Windows and connect Google Tasks.'}
            </p>
            {user ? (
              <div className="flex flex-wrap items-center gap-2">
                {tasksToken && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenMasterPlanSync();
                    }}
                    className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-md bg-[var(--accent)] text-[var(--panel)] text-sm font-semibold hover:opacity-95 cursor-pointer"
                  >
                    <ListTodo className="w-4 h-4" aria-hidden="true" />
                    Sync Master Plan to Google Tasks
                  </button>
                )}
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-md border border-[var(--line)] bg-[var(--panel)] text-sm font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  Sign out
                </button>
              </div>
            ) : (
              <GoogleSignInButton onClick={onSignIn} />
            )}
          </div>

          {/* Install on Android / Windows */}
          <div className="pt-4 border-t border-[var(--line)]">
            <h3 className="font-display text-sm font-semibold m-0 flex items-center gap-2">
              <MonitorSmartphone className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              Install on Android &amp; Windows
            </h3>
            <p className="text-xs text-[var(--muted)] mt-1 mb-3">
              Install Program Ledger as a standalone app with offline caching. On Windows Chrome/Edge, click the install icon in the address bar; on Android Chrome, tap Install App below or Add to Home screen.
            </p>
            <PWAInstallButton />
          </div>

          {/* Focusmeter & Portable Backups */}
          <div className="pt-4 border-t border-[var(--line)] space-y-2.5">
            <h3 className="font-display text-sm font-semibold m-0">Import &amp; Export</h3>
            <p className="text-xs text-[var(--muted)] m-0">
              Import Focusmeter exports directly, export your focus log to CSV, or move a full JSON backup between devices.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => fmInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-3 py-2 rounded-md border border-[var(--line)] bg-[var(--soft)] text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
              >
                <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                Import Focusmeter CSV/JSON
              </button>

              <button
                type="button"
                onClick={handleExportCSV}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-3 py-2 rounded-md border border-[var(--line)] bg-[var(--soft)] text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
                Export Log as CSV
              </button>

              <button
                type="button"
                onClick={handleExportBackup}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-3 py-2 rounded-md border border-[var(--line)] bg-[var(--soft)] text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                Save Full Backup (JSON)
              </button>

              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-3 py-2 rounded-md border border-[var(--line)] bg-[var(--soft)] text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
              >
                <HardDriveDownload className="w-4 h-4 shrink-0" aria-hidden="true" />
                Restore Backup (JSON)
              </button>
            </div>

            {!user && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetLocal();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] hover:text-[var(--bad)] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Reset local starter data
                </button>
              </div>
            )}

            <input
              ref={fmInputRef}
              type="file"
              accept=".csv,.json,text/csv,application/json"
              onChange={handleFocusmeterFile}
              hidden
            />
            <input
              ref={backupInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleRestoreFile}
              hidden
            />
          </div>
        </div>
      </div>
    </div>
  );
};
