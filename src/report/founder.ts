// The founder's note, shown in Settings › Help & Feedback › About Lens. The website's copy lives in
// tools/site/pages.mjs (it has room for a little more); keep the two saying the same thing.

export const FOUNDER = {
  hello: "Hi, I'm Campton.",
  lines: [
    "I made Lens so a computer can feel like it was made for you, whoever you are. It's an open-source desktop built to be the friendliest one around: plain words, clear choices, and a way back from every change.",
    "Inside is a browser rewritten from the ground up to be light and modern, taking the best of everything out there and leaving the clutter behind.",
    "AI is here as a tool, never the point. It stays off until you turn it on, works with the model you pick, and nothing you do is sent anywhere. Lens is human first.",
    "I come from a neurodivergent background, and technology that was patient with me helped me find my way. Lens is my go at making that true for everybody.",
  ],
  sign: "Thanks for being here.",
};

export const LENS_REPO = "https://github.com/CamptonsWorld/LensUI";

export const LENS_LINKS: [string, string][] = [
  ["Website", "https://camptonsworld.github.io/LensUI/"],
  ["Source code", LENS_REPO],
  ["Privacy", `${LENS_REPO}/blob/main/PRIVACY.md`],
  ["Licence (MIT)", `${LENS_REPO}/blob/main/LICENSE`],
];
