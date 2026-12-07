// The Chromium to render with: REMOTION_BROWSER, else the one cloud sessions ship, else Remotion's own.
import { existsSync } from "node:fs";
const CLOUD = "/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell";
export const browserExecutable = process.env.REMOTION_BROWSER || (existsSync(CLOUD) ? CLOUD : undefined);
