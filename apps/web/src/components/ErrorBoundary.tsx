import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  override state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // Hook point for external error reporting (e.g. Sentry)
    console.error('ErrorBoundary caught render error:', error, info.componentStack);
  }

  private handleReset = () => {
    this.setState({ hasError: false });
  };

  override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="max-w-lg mx-auto my-12 ticket p-8 text-center space-y-4"
        >
          <div className="w-12 h-12 rounded-card bg-stop/10 border border-stop/40 text-stop flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-text">
            This show hit a snag
          </h1>
          <p className="text-sm text-text-dim leading-relaxed">
            Something unexpected happened while rendering this view. You can try
            reloading this section or return to the events bill.
          </p>
          <div className="pt-2 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-input bg-accent text-accent-ink font-semibold text-sm hover:brightness-110 transition"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Try again</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
