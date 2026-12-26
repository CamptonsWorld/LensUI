// The last answer Lens Core gave to each question a pop-out asks (Wi-Fi, Bluetooth, screens, sound
// devices). A pane opened again shows it at once and asks for a fresh one, instead of "Checking…" for
// as long as Windows takes: a screen's brightness can take a second or more.
const answers = new Map<string, unknown>();

const keyOf = (cmd: string, args?: Record<string, unknown>) => `${cmd} ${JSON.stringify(args ?? {})}`;

export function lastAnswer<T>(cmd: string, args?: Record<string, unknown>): T | null {
  return (answers.get(keyOf(cmd, args)) as T | undefined) ?? null;
}

/** Keeps `value`. An empty answer is forgotten: the next open asks as if for the first time. */
export function keepAnswer(cmd: string, args: Record<string, unknown> | undefined, value: unknown): void {
  if (value == null) answers.delete(keyOf(cmd, args));
  else answers.set(keyOf(cmd, args), value);
}
