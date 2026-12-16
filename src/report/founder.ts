// The founder's line, shown in Settings › Help & Feedback › About Lens. The website closes its home
// page with the same line (tools/site/pages.mjs, FOUNDER_LINE); keep the two saying the same thing.

export const FOUNDER = {
  hello: "Hi, I'm Campton.",
  line: "I made Lens, the everything open-source desktop, free for anyone, with AI as a tool and people first.",
  site: "https://campton.live",
  siteLabel: "campton.live",
  siteSub: "Projects, books, socials, contact",
};

export const LENS_REPO = "https://github.com/CamptonsWorld/LensUI";

export const LENS_LINKS: [string, string][] = [
  ["Website", "https://lensdesktop.com/"],
  ["Source code", LENS_REPO],
  ["Privacy", `${LENS_REPO}/blob/main/PRIVACY.md`],
  ["Licence (MIT)", `${LENS_REPO}/blob/main/LICENSE`],
];
