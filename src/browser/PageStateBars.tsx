// What the bar above a page says when the page itself can't: it isn't answering, or the page
// beside it has gone. A page is only called crashed when the engine says so (view.crashed); one
// that is busy, or waits in a box of its own ("Leave site?", print preview), stays on screen.
import { CircleAlert } from "lucide-react";
import { hostOf } from "./model";

/** How many asks in a row a page leaves unanswered before Lens says so. Each waits about a second. */
export const QUIET_ASKS = 5;

export function QuietPageBar({ url, onReload, onClose }: { url: string; onReload(): void; onClose(): void }) {
  return (
    <div className="lb-perm-bar" role="status">
      <span className="lb-perm-icon" aria-hidden><CircleAlert size={14} /></span>
      <span className="lb-perm-text">
        <strong>{hostOf(url)}</strong> isn't answering. It may be busy, or have a question open on the page.
      </span>
      <span className="lb-push" />
      <button data-weight="medium" className="lb-btn lb-btn-sm" onClick={onReload}>Reload</button>
      <button data-weight="heavy" className="lb-btn lb-btn-sm lb-btn-primary" onClick={onClose}>Wait</button>
    </div>
  );
}

export function BesideGoneBar({ title, onReload }: { title: string; onReload(): void }) {
  return (
    <div className="lb-perm-bar" role="status">
      <span className="lb-perm-icon" aria-hidden><CircleAlert size={14} /></span>
      <span className="lb-perm-text">
        The page beside this one, <strong>{title}</strong>, crashed.
      </span>
      <span className="lb-push" />
      <button data-weight="heavy" className="lb-btn lb-btn-sm lb-btn-primary" onClick={onReload}>Reload it</button>
    </div>
  );
}
