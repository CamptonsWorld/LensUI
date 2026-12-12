// Support Lens: the links, icons and the popout bubble, shared by the page shell and the pages.
export const SUPPORT = { sponsors: "https://github.com/sponsors/CamptonsWorld", kofi: "https://ko-fi.com/campton" };
export const HEART_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="#fb7185" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.5-9.2C1 8.3 3.2 5 6.6 5c2 0 3.6 1.1 5.4 3 1.8-1.9 3.4-3 5.4-3 3.4 0 5.6 3.3 4.1 6.8C19.5 16.4 12 21 12 21z"/></svg>`;
export const SP_ICON = {
  project: HEART_SVG,
  maker: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 8h1a4 4 0 0 1 0 8h-1M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4ZM6 2v2M10 2v2M14 2v2"/></svg>`,
  fund: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>`,
};

/** The support popout: one bubble with the three ways to give and where it goes. In the page shell
 * (lib/layout.mjs), so the header's Support pill and the home page's button both open it. */
export const supportPop = ({ base = "" } = {}) => `<dialog class="sp-pop" id="sp-pop" aria-labelledby="sp-pop-h">
  <div class="sp-bub">
    <span class="sp-orb" aria-hidden="true">${HEART_SVG}</span>
    <button type="button" class="sp-x" data-support-close aria-label="Close"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    <h2 id="sp-pop-h">Support Lens</h2>
    <p class="sp-pop-l">Lens is free, with nothing locked. Giving is how it grows.</p>
    <div class="sp-ways">
      <a class="sp-way" href="${SUPPORT.sponsors}" rel="noopener"><span class="sp-ic">${SP_ICON.project}</span><span><b>Support Lens</b><small>Sponsor the project on GitHub, monthly or once</small></span><i aria-hidden="true">›</i></a>
      <a class="sp-way" href="${SUPPORT.kofi || `${base}support.html#maker`}"${SUPPORT.kofi ? ' rel="noopener"' : ""}><span class="sp-ic sp-c-maker">${SP_ICON.maker}</span><span><b>Support Campton</b><small>Tip the maker once on Ko-fi</small></span><i aria-hidden="true">›</i></a>
      <a class="sp-way" href="${base}support.html#fund"><span class="sp-ic sp-c-fund">${SP_ICON.fund}</span><span><b>Open-source creators fund</b><small>A share goes to the projects Lens is made from</small></span><i aria-hidden="true">›</i></a>
    </div>
    <div class="sp-goes"><p class="sp-goes-h">Where it goes</p>
      <ul><li><b>Lens</b>Time to build it, test PCs, the bug-report servers</li><li><b>Open-source creators</b>A share each month, with every payout listed</li></ul>
    </div>
    <p class="sp-pop-f"><a href="${base}support.html">More about support</a></p>
  </div>
</dialog>`;
