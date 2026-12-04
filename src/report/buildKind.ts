// Which kind of Lens is running, from its version alone, so About can say it plainly.
// Main-channel builds are numbered `<next patch>-main.<run>` (.github/workflows/main-channel.yml).

export type BuildKind = { label: string; detail: string };

export function buildKind(version: string | null): BuildKind | null {
  if (!version) return null;
  if (/-main\.\d+$/.test(version)) {
    return { label: "Dev build", detail: "Follows every update to main. Not a published release." };
  }
  if (version.includes("-")) {
    return { label: "Test build", detail: "Made for testing one change. Not a published release." };
  }
  return { label: "Release", detail: "A published release from GitHub." };
}
