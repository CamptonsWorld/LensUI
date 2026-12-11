// Loaded before every `bun test` file (bunfig.toml [test].preload).
//
// Why: `mock.module` in bun replaces a module for the whole test run, not only for the file that
// called it. Many tests mock "@tauri-apps/api/core" (or event, window, webview) with just the
// two or three functions they need. A later file that loads a real surface then links against
// that small mock and dies before any test runs, with "Export named 'SERIALIZE_TO_IPC_FN' not
// found" or "Export named 'Window' not found". Which file comes first depends on the file list,
// so the failure comes and goes as tests are added.
//
// Fix: every mock of an @tauri-apps module is laid over that module's real exports. A test still
// decides what `invoke`, `listen` and friends do; names it left out stay the real ones, so no
// import can go missing whatever the order. Nothing here talks to a backend: the real functions
// only reach for `window.__TAURI_INTERNALS__` when called, exactly as in a file with no mock.
//
// The guardrail is src/__tests__/tauriMockPreload.test.ts.
import { mock } from "bun:test";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SCOPE = "@tauri-apps/";

/** The real exports of every @tauri-apps/api entry, read before any test can mock one. */
const real = new Map<string, Record<string, unknown>>();
{
  const dir = dirname(fileURLToPath(import.meta.resolve("@tauri-apps/api/core")));
  // `mocks` is Tauri's own test helper and `index` re-exports the rest; neither is imported by Lens.
  const entries = readdirSync(dir)
    .filter((f) => f.endsWith(".js") && f !== "index.js" && f !== "mocks.js")
    .map((f) => f.slice(0, -3));
  for (const name of entries) {
    const spec = `${SCOPE}api/${name}`;
    real.set(spec, { ...(await import(join(dir, `${name}.js`))) });
  }
}

type Factory = () => unknown;
const plain = mock.module.bind(mock) as (spec: string, factory: Factory) => unknown;

/** Lays a test's mock over the real exports. A promise from an async factory is merged when it settles. */
function complete(spec: string, made: unknown): unknown {
  const base = real.get(spec);
  if (!base) return made;
  if (made && typeof (made as Promise<unknown>).then === "function") {
    // A promise that has already settled (an async factory that awaits nothing, the usual case) is
    // read on the spot: handing bun a promise for a module the preload has already loaded never
    // settles on Windows (bun 1.4), and the test file hangs.
    const now = Bun.peek(made as Promise<unknown>);
    if (now !== made && Bun.peek.status(made as Promise<unknown>) === "fulfilled") {
      return { ...base, ...(now as Record<string, unknown>) };
    }
    return (made as Promise<Record<string, unknown>>).then((m) => ({ ...base, ...m }));
  }
  return { ...base, ...(made as Record<string, unknown>) };
}

(mock as { module: unknown }).module = (spec: string, factory: Factory) =>
  typeof spec === "string" && spec.startsWith(SCOPE) && typeof factory === "function"
    ? plain(spec, () => complete(spec, factory()))
    : plain(spec, factory);

/** For the guardrail test: the names each real module exports. */
export const realTauriExports = (spec: string): string[] => Object.keys(real.get(spec) ?? {});
