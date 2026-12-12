// What a Lens start does, decided the same way the Rust does it (docs/plans/clean-startup.md).
// Pure, so tools/startup-lab/check.mjs and src/__tests__ can hold it to the Rust rules. When one of
// the functions named below changes, change the matching line here: the Lab plays this, not the
// Rust, and the Windows Sandbox run (Startup-Lab-Sandbox.bat) is the check on the real exe.

/** @typedef {"new" | "returning" | "update"} Who  new: first run. update: just pressed Restart to update. */
/** @typedef {"signin" | "shortcut"} How  signin: the Run entry (lens-ui.exe --autostart). */

export const PAGE_DEADLINE_MS = 12000; // start_ask.rs PAGE_DEADLINE: card never drew, start anyway
export const NEVER_SHOWN_LIMIT_MS = 45000; // first_setup.rs: setup never came up, take over anyway
export const BOOT_MIN_ON_SCREEN_MS = 700; // boot.rs MIN_ON_SCREEN
export const GUARDED = ["dock", "topbar", "desktopfolder"]; // loadguard.rs: pages the reveal waits for

/**
 * @param {{ who: Who, how: How, runOnStartup: boolean, askOnStartup: boolean, asShell?: boolean }} s
 */
export function plan(s) {
  const autostart = s.how === "signin";
  const setupDone = s.who !== "new";
  // autostart_guard::respect_startup_setting: a sign-in start with the setting off exits first.
  if (autostart && !s.runOnStartup && !s.asShell) {
    return { exit: "Start with Windows is off, so a sign-in start quits before anything (and removes a Run entry that was left)." };
  }
  // autostart_guard::take_update_restart (update-restart.marker, 10 min): never ask twice.
  const swapping = s.who === "update";
  // start_ask::wanted
  const ask = autostart && s.askOnStartup && setupDone && !swapping && !s.asShell;
  // first_setup::wanted (it looks at the swap variable only, not the marker)
  const firstSetup = !setupDone && !s.asShell;
  return {
    exit: null,
    ask,
    firstSetup,
    // lib.rs: the loading bar is built when this start does not ask (boot::show).
    bootBarAtStart: !ask,
    // setup.rs run_setup: start_live at once, or after Start when this start asks.
    liveAfterAnswer: ask,
  };
}

/** What start_live starts (setup.rs), in the order the Lab lights them. */
export const LIVE = [
  { id: "hooks", label: "Window hooks", file: "setup.rs start_live" },
  { id: "keys", label: "Lens keys (Alt+Space, Alt+A, Alt+W)", file: "setup.rs start_live" },
  { id: "tray", label: "Tray icon", file: "setup.rs start_live" },
  { id: "services", label: "Services (MCP, browser bridge, voice, timers)", file: "setup.rs start_live" },
];
/** What waits for the reveal (loadguard::on_reveal). */
export const AT_REVEAL = [
  { id: "wallpaper", label: "Lens wallpaper", file: "setup.rs sync_wallpaper" },
  { id: "deskrow", label: "Desktop row (Windows icons tucked away)", file: "desktop_widgets::start" },
  { id: "shell", label: "Dock and Top Bar on screen", file: "loadguard.rs reveal" },
];

/** Every combination the Lab's "Play all" and check.mjs run, with what must hold. */
export function scenarios() {
  const out = [];
  for (const who of ["new", "returning", "update"])
    for (const how of ["signin", "shortcut"])
      for (const runOnStartup of [true, false])
        for (const askOnStartup of [true, false]) out.push({ who, how, runOnStartup, askOnStartup });
  return out;
}

/** The rules the person asked for (clean-startup.md "The ask"), as checks on a finished run. */
export function judge(s, p, run) {
  const bad = [];
  if (p.exit) {
    if (run.everShown.length) bad.push(`showed ${run.everShown.join(", ")} although Lens should quit`);
    if (run.lit.length) bad.push(`started ${run.lit.join(", ")} although Lens should quit`);
    return bad;
  }
  if (p.ask && run.litBeforeAnswer.length) bad.push(`started before the answer: ${run.litBeforeAnswer.join(", ")}`);
  if (p.ask && run.answer === "notnow" && (run.lit.length || run.revealed)) bad.push("Not now left something of Lens behind");
  if (p.firstSetup && run.revealedBeforeSetupDone) bad.push("took over the desktop before the setup was finished");
  if (p.firstSetup && !run.setupFullScreen) bad.push("the first-run setup was not full screen");
  if (run.revealed && run.revealMoments > 1) bad.push(`the desktop changed in ${run.revealMoments} steps, not one`);
  if (run.revealed && run.blankAtReveal.length) bad.push(`blank at the reveal: ${run.blankAtReveal.join(", ")}`);
  if (run.whiteFlash) bad.push("a flat white frame showed");
  if (run.pageErrors.length) bad.push(`page errors: ${run.pageErrors.slice(0, 2).join(" | ")}`);
  return bad;
}
