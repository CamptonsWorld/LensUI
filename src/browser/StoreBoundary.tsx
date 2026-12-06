// The Lens Store runs inside the browser frame; if it fails to draw, only its card says so and the
// rest of the browser (tabs, pages, chats) keeps working.
import React from "react";

interface Props {
  onBack(): void;
  children: React.ReactNode;
}

export class StoreBoundary extends React.Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    console.error("[Lens Browser] The Lens Store failed to draw:", error);
  }

  render(): React.ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="lb-start" role="alert">
        <h1>The Lens Store didn't open</h1>
        <p className="lb-dim">Your tabs are fine. Try again, or go back to them.</p>
        <div className="lb-store-fail">
          <button data-weight="medium" className="lb-btn" onClick={() => this.setState({ failed: false })}>Try again</button>
          <button data-weight="medium" className="lb-btn" onClick={this.props.onBack}>Back to tabs</button>
        </div>
      </div>
    );
  }
}
