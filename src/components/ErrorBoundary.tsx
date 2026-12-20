import React, { Component, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application error caught by boundary:', error);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAFAF8] text-[#141413] flex items-center justify-center px-6">
          <div className="max-w-md w-full bg-white border border-[#E6E3DD] p-10 text-center space-y-5">
            <h1 className="font-serif text-2xl font-normal">Something went wrong</h1>
            <p className="text-sm text-[#66635D] leading-relaxed">
              We encountered a temporary issue while loading the storefront. Please reload the page to continue.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="bg-[#141413] text-white px-6 py-3 text-xs font-medium tracking-wide hover:bg-[#2A2927] transition-colors"
            >
              Reload Storefront
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
