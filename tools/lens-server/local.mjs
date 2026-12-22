// Runs the whole Lens server on this PC against a SQLite file, for building and testing the
// forum and chat screens with no cloud account:  bun tools/lens-server/local.mjs [port]
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import { handle } from "./src/worker.mjs";
import { sqlite } from "./src/core.mjs";
import { seedBoards } from "./src/forum.mjs";

const port = Number(process.argv[2]) || 8797;
const database = new Database(new URL("./local.sqlite", import.meta.url).pathname);
database.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
const db = sqlite(database);
await seedBoards(db);
const env = { SECRET: process.env.LENS_SERVER_SECRET ?? "local-only-secret", AUDIENCE: `http://127.0.0.1:${port}`, MAKERS: process.env.LENS_SERVER_MAKERS ?? "", ORIGINS: process.env.LENS_SERVER_ORIGINS ?? "" };
Bun.serve({ port, hostname: "127.0.0.1", fetch: (request) => handle(request, env, { db }) });
console.log(`Lens server on ${env.AUDIENCE} (this PC only)`);
