// Settings › AI (AgentsPane.tsx): TribeCode's address and honest lines on saved integrations.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { TRIBECODE_DEFAULT_URL, cleanTribeUrl, integrationNote, loadTribeUrl, saveTribeUrl, tribePort } from "../components/agentsPaneModel";

describe("TribeCode address", () => {
  test("only http on this PC", () => {
    expect(cleanTribeUrl("http://localhost:4848")).toBe("http://localhost:4848");
    expect(cleanTribeUrl(" localhost:5173/office ")).toBe("http://localhost:5173/office");
    expect(cleanTribeUrl("http://127.0.0.1:4848/")).toBe("http://127.0.0.1:4848");
    expect(cleanTribeUrl("https://localhost:4848")).toBeNull();
    expect(cleanTribeUrl("http://example.com:4848")).toBeNull();
    expect(cleanTribeUrl("http://user:pw@localhost:4848")).toBeNull();
    expect(cleanTribeUrl("file:///C:/x.html")).toBeNull();
    expect(cleanTribeUrl("http://localhost:99999")).toBeNull();
    expect(cleanTribeUrl("")).toBeNull();
  });

  test("defaults to localhost:4848 and keeps a saved address", () => {
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    expect(loadTribeUrl(store)).toBe(TRIBECODE_DEFAULT_URL);
    expect(saveTribeUrl("http://evil.example", store)).toBeNull();
    expect(saveTribeUrl("127.0.0.1:5000", store)).toBe("http://127.0.0.1:5000");
    expect(loadTribeUrl(store)).toBe("http://127.0.0.1:5000");
    expect(tribePort("http://127.0.0.1:5000")).toBe(5000);
    expect(tribePort("http://localhost")).toBe(80);
  });
});

describe("saved integrations", () => {
  test("say plainly what Lens can't connect to yet", () => {
    for (const k of ["mcp-stdio", "mcp-http", "cloud-api"] as const) expect(integrationNote(k)).toBe("Saved. Lens can't connect to these yet.");
    expect(integrationNote("ollama")).toContain("Settings › Lens Magic");
    expect(integrationNote("desktop-agent")).toBe("");
  });

  test("the chat asks through Lens Magic, not straight to Ollama", () => {
    const src = readFileSync("src/components/AgentsPane.tsx", "utf8");
    expect(src).toContain("useAiRequest()");
    expect(src).not.toContain("/api/chat\", {");
    expect(src).not.toMatch(/fetch\(ollama\.endpoint/);
    expect(src).toContain('invoke("browser_open", { url: tribeUrl })');
  });
});
