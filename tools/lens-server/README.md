# Lens server

Lens Forum and the Lens Chat mailbox, as one Cloudflare Worker with one D1 database. What it is and how it works: [docs/LENS_SERVER.md](../../docs/LENS_SERVER.md).

**Nothing here is live.** No Worker, database, address or secret exists yet.

## Try it on one PC

```
bun tools/lens-server/local.mjs          # http://127.0.0.1:8797, data in tools/lens-server/local.sqlite
bun test src/__tests__/lensServer.test.ts
```

To point a dev build of Lens at it (`tauri dev` only; release builds sign in to the real address and nothing else), run this once in the Forum window's console, then reopen it:

```
localStorage.setItem("lens.community.server", JSON.stringify("http://127.0.0.1:8797"))
```

Build with `LENS_COMMUNITY=1` so the Forum app shows.

## Going live

Each step creates something real in Campton's Cloudflare account. **Do none of them without Campton's yes.**

1. `wrangler d1 create lens-community`, then copy `wrangler.example.toml` to `wrangler.toml` and put the database id in it.
2. `wrangler d1 execute lens-community --remote --file tools/lens-server/schema.sql`
3. `wrangler secret put SECRET` with a new long random string. It seals sessions; changing it signs everyone out.
4. Set `MAKERS` to Campton's Lens ID (the `did:key:...` on the ID card) so the first sign-in is a maker.
5. Add the address as a custom domain on the Worker. It must be exactly the `AUDIENCE` value and the address compiled into Lens (`OWN_AUDIENCES` in `src-tauri/src/identity/mod.rs`, `COMMUNITY_SERVER` in `src/coreapps/apps/Forum.tsx`, and `connect-src` in `src-tauri/tauri.conf.json`).
6. `wrangler deploy`.
7. Seed the boards once: run `seedBoards` against the remote database (see `local.mjs` for the call). Then open `/forum/boards`: eight boards means it is up.
8. Ship a Lens build with `LENS_COMMUNITY=1`.
9. Open the forum on the website: set `ORIGINS` on the Worker to the site's origins (`https://lensdesktop.com,https://camptonsworld.github.io`), then set the repository variable `LENS_FORUM_SERVER` to the address from step 5 and let Pages rebuild. Until that variable is set, the site's Forum page is a preview that calls no server.

Before steps 8 and 9, the release gate in `docs/plans/lens-forum.md` applies.

## Costs and limits

A Worker and a D1 database of this size sit inside Cloudflare's free plan for a small community; check the current limits before inviting people. The mailbox holds at most 2,000 waiting envelopes a person, 70 KB each, for 30 days.
