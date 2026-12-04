// One plugin's page: what it adds and where, what it can reach line by line, who made it, its
// version and, once it's on this PC, where its files are. Opens like an app's page (grows from the
// row, Esc goes back, focus returns to the row).
import { useEffect, useRef, type CSSProperties } from "react";
import { accessLines, slotLabel } from "../store/model";
import { PluginIcon } from "../store/PluginIcon";
import { asksAgain, fixText, MAKER_LINE, REACHES_NOTHING } from "../store/storeUi";
import type { StorePlugin } from "../store/types";
import type { PluginsCtl } from "../store/usePluginsController";
import { PluginPill } from "./PluginPill";

const SIZE_LABEL = { small: "Small", wide: "Wide" } as const;

export function PluginDetail({
  p,
  ctl,
  origin,
  backLabel,
  onBack,
}: {
  p: StorePlugin;
  ctl: PluginsCtl;
  origin?: { x: number; y: number } | null;
  backLabel: string;
  onBack: () => void;
}) {
  const back = useRef<HTMLButtonElement>(null);
  const info = ctl.info(p);
  const status = ctl.status(p);
  const lines = accessLines(p.manifest);
  const category = ctl.catalog.categories.find((c) => c.id === p.category)?.title;

  useEffect(() => {
    back.current?.focus({ preventScroll: true });
  }, [p.id]);

  // Esc goes back from anywhere on the page, unless a pop-out or menu took the key first.
  const popoverOpen = ctl.popoverOpen;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || popoverOpen) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest?.(".la-floating")) return;
      e.preventDefault();
      onBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onBack, popoverOpen]);

  const style = origin ? ({ ["--la-origin-x"]: `${Math.round(origin.x * 100)}%`, ["--la-origin-y"]: `${Math.round(origin.y * 100)}%` } as CSSProperties) : undefined;
  return (
    <div className="la-detail la-pdetail" style={style} data-plugin-id={p.id}>
      <button ref={back} className="la-back" data-weight="light" onClick={onBack}>
        ← {backLabel} <kbd>Esc</kbd>
      </button>
      <div className="la-detail-top">
        <PluginIcon icon={p.icon} size={72} />
        <div className="la-detail-head">
          <h2 className="la-detail-name">{p.manifest.name}</h2>
          <div className="la-detail-by">
            {MAKER_LINE[p.trust]}
            {p.trust !== "campton" && p.maker ? ` · by ${p.maker}` : ""}
          </div>
          <div className="la-detail-pitch">{p.tagline}</div>
          <div className="la-chips">
            {category && <span className="la-chip">{category}</span>}
            <span className="la-chip">Plugin for Lens</span>
            {status === "on" && <span className="la-chip la-chip-on">On</span>}
          </div>
        </div>
        <div className="la-detail-pill">
          <PluginPill p={p} ctl={ctl} onFix={() => ctl.repair(p)} />
        </div>
      </div>
      {status === "broken" && (
        <div className="la-note" role="status">
          <span className="la-note-title">{p.manifest.name} needs fixing</span>
          <span>{fixText(info?.error, !p.html)}</span>
        </div>
      )}
      {ctl.error?.id === p.id && status !== "broken" && (
        <div className="la-note" role="status">
          <span>{ctl.error.text}</span>
        </div>
      )}
      <div className="la-detail-grid">
        <section className="la-section">
          <div className="la-label">What it does</div>
          <p className="la-p">{p.manifest.description}</p>
          <div className="la-label">Where it shows</div>
          <p className="la-p">
            {slotLabel(p.manifest)}
            {p.manifest.slot === "widgets" ? ", and the dashboard in Lens Browser" : ""}
          </p>
          <div className="la-label">What it can reach</div>
          {lines.length ? (
            <ul className="la-reach la-reach-page">
              {lines.map((l) => (
                <li key={l.permission}>
                  <span className="la-reach-label">{l.label}</span>
                  <span className="la-reach-detail">
                    {l.detail}
                    {asksAgain(l) ? ` ${asksAgain(l)}.` : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="la-p">{REACHES_NOTHING}</p>
          )}
        </section>
        <section className="la-section" aria-label={`About ${p.manifest.name}`}>
          <div className="la-label">About</div>
          <dl className="la-facts">
            <dt>Made by</dt>
            <dd>{p.trust === "campton" ? "Campton" : p.maker || "Unknown"}</dd>
            <dt>Version</dt>
            <dd className="la-num">{p.manifest.version}</dd>
            <dt>Size</dt>
            <dd>{SIZE_LABEL[p.size]}</dd>
            <dt>On this PC</dt>
            <dd>{status === "available" ? "Not yet" : status === "on" ? "On" : status === "off" ? "Off" : "Needs fixing"}</dd>
            {info?.path && (
              <>
                <dt>Folder</dt>
                <dd className="la-path">
                  {/* Breaks only after a folder separator, never inside a name. */}
                  {info.path.split(/(?<=[\\/])/).map((part, i) => (
                    <span key={i}>
                      {part}
                      <wbr />
                    </span>
                  ))}
                </dd>
              </>
            )}
          </dl>
          <p className="la-fine">
            {p.trust === "campton"
              ? "Ships inside Lens, in the same signed release. A new version arrives with a Lens update."
              : "Added by hand on this PC. Lens hasn't read it, and it still reaches only what is listed here."}
          </p>
        </section>
      </div>
    </div>
  );
}
