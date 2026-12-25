// Settings › Help & Feedback › Open source: who Lens is built on. The numbers, the licence mix, the
// projects people know (with what each does in Lens), a search over every project in the build,
// the full licence texts, and the credits reel. Data: src/credits/credits.json, written by
// tools/credits/gen.mjs from the lock files. The website's Credits page reads the same file.
import React, { useMemo, useState } from "react";
import { ArrowUpRight, Clapperboard, FileText, Search } from "lucide-react";
import { openExternal } from "../ai/open";
import data from "./credits.json";
import { BUDDY_ON } from "../features";
import { filterProjects, licenceShares, shownCredits, type Credits } from "./model";
import { playCredits } from "./reel";
import "./credits.css";

const credits = shownCredits(data as unknown as Credits, BUDDY_ON);
const fmt = (n: number) => n.toLocaleString();
const SHOW = 24;

export const CreditsPanel: React.FC = () => {
  const [q, setQ] = useState("");
  const [lic, setLic] = useState("");
  const [all, setAll] = useState(false);
  const [texts, setTexts] = useState<string | null>(null);
  const shares = useMemo(() => licenceShares(credits), []);
  const found = useMemo(() => filterProjects(credits.projects, q, lic === "Other" ? "" : lic), [q, lic]);
  const shown = all || q ? found : found.slice(0, SHOW);
  const { counts } = credits;
  // The licence bar is drawn in package units, with a hairline gap between families.
  const barTotal = shares.reduce((t, s) => t + s.n, 0);
  const barGap = barTotal / 400;
  const barX = shares.map((_, i) => shares.slice(0, i).reduce((t, s) => t + s.n, 0));

  const openTexts = () => {
    if (texts) return setTexts(null);
    fetch("/credits/THIRD_PARTY_LICENSES.txt")
      .then((r) => r.text())
      .then(setTexts)
      .catch(() => setTexts("Couldn't open the licence texts. They're also in THIRD_PARTY_LICENSES.txt in the Lens repository."));
  };

  return (
    <div className="lcp" data-credits>
      <p className="lcp-lede">
        Lens is built on <b>{fmt(counts.packages)} open source packages</b> from {fmt(counts.projects)} projects and {fmt(counts.people)} named people, plus open data, fonts and ideas. Thank you.
      </p>

      <svg className="lcp-bar" viewBox={`0 0 ${barTotal} 1`} preserveAspectRatio="none" role="img" aria-label={`Licences: ${shares.map((s) => `${s.name} ${s.pct}%`).join(", ")}`}>
        {shares.map((s, i) => (
          <rect key={s.name} className={`lcp-c${i}`} x={barX[i]} y={0} width={Math.max(0, s.n - barGap)} height={1} />
        ))}
      </svg>
      <div className="lcp-legend">
        {shares.map((s, i) => (
          <button key={s.name} type="button" className={`lcp-key${lic === s.name ? " on" : ""}`} aria-pressed={lic === s.name} onClick={() => setLic(lic === s.name ? "" : s.name)} disabled={s.name === "Other"}>
            <i className={`lcp-c${i}`} aria-hidden />
            {s.name} <span>{s.pct}%</span>
          </button>
        ))}
      </div>

      <div className="lcp-actions">
        <button type="button" className="cc-btn" onClick={() => playCredits(credits)}>
          <Clapperboard size={15} aria-hidden /> Roll the credits
        </button>
        <button type="button" className="cc-btn-ghost" onClick={openTexts} aria-expanded={!!texts}>
          <FileText size={15} aria-hidden /> {texts ? "Hide licence texts" : "Licence texts"}
        </button>
        <button type="button" className="cc-btn-ghost" onClick={() => openExternal("https://camptonsworld.github.io/LensUI/credits.html")}>
          On the website <ArrowUpRight size={14} aria-hidden />
        </button>
      </div>
      {texts && (
        <pre className="lcp-texts" tabIndex={0} aria-label="Third-party licence texts">
          {texts}
        </pre>
      )}

      {credits.tiers.map((t) => {
        const items = credits.featured.filter((f) => f.tier === t.id);
        if (!items.length) return null;
        return (
          <div key={t.id} className="lcp-tier">
            <div className="lcp-tier-head">
              <span className="lcp-tier-title">{t.title}</span>
              <span className="lcp-tier-line">{t.line}</span>
            </div>
            <div className="lcp-grid">
              {items.map((f) => (
                <button key={f.id} type="button" className="lcp-card" onClick={() => openExternal(f.repo ? `https://github.com/${f.repo}` : f.url)}>
                  <span className="lcp-card-name">{f.name}</span>
                  <span className="lcp-card-by">{f.by}</span>
                  <span className="lcp-card-line">{f.line}</span>
                  {f.licence && <span className="lcp-chip">{f.licence}</span>}
                </button>
              ))}
            </div>
          </div>
        );
      })}

      <div className="lcp-tier">
        <div className="lcp-tier-head">
          <span className="lcp-tier-title">Every project</span>
          <span className="lcp-tier-line">{fmt(counts.projects)} projects in this build, from Cargo.lock and bun.lock.</span>
        </div>
        <label className="lcp-search">
          <Search size={15} aria-hidden />
          <input className="cc-input" type="search" placeholder="Search projects, people or licences" aria-label="Search open source projects" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <ul className="lcp-list">
          {shown.map((p) => (
            <li key={p.name + p.repo}>
              <button type="button" className="lcp-row" onClick={() => openExternal(p.repo)}>
                <span className="lcp-row-name">
                  {p.name}
                  {p.packages.length > 1 && <span className="lcp-row-n">{p.packages.length} packages</span>}
                  {p.tool && <span className="lcp-row-n">build tool</span>}
                </span>
                <span className="lcp-row-by">{p.by}</span>
                <span className="lcp-chip">{p.licence}</span>
              </button>
            </li>
          ))}
        </ul>
        {!q && !all && found.length > SHOW && (
          <button type="button" className="cc-btn-ghost lcp-more" onClick={() => setAll(true)}>
            Show all {fmt(found.length)}
          </button>
        )}
        {!found.length && <p className="lcp-none">Nothing matches “{q}”.</p>}
      </div>
    </div>
  );
};

export default CreditsPanel;
