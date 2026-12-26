// What "Back up & restore" says, and that a restore offers the restart that finishes it.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { restoredLine, savedLine, type BackupSummary, type RestoreReport } from "../components/backupText";

const summary = (o: Partial<BackupSummary> = {}): BackupSummary => ({
  files: ["config.json", "widgets.json"],
  leftOut: [],
  secretsRemoved: 0,
  includesTraining: false,
  configVersion: 6,
  ...o,
});
const report = (o: Partial<RestoreReport> = {}): RestoreReport => ({
  restored: ["config.json", "widgets.json"],
  skipped: [],
  previousSavedTo: "C:\\Lens\\backups\\pre-restore-1",
  dnd: null,
  migratedFromVersion: null,
  ...o,
});

describe("after saving a backup", () => {
  test("says how much and where", () => {
    expect(savedLine("D:\\Docs\\a.lensbackup", summary())).toBe("Saved 2 items to D:\\Docs\\a.lensbackup.");
    expect(savedLine("a", summary({ files: ["config.json"], secretsRemoved: 1 }))).toBe("Saved 1 item to a. 1 saved key or password left out.");
  });

  test("names a settings file that couldn't go in", () => {
    expect(savedLine("a", summary({ leftOut: ["music.json"] }))).toBe("Saved 2 items to a. Lens couldn't read music.json, so the backup doesn't include it. Restart Lens, then back up again.");
    expect(savedLine("a", summary({ leftOut: ["music.json", "voice.json"], secretsRemoved: 3 }))).toBe(
      "Saved 2 items to a. 3 saved keys and passwords left out. Lens couldn't read music.json, voice.json, so the backup doesn't include them. Restart Lens, then back up again.",
    );
  });
});

describe("after a restore", () => {
  test("says that a restart finishes it and where the earlier settings are", () => {
    expect(restoredLine(report())).toBe("Restored 2 items. Restart Lens to finish. Your earlier settings are in C:\\Lens\\backups\\pre-restore-1.");
  });

  test("names what was skipped, and asks for no restart when nothing was restored", () => {
    const line = restoredLine(report({ restored: [], skipped: ["x.json (not an object)"] }));
    expect(line).toBe("Restored 0 items. Your earlier settings are in C:\\Lens\\backups\\pre-restore-1. Skipped: x.json (not an object).");
  });

  test("the card has the button, and it uses the restart the tray uses", () => {
    const root = join(import.meta.dir, "..", "..");
    const card = readFileSync(join(root, "src/components/BackupRestoreCard.tsx"), "utf8");
    expect(card).toContain('invoke("restart_after_restore_cmd")');
    const commands = readFileSync(join(root, "src-tauri/src/commands/backup.rs"), "utf8");
    expect(commands).toContain("fresh_start::restart_by_hand");
    expect(readFileSync(join(root, "src-tauri/src/lib.rs"), "utf8")).toContain("commands::backup::restart_after_restore_cmd,");
  });
});
