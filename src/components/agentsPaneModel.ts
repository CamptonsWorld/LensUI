// Pure decisions behind Settings › AI (AgentsPane.tsx): where TribeCode lives, and what each saved
// integration really does today. Tests: src/__tests__/agentsPaneModel.test.ts.

/** TribeCode's address when nothing else is saved. */
export const TRIBECODE_DEFAULT_URL = "http://localhost:4848";
const TRIBECODE_KEY = "lens.agents.tribecodeUrl";

/**
 * A TribeCode address Lens will use, or null. Only a web address on this PC: http on localhost
 * or 127.0.0.1, any port, any path. Anything else (another computer, https, a file) is refused,
 * so the panel never loads a page from the internet.
 */
export function cleanTribeUrl(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  let u: URL;
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `http://${text}`);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" || u.username || u.password) return null;
  if (u.hostname !== "localhost" && u.hostname !== "127.0.0.1") return null;
  const port = u.port ? Number(u.port) : 80;
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return `${u.protocol}//${u.host}${u.pathname === "/" ? "" : u.pathname}${u.search}`;
}

/** The port Lens checks to see whether TribeCode is running. */
export function tribePort(url: string): number {
  try {
    const u = new URL(url);
    return u.port ? Number(u.port) : 80;
  } catch {
    return 4848;
  }
}

export function loadTribeUrl(store: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): string {
  try {
    return cleanTribeUrl(store?.getItem(TRIBECODE_KEY) ?? "") ?? TRIBECODE_DEFAULT_URL;
  } catch {
    return TRIBECODE_DEFAULT_URL;
  }
}

/** Saves a cleaned address; resolves to what was saved, or null when the address was refused. */
export function saveTribeUrl(raw: string, store: Pick<Storage, "setItem"> | undefined = globalThis.localStorage): string | null {
  const url = cleanTribeUrl(raw);
  if (!url) return null;
  try {
    store?.setItem(TRIBECODE_KEY, url);
  } catch {
    /* private mode or a full store: the address still applies until Lens restarts */
  }
  return url;
}

export type IntegrationKind = "mcp-stdio" | "mcp-http" | "ollama" | "cloud-api" | "desktop-agent";

/** One honest line under a saved integration: what Lens does with it today. "" when it works. */
export function integrationNote(kind: IntegrationKind): string {
  switch (kind) {
    case "mcp-stdio":
    case "mcp-http":
    case "cloud-api":
      return "Saved. Lens can't connect to these yet.";
    case "ollama":
      return "Saved. The chat here uses the model picked in Settings › Lens Magic.";
    default:
      return "";
  }
}
