import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

const hasArrayChanged = (a = [], b = []) =>
  a.length !== b.length || a.some((item, i) => !Object.is(item, b[i]));

export class ErrorBoundary extends React.Component {
  state = { hasError: false, error: null };

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary menangkap error:', error, errorInfo.componentStack);
    this.props.onError?.(error, errorInfo);
  }

  componentDidUpdate(prevProps) {
    if (
      this.state.hasError &&
      hasArrayChanged(prevProps.resetKeys, this.props.resetKeys)
    ) {
      this.setState({ hasError: false, error: null });
    }
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    const { hasError, error } = this.state;
    const { fallback, children } = this.props;

    if (!hasError) return children;

    if (typeof fallback === 'function') {
      return fallback(error, this.handleReload);
    }
    if (fallback) return fallback;

    return (
      <div
        role="alert"
        className="bg-surface border-2 border-tomato/30 rounded-3xl p-6 shadow-(--shadow-card) flex flex-col items-start gap-3"
      >
        <div className="flex items-center gap-2 text-status-alpha-text font-extrabold text-base">
          <AlertCircle className="w-5 h-5" />
          <span>Terjadi Kesalahan</span>
        </div>
        <p className="text-sm text-ink-soft">
          {error?.message || 'Halaman gagal dimuat. Silakan coba muat ulang.'}
        </p>
        <button
          type="button"
          onClick={this.handleReload}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-ink text-white text-sm font-bold shadow-(--shadow-btn) hover:bg-ink-soft transition-all cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Muat Ulang</span>
        </button>
      </div>
    );
  }
}
