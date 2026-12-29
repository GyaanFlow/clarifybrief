import { Component, type ReactNode } from "react";

/** Without this, one unexpected error or a damaged draft would leave an empty page. */
export class Crash extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError = () => ({ broken: true });

  render() {
    if (!this.state.broken) return this.props.children;
    const startAgain = () => {
      try { localStorage.removeItem("clarifybrief-draft-1"); } catch { /* Storage is blocked, so nothing was saved. */ }
      location.reload();
    };
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <h1 className="title">Something broke on this page</h1>
        <p className="mt-3 text-lg text-soft">Reload it first. If that does not help, start again without the saved draft.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button className="btn-main" onClick={() => location.reload()}>Reload the page</button>
          <button className="btn-plain" onClick={startAgain}>Delete the draft and start again</button>
        </div>
      </main>
    );
  }
}
