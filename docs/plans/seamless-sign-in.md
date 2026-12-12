# Seamless sign-in across Lens

Asked 2026-12-10 by ORION: "for Lens browser, add an easier way to port over or log in with Google
and stuff like that. So the browser carries logins and everything. Make sure we're solid and
effortless and seamless. Not only just the browser, but everywhere in Lens."

## What we checked first (2026-12-10)

- **Google sign-in works in Lens Browser.** On ORION's PC a Space was already signed in to Google:
  opening Google's add-account page went straight to the signed-in account's recovery page. WebView2
  reports itself as Edge, so Google treats it like Edge. Google does block sign-in in webviews that
  change their user agent or run with a DevTools port (WebView2Feedback #1647); Lens does neither
  outside the head-to-head benchmark (`LENS_BENCH_CDP`).
- **Cookies and saved passwords can't be copied from Chrome or Edge.** Since Chrome/Edge 127 they
  are sealed with App-Bound Encryption: only the signed browser itself can open them. Getting round
  that is what password-stealing malware does, so Lens never tries (`import/mod.rs` `NEVER`).
  Every browser does let you save passwords as a file, so that is the road, made short.
- **The real sign-in bug was pop-ups.** "Sign in with Google / Apple / Microsoft", PayPal and most
  single sign-on buttons open a small window and talk back to the page through `window.opener`.
  Lens turned every new window into a tab with no opener, so the sign-in finished in a tab the site
  never heard from.

## Built (wave 1, release/0.7.2)

1. **Sign-in pop-ups** (`src-tauri/src/browser/popup.rs`). A window the page opens *with a size*
   (what Chrome and Edge open as a pop-up) is now a real small window over Lens Browser, on the
   opener tab's own WebView2 environment: same Space, same cookies, `window.opener` connected, and
   it closes when the page closes it. Labelled `tab-popup-<n>`, so every Lens command from it is
   refused like a tab's, and Lens's own files come back empty. Ctrl/Shift or a plain link still
   opens a tab.
2. **Bring passwords in two clicks** (`browser/bring.rs`, `src/browser/bringPasswords.ts`). Setup's
   import step and Settings › Passwords show "Open Chrome passwords" (Edge, Brave, Vivaldi, Opera,
   Opera GX, Firefox too). Lens starts that browser on its own export page, then checks Downloads,
   Documents and the Desktop every 1.5 s (first line of each new .csv only) and takes the file
   when it lands. After the passwords are sealed (DPAPI) Lens deletes the plain-text file:
   automatically after setup's Done unless unticked, with one button in Settings. Lens only deletes
   a file it was given in this run and that still looks like a passwords file.
3. **Sign in to Google** button in Settings › Profile › Google apps: Google's own sign-in page in a
   tab of the current Space (or the account page when already signed in).

## Next (after the beta)

- **Accounts, one list for all of Lens**: Google per Space, saved passwords, Lens ID, Claude plan
  (`claude_plan_status`), AI keys (`has_key`), social feeds (feeds/vault), GitHub (mission/cred),
  music source. Each row: who you're signed in as, Sign in / Sign out, where it's kept. Read-only
  status calls already exist for most.
- **Google refused?** Watch for Google's "This browser or app may not be secure" page in a tab and
  show plain help under the address bar.
- **Passkeys**: check WebView2's Windows Hello passkey prompt on a real site (google.com, github.com)
  and say so in setup.
- **Arc and Dia**: no program path to open on the export page yet; written steps only.
- **Sign-in per Space**: setup could offer "Sign in to Google" right after import, in the first Space.

## Rules

- No password, cookie or token ever leaves the PC or reaches the frame UI; counts and user names only.
- Lens never opens another browser's credential stores, and never works round App-Bound Encryption.
- A pop-up gets nothing from Lens a tab doesn't get.
