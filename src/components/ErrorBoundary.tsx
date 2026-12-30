import { Component, type ReactNode } from 'react';
import { Button } from './ui';

/** Keeps the menu usable when one page breaks, for example when a new version replaced its file. Reset it with `key`. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="flex flex-col items-center justify-center py-20 px-6 text-center">
        <h2 className="text-base font-600 text-slate-900">This page could not be shown</h2>
        <p className="mt-1 mb-4 text-sm text-slate-500">The application may have been updated. Reload to get the current version.</p>
        <Button variant="primary" onClick={() => window.location.reload()}>Reload</Button>
      </div>
    );
  }
}
