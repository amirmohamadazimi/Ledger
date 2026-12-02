import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Unexpected error in Program Ledger.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Program Ledger boundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh flex items-center justify-center p-6 bg-[var(--bg)] text-[var(--ink)]">
          <div className="max-w-md w-full rounded-lg border border-[var(--line)] bg-[var(--panel)] p-6">
            <h1 className="font-display text-xl font-bold m-0">Something went wrong</h1>
            <p className="text-sm text-[var(--muted)] mt-2 mb-4 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-md text-sm font-semibold bg-[var(--accent)] text-[var(--panel)] cursor-pointer"
            >
              Reload Program Ledger
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
