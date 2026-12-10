// Small pieces the forum website's pages share: faces, board marks, badges, the Lens ID sheet and
// the house rules. Styles: forum.css (fs-*), on the site's own colours (css/site.css).
import React, { useEffect, useRef, useState } from "react";
import { ROLE_LABELS, type Role } from "../../../../src/forum/model";
import { cleanPicture, colorFor, initialsOf, PICTURE_COLORS, type Picture } from "../../../../src/identity/picture";

/** Each board's colour mark, matching the app's boards (tools/lens-server/src/forum.mjs DEFAULT_BOARDS). */
export const BOARD_COLORS: Record<string, string> = { news: "#c084fc", help: "#38bdf8", desks: "#ff9f43", themes: "#ff5f6d", plugins: "#3ddc97", ideas: "#ffd43b", browser: "#818cf8", lounge: "#a1a1aa" };
export const boardColor = (id: string) => BOARD_COLORS[id] ?? "#a1a1aa";

export const Face: React.FC<{ name: string; picture?: Picture | null | unknown; size?: number }> = ({ name, picture, size = 32 }) => {
  const p = cleanPicture(picture ?? null);
  const style = { width: size, height: size, fontSize: Math.round(size * 0.38) } as React.CSSProperties;
  if (p?.kind === "photo") return <img className="fs-face" src={p.data} alt="" width={size} height={size} style={style} />;
  return (
    <span className="fs-face" aria-hidden="true" style={{ ...style, background: p?.kind === "color" ? p.color : colorFor(name) }}>
      {initialsOf(name)}
    </span>
  );
};

export const Dot: React.FC<{ board: string; size?: number }> = ({ board, size = 9 }) => <span className="fs-dot" aria-hidden="true" style={{ width: size, height: size, background: boardColor(board) }} />;

export const RoleBadge: React.FC<{ role: Role }> = ({ role }) => {
  const label = ROLE_LABELS[role];
  return label ? <span className={`fs-role fs-role-${role}`}>{label}</span> : null;
};

export const Icon = {
  search: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>,
  plus: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>,
  check: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>,
  pin: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 4h6l-1 6 4 3v2H6v-2l4-3z" /><path d="M12 15v6" /></svg>,
  lock: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>,
  poll: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M5 20V10M12 20V4M19 20v-7" /></svg>,
  bell: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10.3 20a1.9 1.9 0 0 0 3.4 0" /></svg>,
  bookmark: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z" /></svg>,
  link: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></svg>,
  reply: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>,
  quote: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 7h4v6H5V9a2 2 0 0 1 2-2zM15 7h4v6h-6V9a2 2 0 0 1 2-2z" /><path d="M9 13c0 2-1 3-3 4M17 13c0 2-1 3-3 4" /></svg>,
  flag: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 21V4h11l-1.5 4L16 12H5" /></svg>,
  clock: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>,
  trend: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8" /><path d="M15 7h6v6" /></svg>,
  ask: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /></svg>,
  shield: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /></svg>,
  person: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>,
  bug: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="7" y="7" width="10" height="13" rx="5" /><path d="M9 7a3 3 0 0 1 6 0M12 11v9M7 12H3M21 12h-4M7 16l-3 2M17 16l3 2" /></svg>,
};

/** A native modal dialog: focus stays inside, Escape closes it, the page behind is inert. */
export const Sheet: React.FC<{ open: boolean; onClose: () => void; label: string; children: React.ReactNode; wide?: boolean }> = ({ open, onClose, label, children, wide }) => {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className={`fs-sheet${wide ? " fs-sheet-wide" : ""}`} aria-label={label} onClose={onClose} onCancel={onClose}>
      {open ? children : null}
    </dialog>
  );
};

export const RULES: [string, string][] = [
  ["Be decent.", "Disagree with ideas, not people. No insults, harassment, hate or threats."],
  ["Stay on Lens.", "Help, desks, looks, plugins, ideas. The Lounge is for everything else, within these rules."],
  ["No spam.", "No ads, referral links or the same post in several boards. Sharing your own Lens theme or plugin is welcome."],
  ["Nothing illegal or unsafe.", "No pirated software, malware, or instructions meant to harm people or their PCs."],
  ["Keep private things private.", "Don't post anyone's personal details, yours included. Check screenshots and logs for names, addresses and keys before you post."],
  ["One person, one Lens ID.", "Don't make extra IDs to get around a limit or a time-out."],
  ["Post only what is yours to share.", "You keep your rights to what you write. By posting you let Lens show it on the forum, in the app and on the website."],
];

export const Rules: React.FC = () => (
  <>
    <ol className="fs-rules">
      {RULES.map(([b, t]) => (
        <li key={b}>
          <strong>{b}</strong> {t}
        </li>
      ))}
    </ol>
    <p className="fs-fine">If something is wrong, press Report on the post. Only moderators see who reported. Moderators can hide or move a post, close a topic and give a time-out. The forum is for people 18 and older.</p>
  </>
);

/** Making a Lens ID in this browser: a name, a colour, and a yes to the house rules. */
export const MakeId: React.FC<{ onMade: (name: string, picture: Picture) => Promise<void>; onCancel: () => void; supported: boolean }> = ({ onMade, onCancel, supported }) => {
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(PICTURE_COLORS[1]);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const ok = name.trim().length >= 2 && agree && supported && !busy;
  const make = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ok) return;
    setBusy(true);
    setProblem("");
    try {
      await onMade(name.trim().slice(0, 40), { kind: "color", color });
    } catch (err) {
      setProblem(String((err as Error)?.message ?? err));
      setBusy(false);
    }
  };
  return (
    <form className="fs-makeid" onSubmit={make}>
      <h2>Make your Lens ID</h2>
      <p className="fs-muted">A Lens ID is a key, not an account. No email, no password. Your name and colour show on your posts.</p>
      {!supported ? <p className="fs-problem" role="alert">This browser can't keep a Lens ID. Try a recent Chrome, Edge, Firefox or Safari.</p> : null}
      <label className="fs-label" htmlFor="fs-id-name">Name to show</label>
      <input id="fs-id-name" className="fs-input" type="text" autoComplete="nickname" maxLength={40} placeholder="Your name or a nickname" value={name} onChange={(e) => setName(e.target.value)} />
      <fieldset className="fs-colors">
        <legend className="fs-label">Colour</legend>
        {PICTURE_COLORS.slice(1).map((c) => (
          <label key={c} className="fs-swatch" style={{ background: c }}>
            <input type="radio" name="fs-id-color" value={c} checked={color === c} onChange={() => setColor(c)} />
            <span className="fs-sr">{c}</span>
          </label>
        ))}
      </fieldset>
      <details className="fs-rules-box">
        <summary>House rules</summary>
        <Rules />
      </details>
      <label className="fs-check">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        <span>I'm 18 or older and I agree to the house rules.</span>
      </label>
      <p className="fs-fine">The key stays in this browser and can't be copied out. If you clear this site's data, the ID is gone for good. Lens on your PC has its own ID; joining the two comes later.</p>
      {problem ? <p className="fs-problem" role="alert">{problem}</p> : null}
      <div className="fs-row-end">
        <button type="button" className="fs-btn" onClick={onCancel}>Not now</button>
        <button type="submit" className="fs-btn fs-primary" disabled={!ok}>{busy ? "Making it…" : "Make my Lens ID"}</button>
      </div>
    </form>
  );
};

/** One line for a problem the server reported, in its own words when it gave some. */
export const problemText = (err: unknown): string => {
  const e = err as { message?: string; code?: string; status?: number };
  if (e?.code === "offline") return "Can't reach the forum right now. Check your connection and try again.";
  if (e?.code === "slow-down" || e?.status === 429) return e.message && e.message !== e.code ? e.message : "That's a lot at once. Try again in a little while.";
  return e?.message && e.message !== e.code ? e.message : "Something went wrong. Try again.";
};
