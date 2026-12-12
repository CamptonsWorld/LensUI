// The real browser for setup demos (tools/setup-live/build.mjs).
import "../../site/live/surfaces/embed";
import "./bridge";
import "../../parity/browser/entry";

// Setup's browser page sends each choice as {lens:"browser", appearance?, searchUrl?}: it lands on
// the browser's current view and goes out as the state event, so the browser (opened with
// ?follow=1) changes in place, gliding to a new layout, instead of the page reloading.
const W = window as any;
addEventListener("message", (e) => {
  if (e.source !== window.parent || e.origin !== location.origin) return;
  const m = e.data;
  if (!m || m.lens !== "browser" || !W.__lensBrowserView) return;
  const v = W.__lensBrowserView;
  const settings = { ...v.state.settings };
  if (m.appearance && typeof m.appearance === "object") settings.appearance = { ...(settings.appearance ?? {}), ...m.appearance };
  if (typeof m.searchUrl === "string") settings.searchUrl = m.searchUrl;
  const next = { ...v, state: { ...v.state, settings } };
  W.__lensBrowserView = next;
  W.__lensEmit?.("lens://browser/state", next);
});
