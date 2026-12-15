import { Component, ErrorInfo, Fragment, ReactNode } from 'react';

// Safety net: if rendering throws, show a calm fallback instead of a blank screen.
// Nothing changes while no error is thrown. Stored data is never touched here.

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  attempt: number; // bumped on retry so the whole tree is mounted again from scratch
}

export default class ErrorBoundary extends Component<Props, State> {
  // react has no type declarations in this project (no @types/react): declare what is used
  declare props: Readonly<Props>;
  state: State = { hasError: false, attempt: 0 };

  static getDerivedStateFromError(): Partial<State> {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Only the message: no stored data is logged
    console.error('Erreur inattendue :', error.message, info.componentStack);
  }

  handleRetry = () => {
    const self = this as unknown as { setState: (update: (s: State) => State) => void };
    self.setState((s) => ({ hasError: false, attempt: s.attempt + 1 }));
  };

  render() {
    if (!this.state.hasError) {
      // Keyed fragment (no extra DOM node): a retry remounts the children with a fresh state
      return <Fragment key={this.state.attempt}>{this.props.children}</Fragment>;
    }
    return (
      <div
        role="alert"
        className="min-h-screen flex items-center justify-center p-6 text-center"
        style={{ backgroundColor: 'var(--bg-app, #161311)', color: 'var(--text-primary, #f7eee4)' }}
      >
        <div
          className="w-full max-w-sm rounded-sheet p-6 border"
          style={{ backgroundColor: 'var(--bg-card, #211b17)', borderColor: 'var(--border-subtle, rgba(224,192,160,0.12))' }}
        >
          <h1 className="text-lg font-bold mb-2">Un problème est survenu</h1>
          <p className="text-sm mb-5" style={{ color: 'var(--text-secondary, #ab9a8a)' }}>
            L'application a rencontré une erreur inattendue. Tes données n'ont pas été modifiées.
          </p>
          <button
            type="button"
            onClick={this.handleRetry}
            className="w-full h-control-lg rounded-control text-white font-bold text-sm cursor-pointer"
            style={{ background: 'var(--accent-gradient, linear-gradient(135deg, #c05a3e 0%, #d97706 100%))' }}
          >
            Réessayer
          </button>
        </div>
      </div>
    );
  }
}
