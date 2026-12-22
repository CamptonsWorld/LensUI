// Keeps the studio's styles to the studio's box on the website. Every rule gets `.bd-app` in front,
// and what Lens sets on the whole page (:root, html, body) is set on the box instead. That way the
// site's own styles can't reach into the studio, and the studio's can't reach out.
import postcss from "postcss";

const BOX = ".bd-app";

function scopeOne(sel) {
  const s = sel.trim();
  // The page itself, in Lens: the box, here.
  const page = s.match(/^(?::root|html|body)((?:\[[^\]]*\]|:not\([^)]*\)|:root)*)(.*)$/);
  if (page) {
    const [, attrs, rest] = page;
    // An attribute Lens puts on <html> (a light theme, more contrast) is read off <html> here too.
    return attrs ? `:root${attrs} ${BOX}${rest}` : `${BOX}${rest}`;
  }
  if (s.startsWith(BOX)) return s;
  return `${BOX} ${s}`;
}

export function scopeCss(css) {
  const root = postcss.parse(css);
  root.walkRules((rule) => {
    // Inside @keyframes the selectors are steps of the animation, not elements.
    if (rule.parent?.type === "atrule" && /keyframes$/i.test(rule.parent.name)) return;
    rule.selectors = rule.selectors.map(scopeOne);
  });
  return root.toString();
}
