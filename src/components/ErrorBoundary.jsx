'use client';
import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { useTranslation } from '@/i18n/LanguageProvider.jsx';

class ErrorBoundaryInner extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error',
    };
  }

  componentDidCatch(error, info) {
    if (process.env.NODE_ENV !== 'production') {
      console.error('[ErrorBoundary]', error, info?.componentStack);
    }
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="m-4 bg-white border border-rose-200 rounded-2xl p-6 shadow-sm text-center space-y-3 max-w-lg mx-auto"
        >
          <div className="w-11 h-11 rounded-full bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-bold text-[#18181B]">
            {this.props.title}
          </h2>
          <p className="text-xs text-[#52525B] leading-relaxed">
            {this.props.body}
          </p>
          <button
            type="button"
            onClick={this.handleReset}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-[#075B35] hover:bg-[#063B25] text-white text-xs font-semibold shadow-sm"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>{this.props.retryLabel}</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function ErrorBoundary({ children, onReset, resetKey = null }) {
  const { t } = useTranslation();
  return (
    <ErrorBoundaryInner
      key={resetKey}
      onReset={onReset}
      title={t('errors.boundaryTitle')}
      body={t('errors.boundaryBody')}
      retryLabel={t('common.retry')}
    >
      {children}
    </ErrorBoundaryInner>
  );
}
