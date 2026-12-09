import React from 'react';
import { formatFriendlyFirestoreError } from '../engine/gameRules';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: formatFriendlyFirestoreError(error, 'Unexpected application error.'),
    };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#000000] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-[var(--gold2)]/30 bg-[var(--panel2)] p-6 space-y-3 text-center">
            <h1 className="text-lg font-extrabold text-[var(--gold2)]">This screen hit a problem</h1>
            <p className="text-xs text-white/70 break-words">{this.state.message}</p>
            <p className="text-xs text-white/50">Reload the app to continue. Your progress is saved.</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-gold px-5 py-2 text-xs font-bold cursor-pointer"
            >
              Reload app
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
