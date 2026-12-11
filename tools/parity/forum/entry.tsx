// The forum rig's page: the real Lens Forum window against the rig's server (serve.mjs).
// ?scene=home|topic|poll|compose|signed-out  &preset=<pack>
import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import "../../../src/styles/tokens.css";
import "../../../src/styles/global.css";
import "../../../src/styles/raised.css";
import "../../../src/styles/motion.css";
import "../../../src/coreapps/shell/shell.css";
import "../../../src/coreapps/apps/apps.css";
import { useLensState } from "../../../src/hooks/useLensState";
import { Forum, type ForumDemo } from "../../../src/coreapps/apps/Forum";
import { forumApi } from "../../../src/forum/model";
import { LensServer } from "../../../src/forum/server";

const p = new URLSearchParams(location.search);
const scene = p.get("scene") || "home";

function Scene() {
  const { config, updateConfig } = useLensState();
  const [demo, setDemo] = useState<ForumDemo | null>(null);
  useEffect(() => {
    void fetch("/__rig").then((r) => r.json()).then((rig) => {
      const out = scene === "signed-out" || scene === "id-new";
      const store = { get: () => (out ? null : { session: rig.session, expires: rig.now + 86_400_000 }), set: () => {} };
      const api = forumApi(new LensServer({ base: location.origin, store, now: () => rig.now }));
      setDemo({ api, me: out ? null : rig.me, now: rig.now, initial: scene === "topic" ? { topic: rig.topics.dock } : scene === "poll" ? { topic: rig.topics.poll } : scene === "compose" ? { composing: true } : undefined, setup: scene === "id-new" || scene === "id-edit", status: scene === "id-edit" ? { hasId: true, id: "did:key:z6MkDemo", shortId: rig.me.short, profile: { name: rig.me.name, picture: { kind: "color", color: "#7c3aed" } }, devices: [], thisDevice: null, locked: false } : null });
    });
  }, []);
  return demo ? <Forum config={config} updateConfig={updateConfig} demo={demo} /> : null;
}

ReactDOM.createRoot(document.getElementById("root")!).render(<Scene />);
