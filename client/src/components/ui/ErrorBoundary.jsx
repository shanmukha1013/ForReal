import React from 'react';
import { Button } from './Button';

// Catches render errors so one broken component never blanks the whole app.
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null, resetKey: props.resetKey };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  // Clear the error when the route (resetKey) changes.
  static getDerivedStateFromProps(props, state) {
    if (props.resetKey !== state.resetKey) {
      return { error: null, resetKey: props.resetKey };
    }
    return null;
  }

  componentDidCatch(error, info) {
    if (import.meta.env.DEV) {
      console.error('UI error boundary caught:', error, info);
    }
  }

  render() {
    if (!this.state.error) return this.props.children;

    // Lazy-loaded chunks can disappear after a new deploy: reloading fetches
    // the new build.
    const isChunkError = /dynamically imported module|Loading chunk|Importing a module script/i.test(
      this.state.error?.message || ''
    );

    return (
      <div role="alert" className="mx-auto max-w-lg px-6 py-20 text-center">
        <h2 className="text-2xl">
          {isChunkError ? 'ForReal has been updated' : 'This part of the page failed to load'}
        </h2>
        <p className="mx-auto mt-2 max-w-sm text-muted">
          {isChunkError
            ? 'Reload the page to get the latest version.'
            : 'Nothing you posted has been lost. Try again, or go back to the start.'}
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Button onClick={() => (isChunkError ? window.location.reload() : this.setState({ error: null }))}>
            {isChunkError ? 'Reload' : 'Try again'}
          </Button>
          <Button to="/" variant="secondary">Go home</Button>
        </div>
      </div>
    );
  }
}
