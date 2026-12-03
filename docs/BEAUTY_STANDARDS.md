# Beauty standards for everything Lens draws

The bar every live wallpaper, Backdrop Lab look, 3D scene, theme look, Dock finish, orb and preview has to clear
before it ships. DESIGN.md says how Lens looks and behaves; this page says when something drawn is *beautiful
enough*. It exists because Campton looked at the Moon Sea wallpaper on a real desktop (3 December 2026) and saw a
blown-out sun, a flat sky and smeared water: technically working, visibly not good enough.

Use it three ways: as a checklist before a PR (§4), as the reason a reviewer can say "not yet", and as the brief for
any agent making a look or scene (`docs/ZEN_SCENE_FORMAT.md`, Backdrop Lab presets).

## 1. The idea

Lens's visuals should look **lit, not painted**. Real light has a source, falls off, scatters, reflects and softens
with distance. Flat colour fills with no source read as cheap, however good the palette. The reference is a good
photograph or a calm diorama, never a screensaver.

And they must stay **quiet company**: a wallpaper sits behind someone's work for hours. Beauty here means depth and
calm, not spectacle. Nothing flashes, nothing demands to be watched, and the desktop stays readable on top.

## 2. The ten standards

1. **One clear light source.** Every scene that has a sun, moon, lamp or glow has one key light, and everything lit by
   it agrees with where it is: highlights face it, reflections sit under it, shadows fall away from it. A sun over
   water puts its glitter path directly beneath it, as wide as the disc at the horizon and widening towards you.
2. **No blown-out shapes.** Bright things have a crisp, anti-aliased edge and a falloff around them (a small corona,
   then a wide faint wash). Nothing turns into a flat white blob: a disc keeps its shape and a little limb shading,
   and bloom stays below the point where the edge disappears.
3. **Light falls off.** Glows decay smoothly (exponential, not linear), and skies are brighter towards the horizon
   and near the light. A gradient with no source looks like a fill.
4. **Distance softens.** Things far away are lower in contrast and closer to the sky colour (aerial perspective). A
   horizon is a soft haze band, never a ruler-straight line between two flat colours.
5. **Water and glass reflect.** Water is darker underfoot and mirrors the bright sky near the horizon (Fresnel). Its
   sparkles get smaller and denser with distance, not bigger. Glass bends and catches light at its edges.
6. **Form has shading.** Solid things (islands, tiles, shards, hills) show at least three tones: lit side, shadow side
   and a fill or bounce. Undersides are dark but never black; there's always some light from the sky or the ground.
7. **No banding, no noise you notice.** Every gradient is dithered. Grain is film-like and below the level you see
   at arm's length. Check a dark gradient at 100 % on a real monitor.
8. **Calm motion.** Motion is slow, eased and continuous: drifting, breathing, rippling. Loops are seamless (frame
   *loop* equals frame 0). No strobing, no fast flicker, nothing that jumps. Reduced motion shows one still frame
   that looks finished on its own.
9. **Readable desktop.** The Top Bar and Dock text stays readable over it (4.5:1 for text; the In context check in
   Backdrop Lab). Busy detail lives away from the edges where the Dock and Top Bar sit.
10. **Cheap to run.** Beautiful also means it doesn't cost the person their battery or their game: 30 fps or less for
    slow scenes, adaptive resolution, paused when covered, full screen or on battery, and no texture or model
    downloads. A look that needs more than that isn't finished.

## 3. Palette and colour

- A scene's colours come from one light: warm key and cool fill, or the reverse. Shadows take the sky's hue, not grey.
- At most one saturated hero colour; the rest are its quieter neighbours.
- Night is blue-black with pale, cool light, not grey. Dusk keeps warm light low and cool sky high.
- The Lens orb's rainbow nebula is the one colour moment in chrome (DESIGN.md §2.4). Wallpapers may be colourful;
  the chrome around them stays monochrome.

## 4. Before you ship a look, scene or visual feature

- [ ] Screenshots at 1920×1080 (and one at 175 % scale), dark and light where it applies, saved to project files.
- [ ] Side by side with what it replaces, or with a real reference photo of the thing it depicts.
- [ ] Checked against all ten standards above; write which ones it meets and which it doesn't, and why.
- [ ] Viewed on a real monitor at 100 % for banding and noise (or marked "not yet seen on a real PC").
- [ ] Motion checked for a full loop: no seam, no flicker; reduced motion still frame looks finished.
- [ ] The In context check: Top Bar and Dock readable on top.
- [ ] Cost measured: frame time and triangles or shader passes, paused when covered.

## 5. Current state (audit, 3 December 2026)

| Area | Where it stands | Next |
| --- | --- | --- |
| **Sea horizon** (Moon Sea, Violet Sea) | Rebuilt: crisp disc with limb, corona and wash, horizon haze band, Fresnel water, glitter path under the sun with perspective sparkles. | See it on Campton's monitor; consider a faint moon texture. |
| **3D scenes** (Zen scenes) | Lit: key light plus sky and bounce fill, flat-shaded form, haze matched to the sky, clouds kept off the camera. | Soft shadows option measured on a real GPU; rim light on islands. |
| **Layered hills** (Quiet hills, Dune dusk) | Relit: crisp disc with limb, tight corona and a wash along the horizon, capped below the disc so its edge holds; rim light on crests facing the sun. | See it on Campton's monitor. |
| **Light beam** (Gallery Beam, Cold Beam) | Relit: a small hot source with falloff, the shaft spreads and dims as it travels, faint dust in the light, and a highlight shoulder so the source never clips to a white blob. | See it on Campton's monitor. |
| **Other looks with a light** (Eclipse, Horizon glow, Sunset grid) | Eclipse and Horizon glow already use exponential falloff. Sunset grid is deliberately stylised (retro), so standards 4 to 6 don't apply. | Check Eclipse's corona at 175 %. |
| **Gradient looks** (Mesh, Bands, Plasma, Smoke) | Good: soft, dithered, seamless. | Add a gentle light direction (standard 3) as an option. |
| **Pattern and Glass looks** | Good form; some lack a falloff on their highlights. | Standard 2 pass. |
| **Settings › Appearance › Creator** | Was slow to open: thumbnails compiled shaders on the page's thread. Fixed: compiles off-thread and tiles show their colours until drawn. | Measure on Campton's PC. |

Keep this table current: when a look is upgraded, change its row and link the PR.
