/**
 * Zen scene renderer (Three.js). Loaded on demand with `import()` by the wallpaper scene and the
 * Studio, so no other Lens surface carries Three.js.
 *
 * Cheap by design: flat-shaded vertex colours (no textures to load), one mesh per island, trees,
 * rocks and cloud puffs as instanced meshes, no shadow maps unless quality is "high", and a
 * `low-power` GPU request so laptops stay on the integrated GPU. The caller owns the frame loop
 * and its pause rules (src/playground/runner.ts).
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { cameraAt, planScene, sunDirection, type Instance, type IslandPlan, type RGB, type ScenePlan } from "./generate";
import type { TreeStyle, ZenScene } from "./spec";

export type ZenQuality = "low" | "balanced" | "high";

export interface ZenRendererOptions {
  quality?: ZenQuality;
  /** Keep the drawing buffer (thumbnails and screenshots read the canvas back). */
  preserve?: boolean;
  onLost?: () => void;
  onRestored?: () => void;
}

const color = (c: RGB) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
const hex = (h: string) => new THREE.Color(h);

// ---------------------------------------------------------------------------------------------
// Shared geometry (built once per renderer)
// ---------------------------------------------------------------------------------------------

function at(g: THREE.BufferGeometry, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ry = 0, rz = 0) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz)), new THREE.Vector3(sx, sy, sz));
  g.applyMatrix4(m);
  return g;
}

function nonIndexed(g: THREE.BufferGeometry) {
  const n = g.index ? g.toNonIndexed() : g;
  n.deleteAttribute("uv");
  n.computeVertexNormals();
  return n;
}

function merge(parts: THREE.BufferGeometry[]) {
  return mergeGeometries(parts.map(nonIndexed))!;
}

function treeGeometry(style: TreeStyle): { trunk: THREE.BufferGeometry; leaves: THREE.BufferGeometry } {
  switch (style) {
    case "round":
      return {
        trunk: merge([at(new THREE.CylinderGeometry(0.07, 0.1, 0.7, 6), 0, 0.35, 0)]),
        leaves: merge([at(new THREE.IcosahedronGeometry(0.55, 0), 0, 1.0, 0, 1, 0.9, 1)]),
      };
    case "blossom":
      return {
        trunk: merge([at(new THREE.CylinderGeometry(0.06, 0.1, 0.75, 6), 0, 0.37, 0), at(new THREE.CylinderGeometry(0.03, 0.05, 0.45, 5), 0.15, 0.75, 0, 1, 1, 1, 0, -0.7)]),
        leaves: merge([
          at(new THREE.IcosahedronGeometry(0.5, 0), 0, 1.05, 0),
          at(new THREE.IcosahedronGeometry(0.38, 0), 0.35, 0.92, 0.12),
          at(new THREE.IcosahedronGeometry(0.34, 0), -0.32, 0.95, -0.14),
        ]),
      };
    case "palm": {
      // Each frond droops away from the trunk top, then is turned around the trunk.
      const leaves = merge(Array.from({ length: 6 }, (_, i) => at(new THREE.BoxGeometry(0.85, 0.04, 0.22), 0.4, 1.55, 0, 1, 1, 1, 0, -0.45).rotateY((i / 6) * Math.PI * 2)));
      return { trunk: merge([at(new THREE.CylinderGeometry(0.05, 0.09, 1.6, 6), 0, 0.8, 0)]), leaves };
    }
    case "pine":
    default:
      return {
        trunk: merge([at(new THREE.CylinderGeometry(0.06, 0.09, 0.5, 6), 0, 0.25, 0)]),
        leaves: merge([
          at(new THREE.ConeGeometry(0.55, 0.8, 7), 0, 0.7, 0),
          at(new THREE.ConeGeometry(0.42, 0.7, 7), 0, 1.05, 0),
          at(new THREE.ConeGeometry(0.28, 0.6, 7), 0, 1.4, 0),
        ]),
      };
  }
}

// ---------------------------------------------------------------------------------------------
// Shaders (sky, waterfall, particles). Colours arrive linear; tone mapping and the output colour
// space are applied by Three's own chunks so everything matches the lit meshes.
// ---------------------------------------------------------------------------------------------

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const SKY_FRAG = /* glsl */ `
uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uBottom; uniform vec3 uSun; uniform vec3 uSunColor;
uniform float uSunSize; uniform float uGlow; uniform float uStars; uniform float uTime; uniform float uSunOn;
varying vec3 vDir;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec3 d = normalize(vDir);
  float y = d.y;
  // Flat at the horizon so the hazy sea meets the sky without a line.
  vec3 c = y > 0.0 ? mix(uHorizon, uTop, smoothstep(0.0, 0.65, y)) : mix(uHorizon, uBottom, smoothstep(0.05, 0.6, -y));
  float s = max(dot(d, uSun), 0.0);
  c += uSunColor * (pow(s, 6.0) * 0.25 + pow(s, 48.0) * 0.6) * uGlow * uSunOn;
  float disc = smoothstep(cos(0.045 * uSunSize), cos(0.038 * uSunSize), dot(d, uSun));
  c = mix(c, uSunColor * 1.6, disc * uSunOn * step(0.01, uSunSize));
  if (uStars > 0.0 && y > 0.0) {
    vec2 g = vec2(atan(d.z, d.x) * 120.0, asin(y) * 120.0);
    vec2 cell = floor(g);
    float h = hash(cell);
    float star = step(1.0 - 0.06 * uStars, h);
    vec2 f = fract(g) - 0.5;
    float tw = 0.6 + 0.4 * sin(uTime * (1.0 + h * 3.0) + h * 40.0);
    c += vec3(star * smoothstep(0.25, 0.0, length(f)) * tw * smoothstep(0.0, 0.25, y) * uStars);
  }
  gl_FragColor = vec4(c, 1.0);
  // No tone mapping here: Three adds fog after tone mapping, so the sky matches the haze exactly.
  #include <colorspace_fragment>
}`;

const FALL_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const FALL_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uTime;
varying vec2 vUv;
void main() {
  float edge = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
  float fade = smoothstep(0.0, 0.6, vUv.y);
  float streak = 0.55 + 0.45 * sin((vUv.y * 9.0 + uTime * 2.2) * 6.2831 + sin(vUv.x * 17.0) * 1.5);
  vec3 c = mix(uColor, vec3(1.0), 0.35 + 0.35 * streak);
  gl_FragColor = vec4(c, edge * fade * (0.55 + 0.3 * streak));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const DOT_VERT = /* glsl */ `
attribute float aPhase;
uniform float uTime; uniform float uKind; uniform vec3 uMin; uniform vec3 uSize; uniform float uScale; uniform float uPx;
varying float vBlink;
void main() {
  vec3 p = position;
  float t = uTime;
  float ph = aPhase;
  if (uKind < 1.5) { // fireflies
    p += vec3(sin(t * 0.3 + ph), sin(t * 0.5 + ph * 2.0) * 0.5, cos(t * 0.4 + ph)) * 1.6;
    vBlink = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(t * 1.3 + ph * 3.0), 3.0);
  } else if (uKind < 2.5) { // petals
    p += vec3(t * 0.6 + sin(t * 0.7 + ph) * 1.4, -t * 0.55, cos(t * 0.5 + ph) * 1.2);
    vBlink = 1.0;
  } else if (uKind < 3.5) { // snow
    p += vec3(sin(t * 0.4 + ph) * 0.8, -t * (0.7 + 0.3 * fract(ph)), cos(t * 0.3 + ph) * 0.6);
    vBlink = 1.0;
  } else { // dust
    p += vec3(sin(t * 0.1 + ph) * 2.0 + t * 0.15, sin(t * 0.13 + ph) * 1.0, cos(t * 0.11 + ph) * 2.0);
    vBlink = 0.6;
  }
  p = uMin + mod(p - uMin, uSize);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = uScale * uPx * (40.0 / max(1.0, -mv.z));
  gl_Position = projectionMatrix * mv;
}`;

const DOT_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uKind;
varying float vBlink;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float r = length(q);
  float a = uKind < 1.5 ? smoothstep(0.5, 0.0, r) : smoothstep(0.5, 0.35, r);
  gl_FragColor = vec4(uColor * (uKind < 1.5 ? 1.6 : 1.0), a * vBlink);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const KIND = { none: 0, fireflies: 1, petals: 2, snow: 3, dust: 4 } as const;

// ---------------------------------------------------------------------------------------------

export class ZenRenderer {
  readonly canvas: HTMLCanvasElement;
  private gl: THREE.WebGLRenderer;
  private scene3 = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.5, 4000);
  private world = new THREE.Group();
  private hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  private sun = new THREE.DirectionalLight(0xffffff, 1);
  private sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private islands: { group: THREE.Group; plan: IslandPlan; baseY: number }[] = [];
  private falls: THREE.ShaderMaterial[] = [];
  private clouds: THREE.InstancedMesh | null = null;
  private dots: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
  private trees = new Map<TreeStyle, { trunk: THREE.BufferGeometry; leaves: THREE.BufferGeometry }>();
  private rockGeo = nonIndexed(new THREE.DodecahedronGeometry(1, 0));
  private puffGeo = nonIndexed(new THREE.IcosahedronGeometry(1, 1));
  private disposables: { dispose(): void }[] = [];
  private spec: ZenScene | null = null;
  private plan: ScenePlan | null = null;
  private quality: ZenQuality;
  private lost = false;
  private view = { yaw: 0, pitch: 0, zoom: 1 };
  private tmp = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), v: new THREE.Vector3(), s: new THREE.Vector3(), e: new THREE.Euler() };

  constructor(canvas: HTMLCanvasElement, opts: ZenRendererOptions = {}) {
    this.canvas = canvas;
    this.quality = opts.quality ?? "balanced";
    this.gl = new THREE.WebGLRenderer({
      canvas,
      antialias: this.quality !== "low",
      alpha: false,
      powerPreference: "low-power",
      preserveDrawingBuffer: !!opts.preserve,
      stencil: false,
    });
    this.gl.toneMapping = THREE.NeutralToneMapping;
    this.gl.toneMappingExposure = 1;
    this.gl.shadowMap.enabled = this.quality === "high";
    this.gl.shadowMap.type = THREE.PCFSoftShadowMap;

    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(1800, 32, 16),
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uTop: { value: new THREE.Color() },
          uHorizon: { value: new THREE.Color() },
          uBottom: { value: new THREE.Color() },
          uSun: { value: new THREE.Vector3(0, 1, 0) },
          uSunColor: { value: new THREE.Color() },
          uSunSize: { value: 1 },
          uGlow: { value: 0.5 },
          uStars: { value: 0 },
          uTime: { value: 0 },
          uSunOn: { value: 1 },
        },
      })
    );
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1;
    this.scene3.add(this.sky, this.hemi, this.sun, this.sun.target, this.world);

    canvas.addEventListener("webglcontextlost", this.onLost, false);
    canvas.addEventListener("webglcontextrestored", this.onRestored, false);
    this.onLostCb = opts.onLost;
    this.onRestoredCb = opts.onRestored;
  }

  private onLostCb?: () => void;
  private onRestoredCb?: () => void;
  private onLost = (e: Event) => {
    e.preventDefault();
    this.lost = true;
    this.onLostCb?.();
  };
  private onRestored = () => {
    this.lost = false;
    if (this.spec) this.setScene(this.spec);
    this.onRestoredCb?.();
  };

  get triangles(): number {
    return this.plan?.triangles ?? 0;
  }

  /** Drawing size in CSS pixels; the canvas's own CSS size is left to the page. */
  resize(width: number, height: number, pixelRatio: number) {
    this.gl.setDrawingBufferSize(Math.max(1, width), Math.max(1, height), pixelRatio);
    this.camera.aspect = Math.max(1, width) / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    // Scenes are framed for a 16:9 screen; a narrower one (a portrait monitor) steps back.
    this.fit = Math.pow(Math.max(1, 16 / 9 / this.camera.aspect), 0.85);
    // Particles keep the same size relative to the picture at any resolution.
    this.dotScale = (Math.max(1, height) * pixelRatio) / 720;
    if (this.dots) this.dots.material.uniforms.uPx.value = this.dotScale;
  }
  private fit = 1;
  private dotScale = 1;

  /** The viewer's own look-around (drag, scroll) on top of the scene's camera. */
  setView(yaw: number, pitch: number, zoom: number) {
    this.view = { yaw, pitch: Math.max(-0.35, Math.min(0.6, pitch)), zoom: Math.max(0.4, Math.min(2.2, zoom)) };
  }

  private track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  private clear() {
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.world.clear();
    this.islands = [];
    this.falls = [];
    this.clouds = null;
    this.dots = null;
  }

  private treeGeo(style: TreeStyle) {
    let g = this.trees.get(style);
    if (!g) {
      g = treeGeometry(style);
      this.trees.set(style, g);
    }
    return g;
  }

  private instanced(geo: THREE.BufferGeometry, items: Instance[], pick: (i: Instance) => RGB, mat: THREE.Material, extraY = 0) {
    const mesh = new THREE.InstancedMesh(geo, mat, items.length);
    const { m, q, v, s, e } = this.tmp;
    items.forEach((it, n) => {
      e.set(it.tilt, it.turn, 0, "YXZ");
      q.setFromEuler(e);
      v.set(it.x, it.y + extraY, it.z);
      s.setScalar(it.scale);
      m.compose(v, q, s);
      mesh.setMatrixAt(n, m);
      mesh.setColorAt(n, color(pick(it)));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    const shadows = this.quality === "high";
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    return mesh;
  }

  /** Builds the world for a scene (call again to swap scenes). */
  setScene(spec: ZenScene) {
    this.spec = spec;
    this.clear();
    const plan = planScene(spec);
    this.plan = plan;
    const shadows = this.quality === "high";

    // Sky, light and haze.
    const u = this.sky.material.uniforms;
    (u.uTop.value as THREE.Color).set(hex(spec.sky.top));
    (u.uHorizon.value as THREE.Color).set(hex(spec.sky.horizon));
    (u.uBottom.value as THREE.Color).set(hex(spec.sky.bottom));
    const sd = sunDirection(spec.sun.elevation, spec.sun.azimuth);
    (u.uSun.value as THREE.Vector3).set(sd[0], sd[1], sd[2]);
    (u.uSunColor.value as THREE.Color).set(hex(spec.sun.color));
    u.uSunSize.value = spec.sun.size;
    u.uGlow.value = spec.sun.glow;
    u.uStars.value = spec.sky.stars;
    u.uSunOn.value = spec.sun.visible ? 1 : 0;

    this.hemi.color.set(hex(spec.sky.top)).lerp(new THREE.Color(1, 1, 1), 0.45);
    // Light bouncing up from the sea or clouds below keeps the rocky undersides readable.
    this.hemi.groundColor.set(hex(spec.sky.bottom)).lerp(hex(spec.sea.visible ? spec.sea.color : spec.sky.horizon), 0.5).lerp(hex(spec.sky.horizon), 0.3).multiplyScalar(0.9);
    this.hemi.intensity = spec.ambient * 1.6;
    this.sun.color.set(hex(spec.sun.color));
    this.sun.intensity = Math.max(0, spec.sun.intensity) * 2.2 * (spec.sun.elevation < 0 ? 0.3 : 1);
    const [tx, ty, tz] = plan.target;
    this.sun.position.set(tx + sd[0] * 80, ty + Math.max(0.1, sd[1]) * 80, tz + sd[2] * 80);
    this.sun.target.position.set(tx, ty, tz);
    this.sun.castShadow = shadows;
    if (shadows) {
      const ext = spec.islands.reduce((m, i) => Math.max(m, Math.hypot(i.x - tx, i.z - tz) + i.radius), 10) + 4;
      const sc = this.sun.shadow.camera;
      sc.left = -ext;
      sc.right = ext;
      sc.top = ext;
      sc.bottom = -ext;
      sc.near = 1;
      sc.far = 200;
      sc.updateProjectionMatrix();
      this.sun.shadow.mapSize.set(1024, 1024);
      this.sun.shadow.bias = -0.0008;
      this.sun.shadow.normalBias = 0.04;
    }
    // A little haze always, so the far sea fades into the horizon instead of ending in a line.
    this.scene3.fog = new THREE.FogExp2(hex(spec.sky.horizon), 0.0015 + spec.fog * 0.014);
    this.scene3.background = hex(spec.sky.horizon);

    // One material for every flat-shaded thing (colours come from vertices or instances).
    const flat = this.track(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }));
    const inst = this.track(new THREE.MeshLambertMaterial({ flatShading: true }));

    for (const ip of plan.islands) {
      const group = new THREE.Group();
      group.position.set(ip.x, ip.y, ip.z);
      const geo = this.track(new THREE.BufferGeometry());
      geo.setAttribute("position", new THREE.BufferAttribute(ip.positions, 3));
      const lin = new Float32Array(ip.colors.length);
      for (let i = 0; i < ip.colors.length; i += 3) {
        const c = color([ip.colors[i], ip.colors[i + 1], ip.colors[i + 2]]);
        lin[i] = c.r;
        lin[i + 1] = c.g;
        lin[i + 2] = c.b;
      }
      geo.setAttribute("color", new THREE.BufferAttribute(lin, 3));
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, flat);
      mesh.castShadow = shadows;
      mesh.receiveShadow = shadows;
      group.add(mesh);

      if (ip.trees.items.length) {
        const tg = this.treeGeo(ip.trees.style);
        group.add(this.track(this.instanced(tg.trunk, ip.trees.items, (i) => i.color2, inst)));
        group.add(this.track(this.instanced(tg.leaves, ip.trees.items, (i) => i.color, inst)));
      }
      if (ip.rocks.length) group.add(this.track(this.instanced(this.rockGeo, ip.rocks, (i) => i.color, inst)));
      if (ip.pond) {
        const pg = this.track(new THREE.CircleGeometry(ip.pond.radius, 20));
        const pm = this.track(new THREE.MeshLambertMaterial({ color: color(ip.pond.color), emissive: color(ip.pond.color), emissiveIntensity: 0.25 }));
        const pond = new THREE.Mesh(pg, pm);
        pond.rotation.x = -Math.PI / 2;
        pond.position.set(ip.pond.x, ip.pond.y, ip.pond.z);
        pond.receiveShadow = shadows;
        group.add(pond);
      }
      if (ip.waterfall) {
        const w = ip.waterfall;
        const fg = this.track(new THREE.PlaneGeometry(w.width, w.length, 1, 1));
        const fm = this.track(
          new THREE.ShaderMaterial({
            vertexShader: FALL_VERT,
            fragmentShader: FALL_FRAG,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            uniforms: { uColor: { value: color(w.color) }, uTime: { value: 0 } },
          })
        );
        this.falls.push(fm);
        const fall = new THREE.Mesh(fg, fm);
        const nx = Math.cos(w.angle);
        const nz = Math.sin(w.angle);
        fall.rotation.y = Math.atan2(nx, nz);
        fall.position.set(w.x + nx * 0.12, w.y - w.length / 2, w.z + nz * 0.12);
        group.add(fall);
      }
      this.world.add(group);
      this.islands.push({ group, plan: ip, baseY: ip.y });
    }

    // Sea of water or cloud far below.
    if (spec.sea.visible) {
      const sg = this.track(new THREE.PlaneGeometry(8000, 8000));
      const sm = this.track(new THREE.MeshLambertMaterial({ color: hex(spec.sea.color) }));
      const sea = new THREE.Mesh(sg, sm);
      sea.rotation.x = -Math.PI / 2;
      sea.position.set(tx, spec.sea.level, tz);
      this.world.add(sea);
    }

    // Clouds: one instanced mesh, puffs moved each frame.
    if (plan.clouds.puffs.length) {
      const cm = this.track(new THREE.MeshLambertMaterial({ color: color(plan.clouds.color), emissive: color(plan.clouds.color), emissiveIntensity: 0.2, flatShading: true }));
      this.clouds = this.track(new THREE.InstancedMesh(this.puffGeo, cm, plan.clouds.puffs.length));
      this.world.add(this.clouds);
    }

    // Particles.
    if (spec.particles.kind !== "none" && plan.particles.positions.length) {
      const g = this.track(new THREE.BufferGeometry());
      g.setAttribute("position", new THREE.BufferAttribute(plan.particles.positions, 3));
      g.setAttribute("aPhase", new THREE.BufferAttribute(plan.particles.phases, 1));
      const b = plan.particles.box;
      const m = this.track(
        new THREE.ShaderMaterial({
          vertexShader: DOT_VERT,
          fragmentShader: DOT_FRAG,
          transparent: true,
          depthWrite: false,
          blending: spec.particles.kind === "fireflies" ? THREE.AdditiveBlending : THREE.NormalBlending,
          uniforms: {
            uTime: { value: 0 },
            uKind: { value: KIND[spec.particles.kind] },
            uColor: { value: hex(spec.particles.color) },
            uMin: { value: new THREE.Vector3(b[0], b[1], b[2]) },
            uSize: { value: new THREE.Vector3(b[3] - b[0], b[4] - b[1], b[5] - b[2]) },
            uScale: { value: spec.particles.kind === "fireflies" ? 5 : 6 },
            uPx: { value: this.dotScale },
          },
        })
      );
      this.dots = new THREE.Points(g, m);
      this.dots.frustumCulled = false;
      this.world.add(this.dots);
    }

    this.camera.fov = spec.camera.fov;
    this.camera.updateProjectionMatrix();
  }

  /** Draws the scene at `t` seconds of scene time. */
  render(t: number) {
    const spec = this.spec;
    const plan = this.plan;
    if (!spec || !plan || this.lost) return;
    const ms = spec.motion.speed;
    const time = t * ms;

    for (const isl of this.islands) {
      const b = isl.plan.bob;
      isl.group.position.y = isl.baseY + Math.sin(time * b.speed + b.phase) * b.amp * spec.motion.bob;
    }
    for (const f of this.falls) f.uniforms.uTime.value = time;
    this.sky.material.uniforms.uTime.value = t;

    if (this.clouds) {
      const { m, q, v, s } = this.tmp;
      q.identity();
      plan.clouds.puffs.forEach((p, n) => {
        const c = plan.clouds.clusters[p.cluster];
        // Clouds drift round the islands, so they never sail into the camera or an island.
        const a = c.angle + (time * spec.clouds.speed * c.drift * 0.6) / Math.max(4, c.dist);
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        v.set(plan.target[0] + ca * c.dist + p.dx * -sa + p.dz * ca, c.y + p.dy, plan.target[2] + sa * c.dist + p.dx * ca + p.dz * sa);
        s.set(p.scale, p.scale * 0.62, p.scale * 0.85);
        m.compose(v, q, s);
        this.clouds!.setMatrixAt(n, m);
      });
      this.clouds.instanceMatrix.needsUpdate = true;
    }
    if (this.dots) this.dots.material.uniforms.uTime.value = time;

    const [x, y, z] = cameraAt(spec, plan.target, time, this.view.yaw, this.view.pitch, this.view.zoom * this.fit);
    this.camera.position.set(x, y, z);
    this.camera.lookAt(plan.target[0], plan.target[1], plan.target[2]);
    this.sky.position.copy(this.camera.position);
    this.gl.render(this.scene3, this.camera);
  }

  dispose() {
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onRestored);
    this.clear();
    for (const g of this.trees.values()) {
      g.trunk.dispose();
      g.leaves.dispose();
    }
    this.rockGeo.dispose();
    this.puffGeo.dispose();
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    this.gl.dispose();
  }
}
