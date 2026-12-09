// Which camera gestures open when the person hasn't picked one. Windows' default is often a
// virtual camera (OBS, TikTok Live Studio, Snap Camera…) that gives no picture unless its app is
// running, so Lens skips those for a real one: a USB webcam or the built-in camera.

/** Names of cameras that are software, not hardware. */
const VIRTUAL = /\b(obs|virtual|tiktok|snap ?camera|xsplit|manycam|streamlabs|nvidia broadcast|camo|droidcam|epoccam|ndi|mmhmm|vcam|elgato virtual)\b/i;

export const isVirtualCamera = (label: string): boolean => VIRTUAL.test(label);

/** A USB webcam over the built-in camera: someone who plugged one in usually wants it. */
const BUILT_IN = /\b(integrated|built-?in|internal|facetime|front|user facing)\b/i;

/**
 * The camera to use when none is picked: a USB webcam, else the built-in camera, never a virtual
 * one. `null` keeps the open one (it's already the best, or names aren't known yet).
 */
export function bestCamera(cams: { id: string; label: string }[], open: string): string | null {
  const real = cams.filter((c) => c.id && c.label && !isVirtualCamera(c.label));
  const best = real.find((c) => !BUILT_IN.test(c.label)) ?? real[0];
  return best && best.id !== open ? best.id : null;
}
