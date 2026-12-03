import React from 'react';
import { AlertTriangle, Download, RefreshCw } from 'lucide-react';
import { exportFullDatabaseSnapshot, triggerJsonDownload } from '../db/indexedDb';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  exporting: boolean;
  exported: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      exporting: false,
      exported: false,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected runtime error',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Masareefak ErrorBoundary caught:', error);
  }

  handleEmergencyExport = async () => {
    this.setState({ exporting: true });
    try {
      const snapshot = await exportFullDatabaseSnapshot();
      const stamp = new Date().toISOString().slice(0, 10);
      triggerJsonDownload(snapshot, `masareefak-emergency-backup-${stamp}.json`);
      this.setState({ exported: true });
    } catch {
      const fallback = {
        exportedAt: new Date().toISOString(),
        error: this.state.errorMessage,
        note: 'IndexedDB read failed during emergency backup',
      };
      triggerJsonDownload(fallback, `masareefak-emergency-fallback.json`);
    } finally {
      this.setState({ exporting: false });
    }
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        className="app-root-shell flex items-center justify-center p-6"
        role="alert"
      >
        <div className="ios-card w-full max-w-md rounded-3xl p-6 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--tint-red)]/12 text-[var(--tint-red)]">
            <AlertTriangle size={28} aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold text-[var(--label-primary)]">
            حدث خطأ غير متوقع · Something went wrong
          </h1>
          <p className="mt-2 text-sm text-[var(--label-secondary)]">
            بياناتك المالية آمنة في قاعدة البيانات المحلية. يمكنك تصدير نسخة طوارئ JSON الآن أو إعادة تحميل التطبيق.
          </p>
          <p className="mt-1 text-xs text-[var(--label-secondary)]" dir="ltr">
            Your financial records remain safe in local IndexedDB. Export an emergency JSON backup or reload.
          </p>

          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              onClick={this.handleEmergencyExport}
              disabled={this.state.exporting}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--tint-blue)] px-4 py-3 text-sm font-semibold text-white transition-opacity active:opacity-80"
            >
              <Download size={18} aria-hidden="true" />
              <span>
                {this.state.exported
                  ? 'تم تنزيل نسخة الطوارئ · Backup Downloaded'
                  : 'تصدير نسخة طوارئ JSON / Emergency JSON Backup'}
              </span>
            </button>

            <button
              type="button"
              onClick={this.handleReload}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--bg-tertiary)] px-4 py-3 text-sm font-semibold text-[var(--label-primary)] transition-opacity active:opacity-80"
            >
              <RefreshCw size={18} aria-hidden="true" />
              <span>إعادة تحميل · Reload App</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
