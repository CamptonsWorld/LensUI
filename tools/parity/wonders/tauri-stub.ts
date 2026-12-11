// Stands in for @tauri-apps/* in the screenshot harness: every call fails quietly.
const no = () => Promise.reject(new Error("no tauri in the harness"));
export const invoke = no;
export const listen = () => Promise.resolve(() => {});
export const emit = () => Promise.resolve();
export const convertFileSrc = (p: string) => p;
export const getCurrentWindow = () => ({ label: "harness", listen: () => Promise.resolve(() => {}) });
export const getCurrentWebviewWindow = getCurrentWindow;
export default {};
