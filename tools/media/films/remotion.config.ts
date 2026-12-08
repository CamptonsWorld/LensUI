import { Config } from "@remotion/cli/config";

// Use the Chromium already on the machine when there is one (cloud sessions); otherwise Remotion
// downloads its own headless shell the first time.
const local = "/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell";
import { existsSync } from "node:fs";
if (existsSync(local)) Config.setBrowserExecutable(local);
Config.setVideoImageFormat("jpeg");
Config.setChromiumOpenGlRenderer("swangle");
