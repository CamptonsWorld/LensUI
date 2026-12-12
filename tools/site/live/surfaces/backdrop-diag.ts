// Graphics check for the website's Backdrop Lab (backdrop.html?diag=1). The Lab needs more from the
// graphics card than anything else on the site, and on some setups starting it takes the whole page
// down, which leaves no error to read. This runs what the Lab does one small step at a time, shows a
// big step number before each one, and notes the step in localStorage first, so after a crash either
// the number last seen or the note says which step did it.
import { BackdropRenderer, MODES, defaultState, lookFragmentSource } from "../../../../src/studio/backdrop/engine";
import { FULLSCREEN_VS, FINISH_FS } from "../../../../src/studio/backdrop/engine/glsl";

const KEY = "lens.labdiag";
const read = (): { step: number; name: string } | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { return null; } };
const note = (v: unknown) => { try { v === null ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* no storage here */ } };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ATTRS = { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: true, powerPreference: "low-power" } as const;

type Step = { name: string; run: (out: (s: string) => void) => void | Promise<void> };

function program(gl: WebGL2RenderingContext, vs: string, fs: string): { p: WebGLProgram; ms: number } {
  const t0 = performance.now();
  const mk = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const p = gl.createProgram()!;
  gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "link failed");
  return { p, ms: Math.round(performance.now() - t0) };
}

export function runDiag(root: HTMLElement): void {
  document.documentElement.style.background = "#0b0c12";
  root.innerHTML = `<div style="font:15px/1.5 system-ui,sans-serif;color:#e8e8ee;padding:22px 26px;height:100vh;box-sizing:border-box;overflow:auto">
    <h1 style="margin:0 0 4px;font-size:22px">Backdrop Lab graphics check</h1>
    <p style="margin:0 0 14px;color:#a6a8b8">It runs what the Lab does, one step at a time. If the page dies, remember the big number.</p>
    <div style="display:flex;gap:18px;align-items:center;margin-bottom:14px">
      <div id="d-n" style="font:800 64px/1 system-ui;min-width:96px;text-align:center;color:#fff">0</div>
      <div><div id="d-name" style="font-weight:650;font-size:18px">Ready</div><div id="d-state" style="color:#a6a8b8">Not started</div></div>
    </div>
    <p id="d-prev" style="display:none;margin:0 0 12px;padding:10px 14px;border-radius:12px;background:#3b1820;color:#fecdd3"></p>
    <p style="display:flex;gap:8px;flex-wrap:wrap;margin:0 0 14px">
      <button id="d-all" style="height:38px;padding:0 16px;border-radius:999px;border:0;font:600 14px system-ui;cursor:pointer">Run all steps</button>
      <button id="d-one" style="height:38px;padding:0 16px;border-radius:999px;border:1px solid #555;background:none;color:#fff;font:600 14px system-ui;cursor:pointer">Run one step</button>
      <button id="d-copy" style="height:38px;padding:0 16px;border-radius:999px;border:1px solid #555;background:none;color:#fff;font:600 14px system-ui;cursor:pointer">Copy the report</button>
    </p>
    <canvas id="d-c" width="320" height="200" style="display:block;width:320px;height:200px;border-radius:10px;background:#000;margin-bottom:12px"></canvas>
    <pre id="d-log" style="margin:0;white-space:pre-wrap;font:12.5px/1.5 ui-monospace,Consolas,monospace;color:#c9cbd8"></pre>
  </div>`;
  const $ = (id: string) => root.querySelector<HTMLElement>(`#${id}`)!;
  const log = (s: string) => { $("d-log").textContent += s + "\n"; };
  const canvas = $("d-c") as unknown as HTMLCanvasElement;
  let gl: WebGL2RenderingContext | null = null;
  let renderer: BackdropRenderer | null = null;
  const quad = (g: WebGL2RenderingContext) => { g.bindVertexArray(g.createVertexArray()); g.drawArrays(g.TRIANGLES, 0, 3); g.finish(); };
  // Reading a pixel back makes the graphics card finish the drawing before the step is called passed.
  const probe = document.createElement("canvas"); probe.width = probe.height = 1;
  let flush: () => void = () => {};
  const SIMPLE_FS = `#version 300 es\nprecision highp float; out vec4 o; void main(){ o = vec4(0.3,0.5,0.9,1.0); }`;

  const steps: Step[] = [
    { name: "Basic graphics (WebGL 1) and which graphics card", run: (out) => {
      const c = document.createElement("canvas"); const g = c.getContext("webgl");
      if (!g) throw new Error("no WebGL 1");
      const ext = g.getExtension("WEBGL_debug_renderer_info");
      out(`card: ${ext ? g.getParameter(ext.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)}`);
      out(`browser: ${navigator.userAgent}`);
      out(`screen: ${screen.width}x${screen.height} at ${devicePixelRatio}x`);
      g.getExtension("WEBGL_lose_context")?.loseContext();
    } },
    { name: "Newer graphics (WebGL 2), plain", run: (out) => {
      const c = document.createElement("canvas"); c.width = 64; c.height = 64;
      const g = c.getContext("webgl2") as WebGL2RenderingContext | null;
      if (!g) throw new Error("no WebGL 2");
      g.clearColor(0.2, 0.4, 0.8, 1); g.clear(g.COLOR_BUFFER_BIT); g.finish();
      out(`version: ${g.getParameter(g.VERSION)}`);
      g.getExtension("WEBGL_lose_context")?.loseContext();
    } },
    { name: "WebGL 2 with the Lab's settings, without choosing a graphics card", run: (out) => {
      const c = document.createElement("canvas"); c.width = 64; c.height = 64;
      const { powerPreference: _skip, ...rest } = ATTRS;
      const g = c.getContext("webgl2", rest) as WebGL2RenderingContext | null;
      if (!g) throw new Error("no WebGL 2 with these settings");
      g.clearColor(0.2, 0.4, 0.8, 1); g.clear(g.COLOR_BUFFER_BIT); g.finish();
      out("ok without a power choice");
      g.getExtension("WEBGL_lose_context")?.loseContext();
    } },
    { name: "WebGL 2 asking for the power-saving graphics card, as the Lab does", run: (out) => {
      gl = canvas.getContext("webgl2", ATTRS) as WebGL2RenderingContext | null;
      if (!gl) throw new Error("no WebGL 2");
      out(`version: ${gl.getParameter(gl.VERSION)} · max texture ${gl.getParameter(gl.MAX_TEXTURE_SIZE)}`);
      out(`background compile: ${gl.getExtension("KHR_parallel_shader_compile") ? "yes" : "no"} · float targets: ${gl.getExtension("EXT_color_buffer_float") ? "yes" : "no"}`);
    } },
    { name: "A tiny shader, compiled and drawn", run: (out) => { const { p, ms } = program(gl!, FULLSCREEN_VS, SIMPLE_FS); gl!.useProgram(p); quad(gl!); out(`${ms} ms`); } },
    { name: "A half-float picture to draw into", run: (out) => {
      const g = gl!; const ok = !!g.getExtension("EXT_color_buffer_float");
      const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t);
      g.texImage2D(g.TEXTURE_2D, 0, ok ? g.RGBA16F : g.RGBA8, 320, 200, 0, g.RGBA, ok ? g.HALF_FLOAT : g.UNSIGNED_BYTE, null);
      const fb = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0);
      out(`status ${g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE ? "complete" : "incomplete"}`);
      quad(g); g.bindFramebuffer(g.FRAMEBUFFER, null); g.deleteFramebuffer(fb); g.deleteTexture(t);
    } },
    { name: "The Lab's finishing shader", run: (out) => { out(`${program(gl!, FULLSCREEN_VS, FINISH_FS).ms} ms`); } },
    { name: "The first look's shader (Mesh), compiled and drawn", run: (out) => { const { p, ms } = program(gl!, FULLSCREEN_VS, lookFragmentSource("mesh")); const t0 = performance.now(); gl!.useProgram(p); quad(gl!); out(`compile ${ms} ms, first draw ${Math.round(performance.now() - t0)} ms`); } },
    { name: "Every look's shader, one after another", run: async (out) => {
      for (const m of MODES) {
        $("d-state").textContent = `Compiling ${m.name ?? m.id}`;
        note({ step: 9, name: `Every look's shader: ${m.id}` });
        await sleep(120);
        try { const t0 = performance.now(); const { p, ms } = program(gl!, FULLSCREEN_VS, lookFragmentSource(m.id)); gl!.useProgram(p); quad(gl!); out(`${m.id}: compile ${ms} ms, first draw ${Math.round(performance.now() - t0 - ms)} ms`); } catch (e) { out(`${m.id}: FAILED ${String((e as Error).message).slice(0, 120)}`); }
      }
    } },
    { name: "The Lab's own renderer draws Mesh", run: async (out) => {
      gl?.getExtension("WEBGL_lose_context")?.loseContext(); gl = null;
      const c2 = document.createElement("canvas"); c2.width = 640; c2.height = 400; c2.style.cssText = canvas.style.cssText; canvas.replaceWith(c2);
      const t0 = performance.now();
      renderer = new BackdropRenderer(c2, { preserve: true });
      renderer.replace(defaultState("mesh")); renderer.render(3);
      flush = () => { const x = probe.getContext("2d")!; x.drawImage(c2, 0, 0, 1, 1); x.getImageData(0, 0, 1, 1); };
      flush();
      out(`${Math.round(performance.now() - t0)} ms`);
    } },
    { name: "The Lab's renderer draws every look for a moment", run: async (out) => {
      for (const m of MODES) {
        $("d-state").textContent = `Drawing ${m.name ?? m.id}`;
        note({ step: 11, name: `Renderer draws: ${m.id}` });
        await sleep(120);
        const t0 = performance.now();
        try { renderer!.replace(defaultState(m.id)); for (let i = 0; i < 4; i++) renderer!.render(3 + i * 0.1); flush(); out(`${m.id}: ${Math.round(performance.now() - t0)} ms`); } catch (e) { out(`${m.id}: FAILED ${String((e as Error).message).slice(0, 120)}`); }
      }
    } },
  ];

  let next = 0, busy = false;
  const prev = read();
  if (prev) { const p = $("d-prev"); p.style.display = "block"; p.textContent = `Last time this check stopped during step ${prev.step}: ${prev.name}.`; log(`previous run stopped during step ${prev.step}: ${prev.name}`); }
  async function one(): Promise<boolean> {
    if (next >= steps.length) return false;
    const s = steps[next], n = next + 1;
    $("d-n").textContent = String(n); $("d-name").textContent = s.name; $("d-state").textContent = "Starting in a moment";
    note({ step: n, name: s.name });
    await sleep(1500); // long enough to read the number before the step runs
    $("d-state").textContent = "Running";
    await sleep(60);
    try { await s.run((t) => log(`  ${t}`)); log(`${n}. ${s.name}: ok`); $("d-state").textContent = "Passed"; }
    catch (e) { log(`${n}. ${s.name}: FAILED ${String((e as Error)?.message ?? e).slice(0, 200)}`); $("d-state").textContent = "Failed (the page survived)"; }
    next++;
    if (next >= steps.length) { note(null); $("d-name").textContent = "All steps ran"; $("d-state").textContent = "The page survived every step"; }
    return next < steps.length;
  }
  $("d-all").addEventListener("click", async () => { if (busy) return; busy = true; while (await one()) { /* next */ } busy = false; });
  $("d-one").addEventListener("click", async () => { if (busy) return; busy = true; await one(); busy = false; });
  $("d-copy").addEventListener("click", () => { void navigator.clipboard?.writeText($("d-log").textContent ?? "").catch(() => {}); const r = document.createRange(); r.selectNodeContents($("d-log")); const sel = getSelection(); sel?.removeAllRanges(); sel?.addRange(r); });
}
