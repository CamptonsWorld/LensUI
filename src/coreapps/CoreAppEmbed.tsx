// A Lens app drawn inside Lens Browser as a Lens tab (lensTabModel.ts kind "app"). The same app as its
// own window, minus the window: the tab row's × closes it (shell/host.ts).
import React, { Suspense } from "react";
import { useLensState } from "../hooks/useLensState";
import { AppErrorBoundary } from "./shell/ui";
import { APPS } from "./appComponents";
import { CoreAppHostContext } from "./shell/host";
import { coreApp } from "./registry";
import "./shell/shell.css";
import "./apps/apps.css";

const HOST = { embedded: true } as const;

export default function CoreAppEmbed({ id, view }: { id: string; view?: string }) {
  const { config, updateConfig } = useLensState();
  const info = coreApp(id);
  if (!info) return <div className="ca-root ca-unknown">There's no Lens app called “{id}”.</div>;
  const App = APPS[info.id];
  return (
    <CoreAppHostContext.Provider value={HOST}>
      <AppErrorBoundary label={info.title}>
        <Suspense fallback={<div className="ca-root ca-embedded" aria-busy="true" />}>
          <App config={config} updateConfig={updateConfig} initialView={view} />
        </Suspense>
      </AppErrorBoundary>
    </CoreAppHostContext.Provider>
  );
}
