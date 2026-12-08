// Lens brand kit gallery: builds every sheet from Lens's real CSS (../tokens) and KIT_DATA.
(function () {
  const D = window.KIT_DATA;
  const q = new URLSearchParams(location.search);
  const root = document.documentElement;
  const scheme = q.get("scheme") || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
  root.dataset.scheme = scheme;
  if (q.get("render")) document.body.classList.add("render", "kit-freeze");
  if (q.get("poster")) document.body.classList.add("render", "poster", "kit-freeze");

  const icon = (name, extra = "") =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" ${extra}>${D.util[name] || ""}</svg>`;
  const orb = (size, cls = "") =>
    `<span class="orb-box ${cls}" style="width:${size}px;height:${size}px"><span class="lens-cloud"><i></i><i></i><i></i><i></i><i></i><i></i></span></span>`;
  const appImg = (id, size) => `<img src="data:image/svg+xml,${encodeURIComponent(D.apps[id])}" width="${size}" height="${size}" alt="${id}">`;
  const head = (no, title, lede) =>
    `<div class="sheet-head"><span class="sheet-no">${no}</span><h2>${title}</h2></div>${lede ? `<p class="sheet-lede">${lede}</p>` : ""}`;
  const sw = (name, hex, use, chipStyle) =>
    `<div class="sw"><div class="chip" style="background:${chipStyle || hex}"></div><div class="txt"><b>${name}</b><span class="hex">${hex}</span><span class="use">${use}</span></div></div>`;

  const S = [];

  // 00 Hero
  S.push({ id: "hero", cls: "hero span-3", html: `<div class="stars"></div>
    <div><p class="sheet-no" style="color:#71717a">LENS BRAND KIT · v0.6 · DECEMBER 2026</p>
    <h1>Lens</h1><p class="tag">A little magic across your desktop. Any model. Your PC. No telemetry, ever.</p>
    <div class="promises"><span>Helpful everywhere</span><span>Any model you choose</span><span>Local by default</span><span>No telemetry, ever</span></div>
    <p class="meta">The open-source desktop for Windows 10 and 11: a Dock, a Top Bar, a launcher, themes, and Lens Magic. Obsidian monochrome chrome, colour only where it's earned, smooth on every open and close.</p></div>
    <img class="hero-logo" src="logo/lens-logo.svg" alt="Lens logo">` });

  // 01 Logo
  const logoSizes = [256, 128, 64, 48, 32, 24, 16];
  const logoRow = (bg) => `<div class="well ${bg}"><div class="logo-row">${logoSizes.map((s) => `<figure><img src="logo/lens-logo.svg" width="${s}" height="${s}" alt=""><figcaption>${s}px</figcaption></figure>`).join("")}</div></div>`;
  S.push({ id: "logo", cls: "span-2", html: head("01", "Logo", "A silver lens holding the colour inside. The full rainbow logo is for brand moments only: the site hero, About, the installer, the tray. Never an app icon (Lens Browser's tile is the one flat exception).") + `
    <div class="grid cols-2">${logoRow("on-dark")}${logoRow("on-light")}</div>
    <div class="grid cols-3" style="margin-top:16px">
      <div class="well on-dark"><p class="label" style="color:#a1a1aa">Lockup, dark</p><div class="lockup" style="font-size:30px;color:#fafafa"><img src="logo/lens-logo.svg" width="48" height="48" alt="">Lens</div></div>
      <div class="well on-light"><p class="label" style="color:#52525b">Lockup, light</p><div class="lockup" style="font-size:30px;color:#18181b"><img src="logo/lens-logo.svg" width="48" height="48" alt="">Lens</div></div>
      <div class="well on-wall"><p class="label" style="color:#fff">On a wallpaper</p><div class="lockup" style="font-size:30px;color:#fff"><img src="logo/lens-logo.svg" width="48" height="48" alt="">Lens</div></div>
    </div>
    <div class="grid cols-2" style="margin-top:16px">
      <div class="well" style="display:flex;gap:20px;align-items:center"><span class="clear-space"><img src="logo/lens-logo.svg" width="72" height="72" alt=""></span>
        <ul class="rules"><li class="do">Keep clear space of half the mark on every side.</li><li class="do">Smallest size 16 px (use lens-logo-small.svg under 48 px).</li><li class="do">Wordmark: "Lens", Arial Rounded MT Bold, weight 800 look, tight tracking.</li></ul></div>
      <div class="well"><ul class="rules"><li class="dont">Don't recolour, outline, rotate, flip or spin the mark.</li><li class="dont">Don't add glows, drop shadows or a bubble behind it.</li><li class="dont">Don't use it as an app icon or a button.</li><li class="dont">Don't place it on busy imagery without the dark lens rim showing.</li></ul></div>
    </div>` });

  // 02 Orb
  const orbSizes = [16, 20, 24, 32, 48, 64, 96, 128, 200];
  const orbRow = (bg) => `<div class="well ${bg}"><div class="orb-row">${orbSizes.map((s) => `<figure>${orb(s, s >= 96 ? "hero-orb" : "")}<figcaption>${s}px</figcaption></figure>`).join("")}</div></div>`;
  S.push({ id: "orb", html: head("02", "The Lens orb", "Lens Magic's face. A billowing rainbow nebula in a dark lens (src/styles/lens-cloud.css). It billows; it never spins or flips. 24 px and under takes the small pose: colour fills the disc, one glint, no blur.") + `
    <div class="grid">${orbRow("on-dark")}${orbRow("on-light")}${orbRow("on-wall")}</div>
    <div class="grid cols-2" style="margin-top:16px">
      <div class="well"><ul class="rules"><li class="do">Use the orb wherever the UI says "this is Lens Magic": panel headers, method tiles, empty states.</li><li class="do">Markup: &lt;span class="lens-cloud"&gt; with six &lt;i&gt; inside any circle.</li><li class="do">Hover or acting: billow faster and brighter (.is-billowing).</li></ul></div>
      <div class="well"><ul class="rules"><li class="dont">No coloured bubble with a white sparkle inside, for Magic or anything else.</li><li class="dont">No rotation, no spinning loader, no flip.</li><li class="dont">Reduced motion: the orb holds still.</li></ul></div>
    </div>` });

  // 03 Colour
  S.push({ id: "colour", cls: "span-3", html: head("03", "Colour", "Obsidian monochrome chrome. Matte, not glossy: depth comes from luminance steps and a hairline, never glare or neon. Colour is earned.") + `
    <p class="label">Surfaces, dark (Obsidian)</p>
    <div class="ladder" style="margin-bottom:16px">${[["#050507","Orb lens"],["#08080b","Base"],["#09090b","Chrome"],["#111116","Elevated"],["#17171b","Tile flat"],["#18181b","App tile"],["#23242a","Tile top"]].map(([h, n]) => `<div style="background:${h};color:#a1a1aa">${n}<br>${h}</div>`).join("")}</div>
    <p class="label">Surfaces, light (Alabaster)</p>
    <div class="ladder" style="margin-bottom:22px">${[["#e4e4e7","Hairline fill"],["#ececf0","Tile bottom"],["#eeeef0","Base"],["#f1f1f3","Tile flat"],["#fafafa","Chrome"],["#ffffff","Elevated"]].map(([h, n]) => `<div style="background:${h};color:#52525b">${n}<br>${h}</div>`).join("")}</div>
    <div class="grid cols-2">
      <div><p class="label">Text, dark</p><div class="swatches">${sw("fg", "#fafafa", "Titles, body")}${sw("fg-2", "#e4e4e7", "Soft labels")}${sw("secondary", "#a1a1aa", "Section labels")}${sw("muted", "#71717a", "Metadata")}</div></div>
      <div><p class="label">Text, light</p><div class="swatches">${sw("fg", "#18181b", "Titles, body")}${sw("fg-2", "#27272a", "Soft labels")}${sw("secondary", "#52525b", "Section labels")}${sw("muted", "#63636b", "Metadata (5.4:1)")}</div></div>
    </div>
    <div class="grid cols-2" style="margin-top:22px">
      <div><p class="label">Semantic, quick-control fills</p><div class="swatches">${sw("Volume", "#60a5fa", "Blue")}${sw("Night mode", "#fbbf24", "Amber")}${sw("Audio", "#38bdf8", "Cyan")}${sw("Power", "#34d399", "Emerald")}</div></div>
      <div><p class="label">Window buttons</p><div class="swatches">${sw("Minimise", "#febc2e", "Yellow, first")}${sw("Maximise", "#28c840", "Green, middle")}${sw("Close", "#ff5f57", "Red, last")}${sw("Hairline", "rgb(255 255 255 / 0.11)", "--lens-border", "#1d1d21")}</div></div>
    </div>
    <div class="grid cols-2" style="margin-top:22px">
      <div><p class="label">Status, dark / light</p><div class="swatches">${sw("Link", "#60a5fa / #1d4ed8", "--lens-link", "linear-gradient(90deg,#60a5fa 50%,#1d4ed8 50%)")}${sw("Positive", "#4ade80 / #15803d", "--lens-positive", "linear-gradient(90deg,#4ade80 50%,#15803d 50%)")}${sw("Danger", "#fb7185 / #be123c", "--lens-danger", "linear-gradient(90deg,#fb7185 50%,#be123c 50%)")}</div></div>
      <div><p class="label">The one rainbow moment: the orb's spectrum</p><div class="spectrum"></div><p class="sub" style="margin-top:8px">hsl(0 95% 60%) · hsl(45 95% 58%) · hsl(140 90% 52%) · hsl(195 95% 58%) · hsl(255 95% 66%) · hsl(306 95% 62%). Screen-blended, saturate 1.35, hue drifting ±12°.</p>
      <p class="label" style="margin-top:16px">Accent</p><p class="sub" style="font-size:12px;color:var(--lens-fg-secondary)">The person's accent (Color Wheel or Windows accent) shows only on things that are on or selected: switch tracks, running marks, focus rings, fills, selected chips, the one primary button. Always through the accent tokens (--lens-accent-ui, --lens-accent-fill and their on- inks), computed for contrast: UI ≥ 3:1, text on fill ≥ 4.5:1. Default is monochrome.</p></div>
    </div>` });

  // 04 Type
  S.push({ id: "type", html: head("04", "Type", "Arial Rounded MT Bold, then Segoe UI Variable and system-ui. Strong type and spacing replace boxes, lines and labels.") + `
    <p class="type-hero">Aa Lens</p>
    <p class="type-glyphs">ABCDEFGHIJKLM abcdefghijklm 0123456789 · → ✓</p>
    <div class="type-scale">
      <div><span class="spec">Display · 64 / 800</span><span style="font-size:44px;font-weight:800;letter-spacing:-0.02em;line-height:1.1">Make your desktop</span></div>
      <div><span class="spec">Surface title · 13 / 600</span><span style="font-size:13px;font-weight:600">Quick settings</span></div>
      <div><span class="spec">Section label · 11 / 700, 0.04em</span><span style="font-size:11px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:var(--lens-fg-secondary)">Sound &amp; mixer</span></div>
      <div><span class="spec">Body, control · 12.5 / 500–600</span><span style="font-size:12.5px;font-weight:600">Keep icons clear of the Dock</span></div>
      <div><span class="spec">Metadata · 10.5–11 / 500</span><span style="font-size:11px;color:var(--lens-fg-muted)">Updated 2 minutes ago · 3 apps open</span></div>
      <div><span class="spec">Numbers · tabular-nums</span><span class="nums">Sat, Nov 21 · 03:30 PM · 82%</span></div>
    </div>
    <p class="sub" style="margin-top:12px">font-family: "Arial Rounded MT Bold", "Arial Rounded MT", "Segoe UI Variable", system-ui, sans-serif. Where Arial Rounded isn't installed, Nunito is a close open-source stand-in (included in fonts/).</p>` });

  // 05 Finishes
  const fams = [["everyday", "Everyday"], ["glass", "Glass & light"], ["bold", "Bold"], ["materials", "Materials"]];
  const finCls = (f) => (f.id === "classic" ? "df-classic" : `df-on df-${f.id}${f.ink === "theme" ? "" : ` df-ink-${f.ink}`}`);
  const plate = (cls) => `<div class="dfp ${cls}"><div class="dfp-plate"><span class="dfp-tile dfp-tool">${icon("search")}</span>${[1, 2, 3, 4].map((n) => `<span class="dfp-tile"><span class="dfp-app dfp-app-${n}"></span></span>`).join("")}<span class="dfp-divider"></span><span class="dfp-tile dfp-tool">${icon("settings")}</span></div></div>`;
  S.push({ id: "finishes", cls: "span-3", html: head("05", "Finishes and materials", "24 Dock finishes in four families of six, rendered with Lens's own finishes.css. The finish is the material of the Dock, and every flyout of the desktop wears it too. Matte is the default.") + `
    <div class="fin-grid">${fams.map(([fid, fl]) => `<div class="fam">${fl}</div>` + D.finishes.filter((f) => f.family === fid).map((f) => `<div class="fin">${plate(finCls(f))}<b>${f.label}${f.id === "matte" ? " · default" : ""}</b><span class="d">${f.d}</span></div>`).join("")).join("")}
      <div class="fam">Edges · a rim layered over any finish (shown on Matte)</div>
      ${D.edges.map((e) => `<div class="fin">${plate(`df-on df-matte ${e.id === "none" ? "" : `de-on de-${e.id}`}`)}<b>${e.label}</b><span class="d">${e.d}</span></div>`).join("")}
    </div>
    <p class="label" style="margin-top:28px">Surfaces: flat matte is the house material</p>
    <div class="materials">
      <div><div class="mat-stage"><div class="mat-panel mat-matte"><span class="t">Flat matte</span><div class="row"></div><div class="row s"></div></div></div><p class="sub" style="margin-top:6px">Default for every panel and flyout: a solid base, a 1px hairline, a faint top highlight. Readable over any wallpaper.</p></div>
      <div><div class="mat-stage"><div class="mat-panel mat-glass"><span class="t">Frost glass</span><div class="row"></div><div class="row s"></div></div></div><p class="sub" style="margin-top:6px">A Dock finish, chosen by the person. Flyouts stay on a solid base under any material: no backdrop blur on panels.</p></div>
      <div><div class="mat-stage"><div class="mat-panel mat-smoke"><span class="t">Smoked glass</span><div class="row"></div><div class="row s"></div></div></div><p class="sub" style="margin-top:6px">Dark smoked glass with a reflective lip. Materials that keep their colour bring their own ink, hairline and card tokens.</p></div>
    </div>` });

  // 06 Motion
  const parseLinear = (str) => {
    const parts = str.split(",").map((s) => s.trim().split(/\s+/));
    const pts = parts.map(([v, p]) => ({ v: +v, x: p ? parseFloat(p) / 100 : null }));
    pts[0].x ??= 0; pts[pts.length - 1].x ??= 1;
    for (let i = 0; i < pts.length; i++) if (pts[i].x === null) { let j = i; while (pts[j].x === null) j++; const a = pts[i - 1].x, b = pts[j].x; for (let k = i; k < j; k++) pts[k].x = a + ((b - a) * (k - i + 1)) / (j - i + 1); }
    return pts.map((p) => [p.x, p.v]);
  };
  const bez = (x1, y1, x2, y2) => { const o = []; for (let t = 0; t <= 1.0001; t += 0.02) { const m = 1 - t; o.push([3 * m * m * t * x1 + 3 * m * t * t * x2 + t * t * t, 3 * m * m * t * y1 + 3 * m * t * t * y2 + t * t * t]); } return o; };
  const cssVar = (n) => getComputedStyle(root).getPropertyValue(n).trim();
  const curveSvg = (pts) => { const P = (x, y) => `${(14 + x * 172).toFixed(1)},${(176 - y * 130).toFixed(1)}`; return `<svg viewBox="0 0 200 200"><line x1="14" y1="176" x2="186" y2="176" stroke="currentColor" stroke-opacity=".18"/><line x1="14" y1="46" x2="186" y2="46" stroke="currentColor" stroke-opacity=".18" stroke-dasharray="3 4"/><polyline fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="${pts.map(([x, y]) => P(x, y)).join(" ")}"/></svg>`; };
  const motionHtml = () => {
    const lin = (n) => parseLinear(cssVar(n).replace(/^linear\(|\)$/g, ""));
    const curves = [
      ["Open", "--lens-ease-open", lin("--lens-ease-open"), "sampled spring 520/37"],
      ["Close", "--lens-ease-close", bez(0.4, 0, 0.2, 1), "cubic-bezier(.4,0,.2,1)"],
      ["State", "--lens-ease-out", bez(0.22, 1, 0.36, 1), "cubic-bezier(.22,1,.36,1)"],
      ["Move", "--lens-ease-in-out", bez(0.65, 0, 0.35, 1), "cubic-bezier(.65,0,.35,1)"],
      ["Press release", "--lens-ease-spring", lin("--lens-ease-spring"), "spring, bounce ≈ 0.2"],
    ];
    const durs = [["instant", 80], ["fast", 140], ["base", 180], ["slow", 240], ["pop", 260], ["open", 360], ["close", 200, 1], ["exit", 150, 1], ["press-in", 70], ["press-release", 220]];
    return head("06", "Motion", "Smooth is a must: a surface that snaps open or shut is a bug. Open on the spring, close softly, closing quicker than opening. Only transform and opacity move.") + `
    <div class="curves">${curves.map(([n, v, p, c]) => `<div class="curve">${curveSvg(p)}<b>${n}</b><code>${v}<br>${c}</code></div>`).join("")}</div>
    <div class="grid cols-2" style="margin-top:22px;align-items:start">
      <div class="durs"><p class="label">Durations</p>${durs.map(([n, ms, c]) => `<div class="dur"><code>--lens-dur-${n}</code><span class="bar"><i class="${c ? "close" : ""}" style="width:${(ms / 360) * 100}%"></i></span><span>${ms} ms</span></div>`).join("")}
        <p class="sub">Stagger 30 ms · enter scale 0.96 · press scale 0.97 · a press stays visible ≥ 90 ms.</p></div>
      <div><p class="label">Try it</p><div class="demo no-poster"><div style="display:grid;gap:8px"><button class="btn primary" id="demo-btn">Open the pop-out</button><span class="sub">Opens on --lens-ease-open over 360 ms, closes on --lens-ease-close over 200 ms.</span></div><div class="demo-stage"><div class="demo-bar"></div><div class="demo-panel" id="demo-panel"><b style="font-size:12.5px">Quick settings</b><div class="row"></div><div class="row s"></div><div class="row"></div></div></div></div>
      <ul class="rules" style="margin-top:14px"><li class="do">Things open from 6–12 px away and from scale 0.96, never from 0.</li><li class="do">Interruptible: reopening while closing reverses from where it is.</li><li class="do">Reduced motion collapses opens and closes to 1 ms; feedback stays through colour and depth.</li><li class="dont">No JS animation loops, no width/height/top/left animation, no invented curves.</li></ul></div>
    </div>`;
  };
  S.push({ id: "motion", cls: "span-2", html: "", late: motionHtml });

  // 07 Icons
  const names = { monitor: "Monitor", startup: "Startup", timer: "Timer", calculator: "Calculator", color: "Colour", notes: "Notes", power: "Power", network: "Network", clipboard: "Clipboard", feeds: "Feeds", messages: "Messages", settings: "Settings", apps: "Lens Apps", command: "Command", music: "Music", cleaner: "Cleaner", browser: "Lens Browser" };
  S.push({ id: "icons", html: head("07", "Icons", "Lens's own apps: a bold white glyph (stroke 2.5 on a 24 px grid, round caps) on a plain matte #18181B tile with one 10% hairline. No gradient, glow or tint. Third-party icons are never touched.") + `
    <div class="app-icons">${Object.keys(D.apps).map((id) => `<figure>${appImg(id, 56)}<figcaption>${names[id] || id}</figcaption></figure>`).join("")}</div>
    <div class="grid cols-2" style="margin-top:20px">
      <div class="well"><p class="label">Sizes · 64 / 40 / 24 / 16</p><div class="icon-sizes">${[64, 40, 24, 16].map((s) => appImg("notes", s)).join("")}${[64, 40, 24, 16].map((s) => appImg("browser", s)).join("")}</div></div>
      <div class="well"><p class="label">Utility icons · Lucide, stroke 2–2.6, no bubble</p><div class="util">${Object.keys(D.util).slice(0, 24).map((n) => `<span>${icon(n)}</span>`).join("")}</div></div>
    </div>` });

  // 08 Components
  const qsIcons = [["wifi", "Wi-Fi", "Home", 1, "var(--lens-accent-ui)"], ["moon", "Night mode", "Until 7 AM", 1, "#fbbf24"], ["volume-2", "Sound", "Speakers", 0], ["power", "Power", "Balanced", 1, "#34d399"]];
  S.push({ id: "components", cls: "span-2", html: head("08", "Components", "Built with the same tokens as the app. Pop-outs join their bar flush at 0 px, rounded only on the outer corners. Every pop-out has the same small × and closes on Escape.") + `
    <div class="comp-grid">
      <div class="comp"><p class="label">Top Bar</p><div class="topbar-mini">${icon("chevron-left")}<span style="font-weight:700">Desktops</span>${icon("chevron-right")}<span class="grow">Lens Browser</span>${orb(18)}${icon("wifi")}${icon("volume-2")}${icon("settings")}<span class="tnum" style="font-weight:600">03:30 PM</span></div>
        <div class="flyout" style="margin:-14px 0 0 auto;width:78%"><span class="x">${icon("x")}</span><b style="font-size:13px">Sound</b><div class="fill" style="--c:#60a5fa"><i style="width:68%"></i><b style="left:calc(68% - 6px)"></b><span>Volume<em>68%</em></span></div></div></div>
      <div class="comp"><p class="label">Search capsule · switches</p><div class="capsule">${icon("search")}<span>Apps, files, settings</span></div>
        <div class="row-c"><span class="switch on"></span><span>On</span><span class="switch"></span><span>Off</span><span class="switch night"></span><span>Night mode</span></div>
        <div class="fill" style="--c:#fbbf24"><i style="width:42%"></i><b style="left:calc(42% - 6px)"></b><span>Brightness<em>42%</em></span></div></div>
      <div class="comp"><p class="label">Quick settings tiles</p><div class="qs-tiles">${qsIcons.map(([i, n, s, on, c]) => `<div class="qs-tile ${on ? "on" : ""}" style="${c ? `--c:${c}` : ""}"><span class="ic">${icon(i)}</span><span><b>${n}</b><small>${s}</small></span></div>`).join("")}</div></div>
      <div class="comp"><p class="label">Buttons · chips</p><div class="row-c"><button class="btn primary">Make it mine</button><button class="btn">Preview</button><button class="btn ghost">Skip</button></div>
        <div class="chips"><span class="chip-c sel">Quick</span><span class="chip-c">Theme</span><span class="chip-c">All</span></div>
        <div class="seg" style="justify-self:start"><button aria-pressed="true">Simple</button><button aria-pressed="false">Advanced</button></div></div>
      <div class="comp"><p class="label">Menu</p><div class="menu"><div>${icon("folder")}Open</div><div class="hl">${icon("sparkles")}Ask Lens Magic<kbd>Alt Space</kbd></div><div>${icon("scissors")}Snip<kbd>Win Shift S</kbd></div><hr><div>${icon("settings")}Dock settings</div></div></div>
      <div class="comp"><p class="label">Lens Magic · done · tooltip</p><div class="magic-head">${orb(24)}<b>Lens Magic</b><span class="sub">Local · Llama 3.2</span></div>
        <div class="done"><span class="disc"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></span><span><b style="display:block;font-size:12.5px">Desktop tidied</b><span class="sub">14 files in 4 folders · Undo</span></span></div>
        <span class="pill-tip" style="justify-self:start">Snip a region</span></div>
      <div class="comp"><p class="label">Window buttons</p><div class="win"><div class="win-bar"><span class="lights"><i style="background:#febc2e"></i><i style="background:#28c840"></i><i style="background:#ff5f57"></i></span><span>Notes</span></div><div class="win-body"><div class="row"></div><div class="row s"></div></div></div><span class="sub">Yellow · Green · Red by default, 12 px, 20 px centre to centre, straight on the title bar. Window roundness 0–20 px (8 px default).</span></div>
      <div class="comp"><p class="label">Toast</p><div class="toast">${icon("bell", 'style="width:15px;height:15px"')}<span>Theme applied: Tokyo Night</span><span class="act">Undo</span></div><div class="toast"><span style="color:var(--lens-danger)">●</span><span>Couldn't reach Ollama</span><span class="act">Try again</span></div></div>
      <div class="comp"><p class="label">Approval card</p><div class="approve"><div class="magic-head">${orb(20)}<b>Lens wants to book this table</b></div><p>Fri 8 PM · 2 people · Osteria Nova. Payments and bookings always wait for you.</p><div class="row-c"><button class="btn primary">Book it</button><button class="btn">Not now</button></div></div></div>
    </div>` });

  // 09 Screens
  const cap = (f) => f.replace(/^\d+-|\.(png|jpg)$/g, "").replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
  S.push({ id: "screens", cls: "span-3", html: head("09", "Key surfaces", "Real renders of Lens from the parity harness and the website: Lens Browser, first-run setup, Lens Magic, Settings, the Desktop drawer, toasts, themes and Lens Mobile.") + `
    <div class="shots">${D.shots.map((f) => `<figure><img src="screenshots/${f}" alt="${cap(f)}" loading="lazy"><figcaption>${cap(f)}</figcaption></figure>`).join("")}</div>` });

  // 10 Voice
  const pairs = [["A calm browser built into Lens, with an AI beside the page that asks before it acts.", "A calm browser that's part of your desktop. Ask Lens anything about a page, or let it do the clicking."], ["An AI beside every page. It stops for your OK first.", "Ask about any page. Bookings and payments wait for you."], ["Say it. Lens does it, where you can see.", "Say it. Lens does it."], ["Your AI suggests folders from names.", "Lens suggests folders from their names."], ["An assistant you can trust.", "A little magic everywhere."], ["Optimises your system.", "Moves 2.3 GB to the Recycle Bin."]];
  S.push({ id: "voice", cls: "span-2", html: head("10", "Voice") + `
    <p class="voice-line">A friend who is good with computers, sitting next to you.</p>
    <div class="traits"><span>Plain</span><span>Specific</span><span>Short</span><span>Warm</span><span>Confident</span><span>Honest</span><span>Sentence case</span><span>No exclamation marks</span></div>
    <div class="pairs">${pairs.map(([n, y]) => `<div class="pair"><div class="no"><small>Don't</small><br>${n}</div><div class="yes"><small>Do</small>${y}</div></div>`).join("")}</div>
    <p class="sub" style="margin-top:14px">Full guide: <a href="https://github.com/CamptonsWorld/LensUI/blob/main/docs/VOICE_AND_STYLE.md">docs/VOICE_AND_STYLE.md</a></p>` });

  // 11 Design flows
  const flows = [
    ["UI", "Colour is earned", "Monochrome chrome; colour only for app icons, the accent on things that are on, semantic meaning and the orb."],
    ["UI", "One shape, flush flow-outs", "Pop-outs join their bar at 0 px. Same ×, Escape and click-outside everywhere. Themes change colour, never layout."],
    ["UX", "Everything comes from somewhere", "Panels grow from the button that opened them and return to it. Things open on the display you invoked them from."],
    ["UX", "Light to look at, weighty to touch", "Every press is seen within a frame and held ≥ 90 ms. Depth, not decoration: no ripple, no glow."],
    ["UX", "Always reversible", "Every OS change is one click to undo and restores itself when Lens quits. Undo is offered right where the change happened."],
    ["Backend", "Local by default, no telemetry", "Any model the person picks, running on their PC. Nothing leaves the machine unless they connect it."],
    ["Backend", "Ask before acting", "Agents propose; bookings, payments, deletes and shell commands wait on an approval card. Secrets are never logged."],
    ["Backend", "Proof, not promises", "Every feature ships with a test that drives the real surface: settings must change the real Dock, CI boots the build before anyone gets it."],
  ];
  S.push({ id: "flows", html: head("11", "Design flows", "Principles to carry into any project: UI, UX and backend.") + `
    <div class="flows" style="grid-template-columns:repeat(2,1fr)">${flows.map(([k, b, p]) => `<div class="flow"><span class="k">${k}</span><b>${b}</b><p>${p}</p></div>`).join("")}</div>
    <div class="links" style="grid-template-columns:1fr">
      <a href="https://github.com/CamptonsWorld/LensUI/blob/main/DESIGN.md"><b>DESIGN.md</b><small>The rule book: look, surfaces, controls, motion, displays, QA</small></a>
      <a href="https://github.com/CamptonsWorld/LensUI/blob/main/CAMPTON_PHILOSOPHY.md"><b>CAMPTON_PHILOSOPHY.md</b><small>Campton's product philosophy</small></a>
      <a href="https://github.com/CamptonsWorld/LensUI/blob/main/LENS_FOR_AGENTS.md"><b>LENS_FOR_AGENTS.md</b><small>How AI agents build for Lens</small></a>
    </div>` });

  // 12 Downloads (gallery only)
  S.push({ id: "files", cls: "no-poster", html: head("12", "Files in this kit") + `
    <div class="downloads">${[["overview/lens-brand-overview.png", "Giant overview image"], ["sheets/", "Every sheet, light and dark"], ["logo/", "Logo SVG + PNG 16–1024"], ["orb/", "Orb PNGs 16–512 + animated"], ["icons/", "App icons SVG + PNG, utility icons"], ["tokens/", "CSS tokens + brand-tokens.json"], ["screenshots/", "Key surfaces"], ["fonts/", "Nunito stand-in font"]].map(([h, t]) => `<a href="${h}">${t}<br><span class="sub">${h}</span></a>`).join("")}</div>` });

  const main = document.querySelector("main");
  const only = q.get("sheet");
  main.innerHTML = `<div class="poster-title"><span class="lockup" style="font-size:22px">${orb(28)} Lens brand kit</span><span>Obsidian monochrome · colour is earned · smooth is a must · v0.6 · December 2026</span></div>` +
    S.filter((s) => !only || s.id === only).map((s) => `<section class="sheet ${s.cls || ""}" id="${s.id}">${s.html}</section>`).join("");
  for (const s of S) if (s.late) { const el = document.getElementById(s.id); if (el) el.innerHTML = s.late(); }

  const nav = document.querySelector(".kit-top nav");
  if (nav) nav.innerHTML = S.filter((s) => s.id !== "hero").map((s) => `<a href="#${s.id}">${(s.html.match(/<h2>(.*?)<\/h2>/) || [, s.id === "motion" ? "Motion" : s.id])[1].replace(/ and materials|The Lens /, "").replace(/^orb$/, "Orb")}</a>`).join("");
  document.querySelectorAll(".kit-top .seg button").forEach((b) => {
    b.setAttribute("aria-pressed", String(b.dataset.s === scheme));
    b.addEventListener("click", () => { root.dataset.scheme = b.dataset.s; document.querySelectorAll(".kit-top .seg button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); });
  });
  const btn = document.getElementById("demo-btn"), panel = document.getElementById("demo-panel");
  if (btn) btn.addEventListener("click", () => { const o = panel.classList.toggle("open"); btn.textContent = o ? "Close the pop-out" : "Open the pop-out"; });
  document.body.dataset.ready = "1";
})();
