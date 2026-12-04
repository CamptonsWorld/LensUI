// Settings › Help & Feedback › About Lens: the version, a line from the person who made Lens with a
// link to campton.live, and where Lens lives. The same line closes the website's home page (tools/site/pages.mjs).
import React, { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { ArrowUpRight } from "lucide-react";
import { openExternal } from "../ai/open";
import { FOUNDER, LENS_LINKS } from "./founder";
import { buildKind } from "./buildKind";
import "./report.css";

export const AboutLens: React.FC = () => {
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    getVersion()
      .then(setVersion)
      .catch(() => setVersion(null));
  }, []);
  const kind = buildKind(version);
  return (
    <div className="rp-about" data-about-lens>
      <div className="rp-about-head">
        <div>
          <div className="rp-about-name">
            Lens{version ? ` ${version}` : ""}
            {kind && <span className="rp-about-kind" data-build-kind={kind.label}>{kind.label}</span>}
          </div>
          {kind && <div className="cc-desc">{kind.detail}</div>}
          <div className="cc-desc">The open-source desktop for everybody. Free and MIT licensed.</div>
        </div>
      </div>
      <div className="rp-founder">
        <img className="rp-founder-pic" src="/about/campton.png" alt="Pixel art of Campton, with black hair and glasses" width={28} height={52} />
        <p className="rp-founder-text">
          <b>{FOUNDER.hello}</b> {FOUNDER.line}
        </p>
        <button type="button" className="cc-btn rp-founder-site" onClick={() => openExternal(FOUNDER.site)}>
          <span className="rp-founder-host">{FOUNDER.siteLabel}</span>
          <span className="rp-founder-sub">{FOUNDER.siteSub}</span>
          <ArrowUpRight size={16} aria-hidden />
        </button>
      </div>
      <div className="rp-actions">
        {LENS_LINKS.map(([label, url]) => (
          <button key={url} type="button" className="cc-btn-ghost" onClick={() => openExternal(url)}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
};

export default AboutLens;
