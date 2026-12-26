/** What "Back up & restore" says after a save or a restore (BackupRestoreCard). */

export interface BackupSummary {
  files: string[];
  /** Settings files Lens couldn't read, so they are not in the backup. */
  leftOut: string[];
  secretsRemoved: number;
  includesTraining: boolean;
  configVersion: number;
}

export interface RestoreReport {
  restored: string[];
  skipped: string[];
  previousSavedTo: string;
  dnd: boolean | null;
  migratedFromVersion: number | null;
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function savedLine(path: string, s: BackupSummary): string {
  return [
    `Saved ${count(s.files.length, "item")} to ${path}.`,
    s.secretsRemoved > 0 ? `${count(s.secretsRemoved, "saved key or password", "saved keys and passwords")} left out.` : "",
    s.leftOut.length ? `Lens couldn't read ${s.leftOut.join(", ")}, so the backup doesn't include ${s.leftOut.length === 1 ? "it" : "them"}. Restart Lens, then back up again.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function restoredLine(r: RestoreReport): string {
  return [
    `Restored ${count(r.restored.length, "item")}.`,
    r.restored.length ? "Restart Lens to finish." : "",
    `Your earlier settings are in ${r.previousSavedTo}.`,
    r.skipped.length ? `Skipped: ${r.skipped.join(", ")}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}
