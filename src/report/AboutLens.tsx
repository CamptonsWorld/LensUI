// Settings › Help & Feedback › About Lens: the version, a short note from the person who made Lens,
// and where Lens lives. The same note closes the website's home page (tools/site/pages.mjs).
import React, { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { openExternal } from "../ai/open";
import { FOUNDER, LENS_LINKS } from "./founder";
import "./report.css";

export const AboutLens: React.FC = () => {
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    getVersion()
      .then(setVersion)
      .catch(() => setVersion(null));
  }, []);
  return (
    <div className="rp-about" data-about-lens>
      <div className="rp-about-head">
        <div>
          <div className="rp-about-name">Lens{version ? ` ${version}` : ""}</div>
          <div className="cc-desc">The open-source desktop for everybody. Free, MIT licensed, no telemetry.</div>
        </div>
      </div>
      <figure className="rp-founder">
        <img className="rp-founder-pic" src="/about/campton.png" alt="Pixel art of Campton, with black hair and glasses" width={56} height={104} />
        <figcaption>
          <div className="rp-founder-hi">{FOUNDER.hello}</div>
          {FOUNDER.lines.map((l) => (
            <p key={l} className="rp-founder-text">
              {l}
            </p>
          ))}
          <p className="rp-founder-sign">{FOUNDER.sign}</p>
        </figcaption>
      </figure>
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
