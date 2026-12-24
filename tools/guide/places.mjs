// Every setting Lens has, for its search boxes (src/search/lensPlaces.ts). It is the Guide's index
// without what search has no use for: the whole index is 1 MB, too much for each window with a search box.

/** The page, and the part of it people see the setting in. Customise is one long list, so there it is the section of it. */
const whereOf = ([page, part, inner]) => [page, part === "Customise" && inner ? inner : part].filter(Boolean);

/** Whole sentences, up to 200 letters of them, and at least one: they are read beside the ring. */
function firstWords(text) {
  let end = 0;
  for (const stop of text.matchAll(/[.!?](?=\s|$)/g)) {
    if (end && stop.index >= 200) break;
    end = stop.index + 1;
  }
  return end ? text.slice(0, end) : text;
}

const letters = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** The entries of the index that are one setting or one card in Lens Settings, each once. */
export function placesOf(index) {
  const seen = new Set();
  const places = [];
  for (const e of index.entries) {
    // A link only leads to a page of Windows Settings, and search has those itself (settingsIndex.ts).
    if ((e.kind !== "setting" && e.kind !== "card") || e.target?.surface !== "settings" || !e.target.label || e.link) continue;
    const above = e.path.slice(1, -1);
    const where = whereOf(above);
    const key = `${letters(e.title)} in ${where.join(" ")}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const { tab, section, inner, anchor, label } = e.target;
    const more = above.filter((part) => !where.includes(part) && part !== "Customise");
    places.push({
      id: e.id,
      title: e.title,
      where,
      ...(more.length ? { more } : {}),
      ...(e.text ? { text: firstWords(e.text) } : {}),
      target: JSON.parse(JSON.stringify({ tab, section, inner, anchor, label: label === e.title ? undefined : label })),
    });
  }
  return places;
}
