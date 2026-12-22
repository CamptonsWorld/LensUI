// The website has no Lens behind it. Anything the studio would ask Lens for is refused at once, and
// what it would listen for never comes. Used only by the site build of the studio (tools/buddy/site/build.mjs).
const notHere = (): Promise<never> => Promise.reject(new Error("Lens isn't running here."));
export const invoke = notHere;
export const listen = (): Promise<() => void> => Promise.resolve(() => undefined);
export const once = listen;
export const emit = (): Promise<void> => Promise.resolve();
export const emitTo = emit;
export const isTauri = (): boolean => false;
export const convertFileSrc = (p: string): string => p;
const win = {
  label: "site",
  listen,
  once,
  emit,
  close: notHere,
  minimize: notHere,
  toggleMaximize: notHere,
  isMaximized: () => Promise.resolve(false),
  startDragging: notHere,
  setFocus: notHere,
  onFocusChanged: listen,
  onResized: listen,
};
export const getCurrentWindow = () => win;
export const getCurrentWebviewWindow = () => win;
export class Window {}
