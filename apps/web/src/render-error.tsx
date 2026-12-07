import { Component, type ReactNode } from 'react';

export class RenderError extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    window.ducklingBoot?.ready();
  }
  render() {
    if (!this.state.failed) return this.props.children;
    const german = navigator.language.startsWith('de');
    return (
      <main className="access-page">
        <section className="access-card" role="alert">
          <h1>
            {german ? 'Die Seite konnte nicht geladen werden.' : 'The page could not be loaded.'}
          </h1>
          <p>
            {german
              ? 'Bitte lade die Seite erneut. Deine gespeicherte Bestellung bleibt erhalten.'
              : 'Please reload the page. Your saved order will be kept.'}
          </p>
          <button className="primary" onClick={() => location.reload()}>
            {german ? 'Seite neu laden' : 'Reload page'}
          </button>
        </section>
      </main>
    );
  }
}
