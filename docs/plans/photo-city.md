# City Night, photoreal

Status: wave 1 built (this PR). Not yet seen on a real monitor.

## The ask (Campton, 2026-12-07)

> the city landscape wall paper needs to look photo realistic

Campton picked "Build a photoreal city scene" in the commercials thread. The live sun city wallpaper
was the pixel-art Living Theme **City Night** (`cityNightPainter` in `src/playground/living/themes.ts`):
flat blocks with a grid of square windows.

## What it does

City Night becomes a real photograph of a city, relit live by your Sun and Moon:

- **Day.** The buildings in soft daylight under the photo's own clouds; glass picks up the sky.
- **Golden hour.** The light warms, the clouds take the sunset colour, the Sun sinks on the
  right at your real sunset.
- **Dusk.** Street lights and car lights come on first, then windows light one by one. About
  2,500 windows each have their own moment, so the city fills in the way a real one does.
- **Night.** A dark blue sky with the Moon in tonight's real phase and a few bright stars (city
  light hides the rest). The clouds pick up an orange glow from the streets. After midnight the
  windows thin out; a few early risers come on before dawn (the same `windowsLit` curve as before).
- Weather (when on) greys the day and hides the Sun and stars.

The name, id (`living-city-night`), theme pack and settings stay the same, so anyone already on
City Night gets the new look with no change.

## The photo

"Joburg Central Sunset", photography Dimitrios Savva, processing Greg Zaal, Poly Haven,
**CC0** (https://polyhaven.com/a/sunset_jhbcentral). A 16k HDR panorama of central Johannesburg from
a rooftop at dusk: a tall tower, a copper dome, white office blocks full of windows, a street canyon
with traffic. CC0 needs no credit, but Lens credits it anyway (Settings › Help & Feedback › Credits
via `public/credits/THIRD_PARTY_LICENSES.txt`, and `public/wallpapers/photo-city/CREDITS.txt`).

Why this one: of every licence-clean source we could reach (Poly Haven, Wikimedia Commons, the
WordPress photo directory), it was the only city view with high resolution (a 3,640 px wide
slice at our framing), soft even light (close to the buildings' true colour, so we can relight it
both ways), a sky we could cut out cleanly, and enough windows to light. Shanghai Bund (CC0) was the
other candidate, but it is night only and can't be turned into day.

## How it works

Baked once, offline (`tools/media/photo-city/`):

1. `crop.py` cuts a straight-lens view out of the panorama: yaw −62°, pitch +9°, 96° wide, 3200 x
   1600 (2:1, so ultrawide screens fit and 16:9 crops the sides).
2. `build.py` writes two images to `public/wallpapers/photo-city/`:
   - `city.webp`: the buildings, exposure-normalised, with the sky cut out as alpha (guided-filter
     edges keep the antennas and the dome's spire thin).
   - `lights.webp`: window glass (R), a random number per window (G), lights already shining in the
     photo (B), and the photo's own cloud detail with the sky behind buildings filled in (A).

Live, in the wallpaper (`src/playground/living/photoCity.ts`):

- WebGL2, one full-screen pass: the sky gradient by solar altitude (the same keyframes as every
  Living Theme, pushed towards photographic colour), the photo's clouds lit by the Sun's colour and,
  at night, by the city's glow; the Sun disc and the Moon with its real phase and bright limb; stars;
  then the buildings: `albedo × (sky light + sunlight)`, glass reflecting the sky by day, and lit
  windows where `windowId < windowsLit(frame)`, with a soft glow from a mip level of the window
  layer. Filmic tone map, a touch of grain against banding.
- Where the Sun and Moon sit uses the Living projection (`project()`), so sunrise is on the left and
  sunset on the right, the same as Sky.
- All the maths that picks colours and levels lives in pure functions (`photoCityUniforms`), tested
  without a GPU.

### Cost

- Draws at most 10 fps (`maxFps`), and only changes visibly every few seconds; with Motion "Still" it
  draws once and then once a minute. The runner already stops it when the wallpaper is covered, in
  full-screen apps and games, on battery saver and with Calm or reduced motion.
- Renders at CSS pixels (capped at 2560 x 1440, the photo's own detail), one pass, five texture
  reads a pixel. No per-frame CPU work beyond a dozen uniforms.
- Images: about 2 MB, loaded once and decoded off the main thread (`createImageBitmap`).
- No WebGL2, a software GPU, or a small preview (gallery tiles): it falls back to the old pixel
  painter, which is cheap and needs no images. So previews and tests are unchanged.

## Open questions

- Should the pixel City Night stay available as its own look ("Pixel City")? Wave 1 keeps it only as
  the fallback.
- More cities later (Shanghai at night as a "Night only" variant, a daytime harbour)? Same pipeline,
  one bake each.

## Waves

1. **This PR:** bake + renderer + fallback, tests for the lighting maths, before/after stills.
2. See it on Campton's monitors (175 % screen, three displays, "One sky across monitors").
3. If Campton wants: a second city, and real cloud drift from a second photo layer.
