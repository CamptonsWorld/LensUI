import React, { useEffect, useRef, useState } from "react";
import { Img, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";

// The Lens hero logo exactly as the site draws it (docs/site/js/logo.js): the nebula texture slowly
// turning and flowing inside the glass on WebGL, under the still bezel, glare, vignette and stars.
// Driven by the frame number, so every render is the same.
const VERT = `attribute vec2 p; varying vec2 v; void main(){ v = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;
const FRAG = `precision mediump float;
varying vec2 v;
uniform sampler2D tex;
uniform float t;
uniform float warp;
uniform float hue;
const float GLASS = 400.0 / 512.0;
vec3 hueRotate(vec3 c, float a) {
  const mat3 toYIQ = mat3(0.299, 0.596, 0.211, 0.587, -0.274, -0.523, 0.114, -0.322, 0.312);
  const mat3 toRGB = mat3(1.0, 1.0, 1.0, 0.956, -0.272, -1.106, 0.621, -0.647, 1.703);
  vec3 y = toYIQ * c;
  float h = atan(y.z, y.y) + a, ch = length(y.yz);
  return toRGB * vec3(y.x, ch * cos(h), ch * sin(h));
}
void main() {
  vec2 q = (v - 0.5) * GLASS;
  float a = t * 6.2831853 / 80.0;
  q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
  vec2 w = vec2(sin(q.y * 9.0 + t * 0.37) + 0.6 * sin(q.x * 13.0 - t * 0.29 + 1.7),
                cos(q.x * 8.0 - t * 0.31) + 0.6 * cos(q.y * 12.0 + t * 0.41 + 0.9));
  q += w * mix(0.018, 0.034, warp);
  vec3 c = texture2D(tex, q + 0.5).rgb;
  gl_FragColor = vec4(hueRotate(c, hue), 1.0);
}`;

type GL = { gl: WebGLRenderingContext; u: { t: WebGLUniformLocation | null; warp: WebGLUniformLocation | null; hue: WebGLUniformLocation | null } };

export const LensLogo: React.FC<{ size: number; speed?: number; start?: number; style?: React.CSSProperties }> = ({ size, speed = 0.8, start = 6, style }) => {
  const frame = useCurrentFrame();
  const ref = useRef<HTMLCanvasElement>(null);
  const glRef = useRef<GL | null>(null);
  const [handle] = useState(() => delayRender("Lens logo nebula"));
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = ref.current!;
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false, preserveDrawingBuffer: true });
    if (!gl) return continueRender(handle);
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const img = new Image();
    img.onload = () => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      glRef.current = { gl, u: { t: gl.getUniformLocation(prog, "t"), warp: gl.getUniformLocation(prog, "warp"), hue: gl.getUniformLocation(prog, "hue") } };
      setReady(true);
      continueRender(handle);
    };
    img.onerror = () => continueRender(handle);
    img.src = staticFile("media/brand/nebula.webp");
  }, [handle]);

  useEffect(() => {
    const g = glRef.current;
    if (!g) return;
    const { gl, u } = g;
    const t = start + (frame / 30) * speed;
    const ease = (x: number) => 0.5 - 0.5 * Math.cos(x);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform1f(u.t, t);
    gl.uniform1f(u.warp, ease((t * 6.2831853) / 15));
    gl.uniform1f(u.hue, Math.sin((t * 6.2831853) / 20) * 0.2618);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }, [frame, ready, speed, start]);

  const px = Math.round(size * 0.78125 * 2);
  return (
    <div style={{ position: "absolute", width: size, height: size, ...style }}>
      <Img src={staticFile("media/brand/lens-logo.svg")} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", visibility: ready ? "hidden" : "visible" }} />
      <canvas ref={ref} width={px} height={px} style={{ position: "absolute", left: "10.9375%", top: "10.9375%", width: "78.125%", height: "78.125%", borderRadius: "50%" }} />
      <Img src={staticFile("media/brand/lens-logo-overlay.svg")} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
    </div>
  );
};
