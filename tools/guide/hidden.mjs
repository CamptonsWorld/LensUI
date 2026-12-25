// What is built and not shown yet stays out of the website and the user docs, as it stays out of the
// app's Guide. The rules are src/guide/hidden.ts's, which a script can't import: guideShown.test.ts
// checks that both leave out the same entries.

const PET_DOCS = new Set(["docs/PETS.md", "docs/pet.md"]);
const COMMUNITY_DOCS = new Set(["docs/FORUM.md", "docs/LENS_ID.md", "docs/LENS_SERVER.md", "docs/CHAT_PEOPLE.md"]);

const HIDDEN = {
  LENS_PETS: (e) => e.target?.tab === "pets" || e.id === "feature.pets" || PET_DOCS.has(e.source),
  LENS_BUDDY: (e) => e.target?.tab === "buddy" || e.id === "feature.buddy" || /^command\.[a-z]+_buddy$/.test(e.id) || /\bLens Buddy\b/.test(e.title),
  LENS_PC_CONTROL: (e) => e.id === "feature.pc-control",
  LENS_COMMUNITY: (e) => e.id === "feature.forum" || COMMUNITY_DOCS.has(e.source),
  LENS_ARCADE: (e) =>
    e.id === "feature.arcade" || e.target?.section === "arcade" || e.target?.anchor === "mobile.arcade" || (e.target?.heading ?? "").toLowerCase().includes("arcade"),
};

/** The Guide's index without the entries and pages of features that aren't shown. LENS_PETS=1 and the like keep them. */
export function shownOnly(index, env = process.env) {
  const rules = Object.entries(HIDDEN).flatMap(([flag, rule]) => (env[flag] === "1" ? [] : [rule]));
  const hidden = (e) => rules.some((rule) => rule(e));
  return { ...index, tabs: index.tabs.filter((t) => !hidden({ title: t.label, target: { tab: t.id } })), entries: index.entries.filter((e) => !hidden(e)) };
}
