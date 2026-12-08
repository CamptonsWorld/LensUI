// Screenshots Lens chat in the chat tab (ChatPage + AgentPanel): "Hey" and its reply, a new empty
// chat, and a page task with its approval. Same scenes before and after a change.
//   node tools/parity/browser/build.mjs && node tools/parity/browser/chat-shots.mjs <outDir> <prefix>
// Env: PARITY_PLAYWRIGHT (path to playwright's index.mjs).
import { createServer } from "node:http";
import { mkdir, readFile } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.argv[2] || join(here, "shots");
const prefix = process.argv[3] || "chat";
await mkdir(outDir, { recursive: true });
const { chromium } = await import(process.env.PARITY_PLAYWRIGHT ? pathToFileURL(process.env.PARITY_PLAYWRIGHT).href : "playwright");
const root = join(here, "out");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
const server = createServer(async (req, res) => {
  const file = normalize(join(root, decodeURIComponent(new URL(req.url, "http://x").pathname)));
  if (!file.startsWith(root)) return res.writeHead(403).end();
  try {
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }).end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const problems = [];

// A task brings its page forward and the chat waits in its tab: go back to the chat.
async function backToChat(page) {
  await page.locator(".lb-side, aside").getByText("New chat", { exact: true }).first().click();
  await page.waitForTimeout(900);
}

async function shoot(name, { scene = "chat-tab", preset = "obsidian", via = "", local = "", ask = "", wait = 2500, after, enter = false, zoom = 1 } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: zoom });
  page.on("pageerror", (e) => problems.push(`${name}: pageerror ${e.message}`));
  await page.goto(`${base}/harness.html?scene=${scene}&preset=${preset}&ask=chat${via ? `&via=${via}` : ""}${local ? `&local=${local}` : ""}`);
  await page.waitForTimeout(3000);
  if (ask) {
    const box = page.locator('input[aria-label="Ask Lens"]:visible').first();
    await box.click();
    await box.fill(ask);
    // Press Send. `enter` presses Enter instead: it should send too (it once pressed the first
    // button in the box, which left the page out or opened "This task can").
    if (enter) await box.press("Enter");
    else await page.locator(".lb-send:visible").first().click();
    await page.waitForTimeout(wait);
  }
  if (after) await after(page);
  else if (ask && !(await page.locator(".lb-cp-col:visible").count())) await backToChat(page);
  await page.screenshot({ path: join(outDir, `${prefix}-${name}.png`), clip: page.__clip });
  await page.close();
}

// SHOTS=round2 shoots the second round's scenes only (2026-12-08).
const round2 = process.env.SHOTS === "round2";
if (!round2) {
await shoot("new-chat-dark");
  await shoot("hey-dark", { ask: "Hey" });
  await shoot("hey-light", { ask: "Hey", preset: "alabaster-daylight" });
  await shoot("hey-claude-app-dark", { ask: "Hey", via: "app", local: "0" });
  await shoot("hey-claude-app-with-local-model-dark", { ask: "Hey", via: "app" });
  await shoot("question-claude-app-dark", { ask: "What's a good wine with oysters?", via: "app" });
  // Not sure it's a task: Lens answers, and offers to do it on the page.
  await shoot("offer-dark", { ask: "I want to book a table at Harbor & Vine on Friday" });
  await shoot("hey-enter-dark", { ask: "Hey", enter: true });
  await shoot("task-dark", { ask: "Book a table for two at Harbor & Vine Friday 7pm", wait: 5000, after: async () => {} });
  // The task brings the page forward; back in the chat tab, the run and its approval.
  await shoot("task-chat-dark", {
    ask: "Book a table for two at Harbor & Vine Friday 7pm",
    wait: 5000,
    after: backToChat,
  });
  // The same run from its top: the task card's goal and steps.
  await shoot("task-chat-top-dark", {
    ask: "Book a table for two at Harbor & Vine Friday 7pm",
    wait: 5000,
    after: async (page) => {
      await backToChat(page);
      await page.evaluate(() => document.querySelectorAll(".lb-thread").forEach((t) => (t.scrollTop = 0)));
      await page.waitForTimeout(300);
    },
  });
  // "This task can", opened by hand from the chat box.
  await shoot("task-can-open-dark", {
    after: async (page) => {
      await page.locator(".lb-can button:visible").first().click();
      await page.waitForTimeout(500);
    },
  });
}
if (round2) {
  await shoot("new-chat-dark");
  await shoot("hey-dark", { ask: "Hey" });
  await shoot("hey-light", { ask: "Hey", preset: "alabaster-daylight" });
  await shoot("task-chat-dark", { ask: "Book a table for two at Harbor & Vine Friday 7pm", wait: 5000, after: backToChat });
  // The side pane's chat list, close up (the time, the title against the Chats heading).
  for (const preset of ["obsidian", "alabaster-daylight"]) {
    await shoot(`side-chats-${preset === "obsidian" ? "dark" : "light"}`, {
      ask: "Hey",
      preset,
      after: async (page) => {
        // Open one, so the close-up shows a selected row's wash too.
        await page.locator(".lb-hchat").first().click();
        await page.waitForTimeout(800);
        await page.locator(".lb-hchat").last().scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
        const box = await page.locator(".lb-side").first().boundingBox();
        const chats = await page.locator(".lb-hchats").first().boundingBox();
        await page.setViewportSize({ width: 1280, height: 800 });
        page.__clip = { x: box.x, y: Math.max(0, chats.y - 120), width: box.width, height: Math.min(chats.height + 150, 800 - Math.max(0, chats.y - 120)) };
      },
      zoom: 2,
    });
  }
  // Settings › AI, where the task defaults live.
  for (const preset of ["obsidian", "alabaster-daylight"]) {
    await shoot(`settings-ai-${preset === "obsidian" ? "dark" : "light"}`, {
      scene: "settings",
      preset,
      after: async (page) => {
        await page.getByRole("button", { name: "AI", exact: true }).first().click();
        await page.waitForTimeout(800);
        const tasks = page.locator(".lb-taskcaps");
        if (await tasks.count()) await tasks.first().scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
      },
    });
  }
}
await browser.close();
server.close();
if (problems.length) console.log(problems.join("\n"));
console.log(`[chat-shots] ${prefix} done in ${outDir}`);
