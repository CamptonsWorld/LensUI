// The forum rig's server: the sample forum (seed.mjs: the real Lens server on an in-memory
// database) and the built harness on the same address.
//   bun tools/parity/forum/serve.mjs [port]      prints "ready <port>" when it is up
import { readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { seed } from "./seed.mjs";

const here = import.meta.dir;
const port = Number(process.argv[2]) || 8798;
const rig = await seed(`http://127.0.0.1:${port}`);

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
Bun.serve({
  port,
  hostname: "127.0.0.1",
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/__rig") return Response.json({ session: rig.you.session, me: { name: "Orion", picture: { kind: "color", color: "#0e7490" }, short: rig.short }, now: rig.NOW, topics: rig.topics });
    if (url.pathname.startsWith("/out/")) {
      const file = join(here, normalize(url.pathname));
      if (!file.startsWith(join(here, "out"))) return new Response(null, { status: 403 });
      try {
        return new Response(readFileSync(file), { headers: { "content-type": TYPES[extname(file)] ?? "application/octet-stream" } });
      } catch {
        return new Response(null, { status: 404 });
      }
    }
    return rig.fetch(request);
  },
});
console.log(`ready ${port}`);
