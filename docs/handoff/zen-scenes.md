# Handoff: Zen scenes (3D floating-island wallpapers)

Last updated: 2026-12-03 by the "Plan the 3D desktop scene creator" thread.
Branch: `claude/project-thread-zs9uyt` (CamptonsWorld/LensUI). Plan: [docs/plans/zen-creator.md](../plans/zen-creator.md).

## Where it stands

- [x] Plan written (docs/plans/zen-creator.md)
- [x] Format v1 + normaliser + generator (`src/studio/zen/engine/spec.ts`, `generate.ts`, `edit.ts`, `presets.ts`)
- [x] Three.js renderer (`engine/renderer.ts`, loaded with `import()`, own chunk ~139 KB gzip) + `zen` wallpaper scene (`scene.ts`, registered in `src/playground/registry.ts`)
- [x] 3D scenes tab in Lens Studio (`ui/ZenLab.tsx`, `ui/zen.css`; switch in `src/studio/StudioSurface.tsx`)
- [x] docs/ZEN_SCENE_FORMAT.md (stable format for agents) + LENS_FOR_AGENTS.md rows
- [x] Tests (`src/__tests__/zen.test.ts`) + screenshots (`node tools/parity/zen/build.mjs && node tools/parity/zen/shoot.mjs`, `ZEN_UI=1` for the Studio)
- [x] PR opened: CamptonsWorld/LensUI PR 34 (main merged in 2026-12-03, `ready` label on, Windows e2e running; merge on green once Campton says so)
- [x] Wave 0 Backdrop Lab fix: Creator stalls (thumbs.ts `isReady`), Open Backdrop Lab, error text, Sea horizon relit, docs/BEAUTY_STANDARDS.md
- [x] Layered hills relit (before/after: project files zen-scenes/hills-before-after.png)
- [x] Light beam relit (zen-scenes/beam-before-after.png)
- [ ] Next: see on Campton's monitor; Gradient looks light direction option (BEAUTY_STANDARDS §5)
- [ ] Wave 2+: see the plan (MCP `lens_scene_create`, `/scene`, `.lensscene` files, per-screen pause)

## Saving usage

Campton's weekly limits are close (2026-12-03). Pick the next step on the PC where you can, not in the cloud. Docs and before/after images are copied to `Desktop\LensUI-handoff\zen-scenes`.

## Gotchas

- Motion lint flags any `.setSize(`: the renderer uses `resize()` / `setDrawingBufferSize`.
- Three adds fog after tone mapping, so the sky shader skips tone mapping to match the haze (no horizon line).
- In the cloud, screenshots need `PARITY_PLAYWRIGHT=/opt/node22/lib/node_modules/playwright/index.mjs`.
- Not yet run on a real PC.

## How to pick it up

1. `git fetch origin claude/project-thread-zs9uyt && git checkout claude/project-thread-zs9uyt`, then `bun install`.
2. Read the plan's Waves section; tick boxes above as you go and push often.
3. Commit as CamptonsWorld (`14542623+CamptonsWorld@users.noreply.github.com`), never the PC's global identity.
