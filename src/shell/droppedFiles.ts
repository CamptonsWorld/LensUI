/**
 * Files dropped on a Lens page.
 *
 * A page never learns where a dropped file is; the Shelf and Lens Command need to. They hand the
 * files to WebView2 with a small message and Lens answers with the paths
 * (src-tauri/src/app/dropped_files.rs).
 *
 * `installDropGuard`: a file dropped where nothing takes it does nothing, so the page stays on Lens.
 */
interface WebViewHost {
  postMessageWithAdditionalObjects?: (message: unknown, objects: ArrayLike<unknown>) => void;
  addEventListener: (type: "message", fn: (e: { data: unknown }) => void) => void;
  removeEventListener: (type: "message", fn: (e: { data: unknown }) => void) => void;
}

const host = (): WebViewHost | undefined => (window as unknown as { chrome?: { webview?: WebViewHost } }).chrome?.webview;

let asked = 0;

/** Where each file is, in order. Null for one that isn't saved on this PC. */
export function filePaths(files: readonly File[], timeoutMs = 3000): Promise<(string | null)[]> {
  const none = files.map(() => null);
  const view = host();
  if (!files.length || !view?.postMessageWithAdditionalObjects) return Promise.resolve(none);
  const id = ++asked;
  return new Promise((resolve) => {
    const finish = (paths: (string | null)[]) => {
      window.clearTimeout(timer);
      view.removeEventListener("message", onMessage);
      resolve(files.map((_, i) => paths[i] ?? null));
    };
    const onMessage = (e: { data: unknown }) => {
      const d = e.data as { lensFiles?: number; paths?: (string | null)[] } | null;
      if (d?.lensFiles === id) finish(d.paths ?? none);
    };
    const timer = window.setTimeout(() => finish(none), timeoutMs);
    view.addEventListener("message", onMessage);
    try {
      view.postMessageWithAdditionalObjects!({ lensFiles: id }, files);
    } catch {
      finish(none);
    }
  });
}

/** What to say when some dropped files can't be kept, or null. */
export function unsavedNote(files: readonly { name: string }[], paths: readonly (string | null)[]): string | null {
  const lost = files.filter((_, i) => !paths[i]);
  if (!lost.length) return null;
  return lost.length === 1
    ? `${lost[0].name} isn't saved on this PC yet. Save it, then drop it here.`
    : `${lost.length} files aren't saved on this PC yet. Save them, then drop them here.`;
}

export function installDropGuard(): void {
  const refuse = (e: DragEvent) => {
    if (e.defaultPrevented || !e.dataTransfer?.types.includes("Files")) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "none";
  };
  window.addEventListener("dragover", refuse);
  window.addEventListener("drop", refuse);
}
