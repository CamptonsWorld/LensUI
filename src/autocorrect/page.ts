/**
 * Autocorrect for web pages in Lens Browser tabs. Built into one script by
 * tools/autocorrect/build-page.mjs and injected by src-tauri/src/browser/host.rs, with the person's
 * typing settings in `window.__LENS_TYPING` in front of it.
 */
import { attachAutocorrect } from "./attach";
import { readTyping } from "./settings";

// Sites with their own correcting, or where text is code.
const SKIP_HOSTS = [
  /(^|\.)docs\.google\.com$/,
  /(^|\.)office\.com$/,
  /(^|\.)officeapps\.live\.com$/,
  /(^|\.)sharepoint\.com$/,
  /(^|\.)onedrive\.live\.com$/,
  /(^|\.)overleaf\.com$/,
  /(^|\.)codepen\.io$/,
  /(^|\.)codesandbox\.io$/,
  /(^|\.)replit\.com$/,
  /(^|\.)stackblitz\.com$/,
  /(^|\.)vscode\.dev$/,
  /(^|\.)github\.dev$/,
];

declare global {
  interface Window {
    __LENS_TYPING?: unknown;
    __lensAutocorrect?: boolean;
  }
}

(() => {
  if (window.__lensAutocorrect || window.top !== window) return;
  window.__lensAutocorrect = true;
  if (SKIP_HOSTS.some((re) => re.test(location.hostname))) return;
  const settings = readTyping(window.__LENS_TYPING);
  if (!settings.on || !settings.browser) return;
  // Pages can't save settings, so learning from undo stays for this page only.
  let keep = settings.keep;
  attachAutocorrect(
    () => ({ ...settings, keep }),
    (k) => {
      keep = k;
    }
  );
})();
