// The plugin pill: Add → (one anchored pop-out when there is something to agree to) → On, a switch
// whose "⋯" holds Turn off, Remove and Details. Off says "Turn on"; a plugin whose files fail the
// checks says "Fix". Same pill, menu and pop-out as the app pill (ActionPill), no new style.
import { Ellipsis, Trash2 } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { accessLines, PILL_LABEL, slotLabel } from "../store/model";
import { PluginIcon } from "../store/PluginIcon";
import { asksAgain, MAKER_LINE, REACHES_NOTHING } from "../store/storeUi";
import type { StorePlugin } from "../store/types";
import type { PluginPopover, PluginsCtl } from "../store/usePluginsController";
import { Floating, Ring, usePillMenu } from "./ActionPill";

/** The one confirmation for a plugin, anchored to its pill: what it adds and what it can reach. */
export function PluginConfirm({ p, mode, onConfirm, onClose }: { p: StorePlugin; mode: PluginPopover["mode"]; onConfirm: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>(".la-btn-primary")?.focus();
  }, []);
  const name = p.manifest.name;
  const lines = accessLines(p.manifest);
  const verb = mode === "remove" ? "Remove" : "Add";
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
    }
  };
  return (
    <div ref={ref} className="la-pop la-plugin-pop" role="dialog" aria-label={`${verb} ${name}`} onKeyDown={keys} onClick={(e) => e.stopPropagation()}>
      <div className="la-pop-head">
        <PluginIcon icon={p.icon} size={28} />
        <div className="la-pop-title">
          <span>{name}</span>
          <span className="la-pop-sub">{MAKER_LINE[p.trust]}</span>
        </div>
      </div>
      {mode === "remove" ? (
        <p className="la-p">It came from a file, so the store can't add it back. You'd need the file again.</p>
      ) : (
        <div className="la-reach-block">
          <div className="la-reach-head">Where it shows</div>
          <div className="la-reach-value">{slotLabel(p.manifest)}</div>
          <div className="la-reach-head">What it can reach</div>
          {lines.length ? (
            <ul className="la-reach">
              {lines.map((l) => (
                <li key={l.permission}>
                  <span className="la-reach-label">{l.label}</span>
                  <span className="la-reach-detail">{asksAgain(l) ?? l.detail}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="la-reach-value">{REACHES_NOTHING}</div>
          )}
        </div>
      )}
      <div className="la-pop-actions">
        <button className="la-btn" data-weight="medium" onClick={onClose}>
          Cancel <kbd>Esc</kbd>
        </button>
        <button className={`la-btn la-btn-primary${mode === "remove" ? " la-btn-danger" : ""}`} data-weight="heavy" onClick={onConfirm}>
          {verb} <kbd>⏎</kbd>
        </button>
      </div>
    </div>
  );
}

/** The pill's main press, also Ctrl+Enter on a row. */
export function pressPlugin(p: StorePlugin, ctl: PluginsCtl, onFix: () => void): void {
  if (ctl.busy) return;
  switch (ctl.pill(p)) {
    case "add":
      return ctl.askAdd(p);
    case "turnOn":
      return void ctl.turnOn(p);
    case "on":
      return void ctl.turnOff(p);
    case "fix":
      return onFix();
  }
}

export function PluginPill({ p, ctl, onDetails, onFix }: { p: StorePlugin; ctl: PluginsCtl; onDetails?: () => void; onFix: () => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const { open, setOpen, more, menuRef, menuKeys } = usePillMenu();
  const kind = ctl.pill(p);
  const busy = ctl.busy === p.id;
  const name = p.manifest.name;
  const label = PILL_LABEL[kind];
  const pop = ctl.popoverFor(p);
  const onThisPc = kind !== "add";
  const hasMenu = !!onDetails || onThisPc;
  const tone = kind === "add" ? "la-pill-get" : kind === "on" ? "la-pill-on" : kind === "fix" ? "la-pill-retry" : "la-pill-turnOn";
  return (
    <div ref={wrap} className="la-pill-wrap la-pill-wrap-plugin" onClick={(e) => e.stopPropagation()}>
      <button
        className={`la-pill la-pill-plugin ${tone}${busy ? " is-busy" : ""}`}
        data-weight={kind === "on" ? "medium" : "heavy"}
        data-pending={busy ? "" : undefined}
        aria-busy={busy || undefined}
        disabled={!!ctl.busy && !busy}
        {...(kind === "on" ? { role: "switch", "aria-checked": true } : {})}
        aria-label={`${label} ${name}`}
        aria-haspopup={kind === "add" && p.manifest.permissions.length ? "dialog" : undefined}
        aria-expanded={pop ? true : undefined}
        onClick={() => !busy && pressPlugin(p, ctl, onFix)}
      >
        {busy ? (
          <>
            <Ring pct={null} />
            <span className="la-sr">Working</span>
          </>
        ) : (
          <>
            {kind === "on" && <span className="la-pill-knob" aria-hidden="true" />}
            {label}
          </>
        )}
      </button>
      {hasMenu && (
        <button ref={more} className="la-pill-more" data-weight="medium" aria-label={`More for ${name}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <Ellipsis size={14} />
        </button>
      )}
      {open && (
        <Floating anchor={wrap} width={180} onClose={() => setOpen(false)}>
          <div ref={menuRef} className="la-menu" role="menu" aria-label={`More for ${name}`} onKeyDown={menuKeys}>
            {kind === "on" && (
              <button role="menuitem" data-weight="light" onClick={() => (setOpen(false), void ctl.turnOff(p))}>
                Turn off
              </button>
            )}
            {onThisPc && (
              <button role="menuitem" data-weight="light" className="la-menu-danger" onClick={() => (setOpen(false), ctl.remove(p))}>
                <Trash2 size={13} /> Remove
              </button>
            )}
            {onDetails && (
              <button role="menuitem" data-weight="light" onClick={() => (setOpen(false), onDetails())}>
                Details
              </button>
            )}
          </div>
        </Floating>
      )}
      {pop && (
        <Floating anchor={wrap} width={300} onClose={ctl.closePopover}>
          <PluginConfirm p={p} mode={pop.mode} onConfirm={() => (pop.mode === "remove" ? void ctl.removeNow(p) : void ctl.add(p))} onClose={ctl.closePopover} />
        </Floating>
      )}
    </div>
  );
}
