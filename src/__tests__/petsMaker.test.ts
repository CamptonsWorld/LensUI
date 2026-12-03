// The Pet maker and the full set (docs/plans/pets.md §10.1, docs/pet.md §4): the step model, what the stage shows for
// a personality, the file names, and the layout of the full set.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { PET_POSES, type PetPersonality } from "../pets/types";
import { STARTER_PETS } from "../pets/art/starters";
import { MAKER_STEPS, nextStep, personalityLine, prevStep, setFileNames, stagePoses, stepIndex } from "../pets/maker/maker";
import { setLayout } from "../pets/art/sheetPng";

const calm: PetPersonality = { energy: 0.1, curiosity: 0.2, shyness: 0.2, playfulness: 0.1, sleepiness: 0.9 };
const lively: PetPersonality = { energy: 0.95, curiosity: 0.8, shyness: 0.1, playfulness: 0.9, sleepiness: 0.1 };

describe("Pet maker steps", () => {
  test("six steps, one idea each, from Start to Meet", () => {
    expect(MAKER_STEPS.map((s) => s.id)).toEqual(["start", "shape", "colours", "details", "personality", "meet"]);
    for (const s of MAKER_STEPS) {
      expect(s.title.split(" ").length).toBeLessThanOrEqual(6);
      expect(s.title).not.toMatch(/!/);
    }
  });
  test("Next and Back stop at the ends", () => {
    expect(nextStep("start")).toBe("shape");
    expect(nextStep("meet")).toBe("meet");
    expect(prevStep("start")).toBe("start");
    expect(prevStep("meet")).toBe("personality");
    expect(stepIndex("details")).toBe(3);
  });
});

describe("the stage shows the personality", () => {
  test("starts on idle, calm pets sleep and sit, lively pets walk and hop", () => {
    const c = stagePoses(calm);
    const l = stagePoses(lively);
    expect(c[0]).toBe("idle");
    expect(c).toContain("sleep");
    expect(c).not.toContain("walk");
    expect(l).toContain("walk");
    expect(l).toContain("happy");
    expect(l.length).toBeLessThanOrEqual(4);
  });
  test("one plain line about it", () => {
    expect(personalityLine("Mochi", calm)).toBe("Mochi likes to stay put and naps often.");
    expect(personalityLine("Bolt", { energy: 0.5, curiosity: 0.5, shyness: 0.5, playfulness: 0.5, sleepiness: 0.5 })).toBe("Bolt is easy-going: a bit of everything.");
    expect(personalityLine("Pip", lively)).toMatch(/^Pip walks about a lot, watches your pointer and does little tricks\.$/);
  });
});

describe("Save the full set", () => {
  test("file names from the pet's name", () => {
    expect(setFileNames({ ...STARTER_PETS[0], name: "Dusk the Moth" })).toEqual({ png: "dusk-the-moth-set.png", pet: "dusk-the-moth.lenspet" });
  });
  test("one row per pose in PET_POSES order, square cells on the pet's grid, as docs/pet.md says", () => {
    const s = STARTER_PETS[0];
    const lay = setLayout(s);
    expect(lay.frame).toBe(32);
    PET_POSES.forEach((p, i) => expect(lay.rows[p]).toBe(i));
    expect(lay.height).toBe(PET_POSES.length * 32);
    expect(lay.width).toBe(Math.max(...Object.values(lay.frames)) * 32);
    // The table in docs/pet.md §4.1 lists the same frame counts the generator draws.
    const doc = readFileSync(new URL("../../docs/pet.md", import.meta.url), "utf8");
    for (const p of PET_POSES) {
      const row = doc.split("\n").find((l) => l.startsWith(`| ${lay.rows[p]} | \`${p}\` |`));
      expect(row, `pet.md row for ${p}`).toBeTruthy();
      expect(row!.split("|")[3].trim()).toBe(String(lay.frames[p]));
    }
  });
});
