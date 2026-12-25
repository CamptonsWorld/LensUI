// A stand-in for Claude, for checks that run the real Claude Code without a sign-in and without
// asking Claude anything. It answers Claude Code's requests on 127.0.0.1:
//
//   use set_volume {"level":30}   (anywhere in what was asked)  -> calls that Lens tool with that
//   the result of a tool                                        -> "It said: <the first line of the result>"
//   anything else                                               -> "Heard 2: <the last thing asked>",
//                                                                  2 being how many things it was told
//
//   node tools/e2e/claude-api.mjs [port]     prints "port <n>" once it listens, then one line per request
//
// Claude Code is pointed at it with ANTHROPIC_BASE_URL=http://127.0.0.1:<port> and a made-up
// ANTHROPIC_API_KEY. Used by `cargo test --lib claude_talk -- --ignored` and tests/e2e/buddy.mjs.
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

const words = (content) => (typeof content === "string" ? content : content.map((b) => (b.type === "text" ? b.text : b.type === "tool_result" ? words(b.content ?? "") : "")).join("\n"));
/** Claude Code adds notes of its own around what was asked. */
const plain = (s) => s.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, "").trim();

/** What it answers to one request: `{ text }` or `{ tool, input }`. */
export function answerTo(body) {
  const parts = (m) => (Array.isArray(m.content) ? m.content : [{ type: "text", text: m.content }]);
  // Claude Code may put a message of its own (role "system") after what was asked.
  const users = body.messages.filter((m) => m.role === "user");
  const last = users[users.length - 1];
  const results = parts(last).filter((b) => b.type === "tool_result");
  // Its first line: what is in a window comes after that, and would take a minute to read out.
  if (results.length) return { text: `It said: ${results.map((r) => words(r.content ?? "").trim().split("\n")[0]).join(" / ")}` };
  const told = users.filter((m) => plain(words(m.content)) && !parts(m).some((b) => b.type === "tool_result"));
  const asked = plain(words(last.content));
  // The last one: what was said before that is in the prompt again once a talk had to start over.
  const [, name, input] = [...asked.matchAll(/\buse (\w+) (\{.*?\})(?=\s|$)/g)].at(-1) ?? [];
  if (name && (body.tools ?? []).some((t) => t.name === `mcp__lens__${name}`)) return { tool: `mcp__lens__${name}`, input: JSON.parse(input) };
  // The words after the last "Person:", which is how the Buddy writes down what was said.
  const said = asked.split("Person: ").pop().split("\n")[0].trim();
  return { text: name ? `There is no ${name} here.` : `Heard ${told.length}: ${said}` };
}

/** The answer as the pieces the API sends. */
export function eventsOf(answer, id, model) {
  const usage = { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
  const { text, tool, input } = answer;
  const block = tool ? { type: "tool_use", id: `toolu_${id}`, name: tool, input: {} } : { type: "text", text: "" };
  const pieces = tool ? [{ type: "input_json_delta", partial_json: JSON.stringify(input) }] : text.split(/(?<= )/).map((t) => ({ type: "text_delta", text: t }));
  return [
    { type: "message_start", message: { id: `msg_${id}`, type: "message", role: "assistant", model, content: [], stop_reason: null, stop_sequence: null, usage } },
    { type: "content_block_start", index: 0, content_block: block },
    ...pieces.map((delta) => ({ type: "content_block_delta", index: 0, delta })),
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: tool ? "tool_use" : "end_turn", stop_sequence: null }, usage: { output_tokens: 5 } },
    { type: "message_stop" },
  ];
}

/** Starts it. Resolves with the port and a way to stop it. `onAsk` hears each request and its answer. */
export function serveClaude(port = 0, onAsk = () => {}) {
  let n = 0;
  const json = (res, body) => (res.writeHead(200, { "content-type": "application/json" }), res.end(JSON.stringify(body)));
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (b) => (raw += b));
    req.on("end", () => {
      if (req.url.includes("count_tokens")) return json(res, { input_tokens: 10 });
      if (!req.url.startsWith("/v1/messages")) return json(res, {});
      const body = JSON.parse(raw);
      const answer = answerTo(body);
      const id = String(++n);
      onAsk({ model: body.model, told: body.messages.length, tools: (body.tools ?? []).map((t) => t.name), answer });
      if (!body.stream) {
        const content = answer.tool ? [{ type: "tool_use", id: `toolu_${id}`, name: answer.tool, input: answer.input }] : [{ type: "text", text: answer.text }];
        return json(res, { id: `msg_${id}`, type: "message", role: "assistant", model: body.model, content, stop_reason: answer.tool ? "tool_use" : "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 5 } });
      }
      res.writeHead(200, { "content-type": "text/event-stream" });
      for (const e of eventsOf(answer, id, body.model)) res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
      res.end();
    });
  });
  return new Promise((up) => server.listen(port, "127.0.0.1", () => up({ port: server.address().port, stop: () => server.close() })));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { port } = await serveClaude(Number(process.argv[2] ?? 0), ({ model, told, tools, answer }) => console.log(`${model} told ${told}, ${tools.length} tools: ${JSON.stringify(answer).slice(0, 200)}`));
  console.log(`port ${port}`);
}
