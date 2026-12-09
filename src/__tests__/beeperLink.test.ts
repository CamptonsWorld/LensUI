// The Beeper link (docs/plans/social-feed-inbox.md, rung 3): what the card says, what a Beeper
// row promises, and the promise that Lens only ever talks to the Beeper on this PC.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beeperLine } from "../messages/BeeperLink";
import { isBeeper } from "../messages/useBeeper";
import { capability } from "../messages/model";
import { channel } from "../feeds/channels";
import type { Conversation } from "../types/generated";

const root = join(import.meta.dir, "..", "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const row = (over: Partial<Conversation>): Conversation => ({ id: "beeper:1", source: "beeper", app: "whatsapp", title: "Ana", unread: 0, mentions: 0, lastPreview: null, lastTs: 0, url: "", vip: false, canReply: true, ...over });

describe("Beeper link", () => {
  test("the card says where things stand in plain words", () => {
    expect(beeperLine(null)).toMatch(/^Looking for Beeper/);
    expect(beeperLine({ running: false, connected: false, version: null })).toMatch(/isn't open on this PC/);
    expect(beeperLine({ running: true, connected: false, version: "4.2.0" })).toBe("Beeper is open on this PC (version 4.2.0).");
    expect(beeperLine({ running: true, connected: true, version: null })).toMatch(/^Linked\./);
    expect(beeperLine({ running: false, connected: true, version: null })).toMatch(/isn't open right now/);
  });

  test("a Beeper row says what Lens can do with it", () => {
    expect(isBeeper(row({}))).toBe(true);
    expect(isBeeper(row({ source: "matrix" }))).toBe(false);
    expect(capability(row({}))).toBe("Through Beeper · replies wait for your OK");
    expect(capability(row({ canReply: false }))).toBe("Through Beeper · read only");
    expect(capability(row({ source: "matrix" }))).toBe("Quick reply via Matrix");
  });

  test("the channel is offered as a link, not as a sign-in to anyone's account", () => {
    const c = channel("beeper")!;
    expect([c.group, c.connect, c.route]).toEqual(["inbox", "beeper", "open"]);
  });

  test("one fixed address on this PC, and the token is never a setting", () => {
    const rust = read("src-tauri/src/messages/beeper.rs");
    expect(rust).toContain('pub const BASE: &str = "http://localhost:23373";');
    expect(rust.match(/http:\/\//g)?.length).toBe(1);
    const settings = read("src-tauri/src/messages/mod.rs");
    expect(settings).toContain("pub beeper: bool,");
    expect(settings).not.toMatch(/beeper_(token|url|host|base)/);
    const commands = read("src-tauri/src/commands/messages.rs");
    // A settings save can't switch the link on or off, and every send still needs an approval.
    expect(commands).toContain("s.beeper = lock()?.settings.beeper;");
    expect(commands.match(/beeper::send_text/g)?.length).toBe(1);
    expect(commands.indexOf("approvals.take(&approval_id")).toBeLessThan(commands.indexOf("beeper::send_text"));
  });

  test("the UI never reads the token back", () => {
    for (const f of ["src/messages/BeeperLink.tsx", "src/messages/api.ts", "src/messages/useBeeper.ts"]) {
      expect(read(f)).not.toMatch(/localStorage|sessionStorage|console\.log/);
    }
    expect(read("src/messages/api.ts")).not.toMatch(/beeperToken|beeper_token/);
  });
});
