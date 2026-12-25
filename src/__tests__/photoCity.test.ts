import { describe, expect, test } from "bun:test";
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { makeFrame, type WeatherKind } from "../playground/living/sky";
import { canvasSize, coverFrac, photoCityUniforms, PHOTO } from "../playground/living/photoCity";
import { PHOTO_SCENE_IDS } from "../playground/living/module";
import { sceneById } from "../playground/registry";

// London, midsummer: sunrise ~03:43Z, sunset ~20:21Z.
const frame = (iso: string, weather: WeatherKind = "clear") =>
  makeFrame({ date: new Date(iso), latitude: 51.5, longitude: -0.1, t: 0, motion: 0, clouds: true, weather, view: { x0: 0, x1: 1 } });
const lum = (c: [number, number, number]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

describe("City Night, photoreal: lighting", () => {
  test("noon: daylight, no windows, no street lights, the Sun lights the buildings", () => {
    const u = photoCityUniforms(frame("2026-06-21T12:00:00Z"));
    expect(u.day).toBeGreaterThan(0.99);
    expect(u.lit).toBe(0);
    expect(u.street).toBe(0);
    expect(u.stars).toBe(0);
    expect(lum(u.sun)).toBeGreaterThan(0.5);
    expect(u.exposure).toBeLessThan(1);
  });
  test("late evening: windows on, streets lit, stars out, the Sun gone", () => {
    const u = photoCityUniforms(frame("2026-06-21T22:30:00Z"));
    expect(u.day).toBeLessThan(0.05);
    expect(u.lit).toBeGreaterThan(0.4);
    expect(u.street).toBeGreaterThan(0.99);
    expect(u.sunDisc).toBe(0);
    expect(lum(u.sun)).toBeLessThan(1e-3);
    expect(u.stars).toBeGreaterThan(0.2);
    expect(u.exposure).toBeGreaterThan(1.5);
    // Night sky light is a small fraction of noon's.
    expect(lum(u.ambient)).toBeLessThan(lum(photoCityUniforms(frame("2026-06-21T12:00:00Z")).ambient) * 0.15);
  });
  test("fewer windows at 3 am than at 10 pm; streets still lit", () => {
    const ten = photoCityUniforms(frame("2026-06-21T21:40:00Z"));
    const three = photoCityUniforms(frame("2026-06-22T02:30:00Z"));
    expect(three.lit).toBeLessThan(ten.lit);
    expect(three.street).toBeGreaterThan(0.9);
  });
  test("the Sun rises on the left and sets on the right, on the horizon", () => {
    const rise = photoCityUniforms(frame("2026-06-21T03:50:00Z"));
    const set = photoCityUniforms(frame("2026-06-21T20:15:00Z"));
    expect(rise.sunPos[0]).toBeLessThan(0.5);
    expect(set.sunPos[0]).toBeGreaterThan(0.5);
    expect(Math.abs(set.sunPos[1] - PHOTO.horizon)).toBeLessThan(0.05);
    expect(set.sunGlow).toBeGreaterThan(0.5);
    // Golden light: warmer than at noon.
    const noon = photoCityUniforms(frame("2026-06-21T12:00:00Z"));
    expect(set.sun[2] / set.sun[0]).toBeLessThan(noon.sun[2] / noon.sun[0]);
  });
  test("weather hides the Sun and the stars, and greys the day", () => {
    const clear = photoCityUniforms(frame("2026-06-21T20:15:00Z"));
    const cloudy = photoCityUniforms(frame("2026-06-21T20:15:00Z", "cloudy"));
    const fog = photoCityUniforms(frame("2026-06-21T23:30:00Z", "fog"));
    expect(cloudy.sunDisc).toBeLessThan(clear.sunDisc);
    expect(cloudy.overcast).toBeGreaterThan(0);
    expect(fog.stars).toBeLessThan(photoCityUniforms(frame("2026-06-21T23:30:00Z")).stars);
    expect(fog.haze).toBeGreaterThan(clear.haze);
  });
  test("pure: the same frame gives the same uniforms", () => {
    const a = photoCityUniforms(frame("2026-03-20T18:00:00Z"));
    const b = photoCityUniforms(frame("2026-03-20T18:00:00Z"));
    expect(a).toEqual(b);
  });
});

describe("City Night, photoreal: sizing and files", () => {
  test("canvas is CSS pixels, capped at the photo's detail", () => {
    expect(canvasSize(1920, 1080)).toEqual({ w: 1920, h: 1080 });
    expect(canvasSize(3840, 2160)).toEqual({ w: 2560, h: 1440 });
    expect(canvasSize(5120, 1440).w).toBeLessThanOrEqual(2560);
  });
  test("the photo covers any screen shape without stretching", () => {
    const [fx, fy] = coverFrac(1920, 1080);
    expect(fy).toBeCloseTo(1);
    expect(fx).toBeLessThan(1);
    expect(fx / fy).toBeCloseTo(1920 / 1080 / 2);
    const [ux, uy] = coverFrac(5120, 1440); // 32:9 is wider than the 2:1 photo
    expect(ux).toBeCloseTo(1);
    expect(uy).toBeLessThan(1);
  });
  test("City Night uses the photo, and its baked layers ship (small enough)", () => {
    expect(PHOTO_SCENE_IDS.has("living-city-night")).toBe(true);
    expect(sceneById("living-city-night")?.maxFps).toBeLessThanOrEqual(10);
    let total = 0;
    for (const f of [PHOTO.city, PHOTO.aux, "/wallpapers/photo-city/CREDITS.txt"]) {
      const p = join(import.meta.dir, "../../public", f);
      expect(existsSync(p)).toBe(true);
      total += statSync(p).size;
    }
    expect(total).toBeLessThan(3_000_000);
  });
});
