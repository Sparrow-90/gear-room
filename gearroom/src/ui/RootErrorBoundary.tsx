import { Component, type ReactNode } from 'react';
import './shared.css';
import './RootErrorBoundary.css';

/** localStorage key of the persisted demo data (`persist` name in useGearStore; not imported so a broken store can't break this). */
const STORAGE_KEY = 'gearroom-poc';

interface Props {
  children: ReactNode;
  /** Reloads the page; injectable for tests. */
  reload?: () => void;
}

/**
 * Last line of defence around the whole app: instead of a white screen, a message and a way out — clear the demo
 * data (the usual culprit is a corrupt save) and reload.
 */
export class RootErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Gear Room crashed; showing the reset screen.', error);
  }

  private reset = () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Storage may be blocked; reloading is still the best we can do.
    }
    (this.props.reload ?? (() => location.reload()))();
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="root-error" role="alert">
        <h1 className="root-error__title">Coś poszło nie tak.</h1>
        <button type="button" className="btn btn--primary" onClick={this.reset}>
          Wyczyść dane demo i odśwież
        </button>
      </main>
    );
  }
}
