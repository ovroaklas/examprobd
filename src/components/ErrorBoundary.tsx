import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected application error',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#091122] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#0f1b33] border border-slate-700/60 rounded-2xl p-6 space-y-4">
            <h1 className="text-xl font-extrabold text-rose-300">অ্যাপ্লিকেশনে একটি ত্রুটি ঘটেছে</h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              ডাটাবেজ বা পেজ লোড করার সময় সমস্যা হয়েছে। অনুগ্রহ করে পেজটি রিলোড করুন।
            </p>
            <div className="p-3 rounded-xl bg-[#091122] border border-slate-800 text-xs font-mono text-slate-400 break-all max-h-40 overflow-y-auto">
              {this.state.errorMessage}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors"
            >
              পেজ রিলোড করুন
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
