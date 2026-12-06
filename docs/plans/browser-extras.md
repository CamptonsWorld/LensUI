# Built-in extras: what people expect from a browser, already in Lens

Campton, 2026-12-06: "We need sort of a browser-wide, experience-wide set of plugins or
extensions that the user would expect or usually has as default for their other browsers and…"
(Campton, later: the trailing "and" was a typo; nothing more was meant.)

This builds on `docs/plans/browser-features.md` (the ranked list and waves) and
`docs/plans/plugins.md` (the one store). It doesn't repeat their research; it decides how the set
is *presented*: one shelf of extras, each a switch, found in one place.

## The idea

One **Extras** section in Lens Browser settings (and a matching "Browser extras" shelf in Lens
Apps), listing everything people usually install an extension for, as Lens's own features. Each
row: what it does in one line, a switch, and "Sends nothing" or what it sends. On by default only
when it sends nothing and changes no site's look.

| Extra | Usually an extension like | Lens today | Default |
|---|---|---|---|
| Block ads and trackers | uBlock Origin | partial (requests; cosmetic rules next) | on |
| Picture in picture on any video | PiP extensions, Opera popout | **yes** (this change, plus mini player) | on |
| Save transcript, summarise (YouTube) | YouTube summary tools | yes | on (summarise needs AI) |
| Copy post, save video (X, Reddit) | X video savers | yes | on |
| Skip sponsors | SponsorBlock | no | off (sends the video id) |
| Show dislikes | Return YouTube Dislike | no | off (sends the video id) |
| Video speed on any site | Video Speed Controller | no | on |
| Dark pages | Dark Reader | no | off |
| Close cookie banners | Consent-O-Matic, Brave | no | on, after the ad blocker's cosmetic rules |
| Clean link copy | ClearURLs | no | on |
| Save tabs for later | OneTab | partial | on |
| Full-page screenshot | GoFullPage | partial (Magic snip) | on |
| Passwords | Bitwarden | no | asked in setup |
| Chosen outside extensions | uBlock Origin Lite, Dark Reader, Bitwarden | no (WebView2 unpacked) | off, each added by you |

Campton's earlier decisions stand: SponsorBlock and dislikes opt-in, YouTube downloads off until
turned on (yt-dlp + terms notice), never DRM, the short chosen list of outside extensions.

## Build order

1. Extras settings section listing the rows above with real switches for what exists (site
   buttons, mini player, ad blocker, video saves) and "Coming" for the rest. Small.
2. Video speed (S), clean link copy (S), then dark pages and cookie banners (M), as in
   browser-features.md Wave 1.
3. SponsorBlock and dislikes behind their switches, listed in the privacy table.
4. Outside extensions (WebView2 `AddBrowserExtension`, unpacked), drawn with Lens's own button.

## Built (2026-12-06, PR 98)

Step 1: Settings › Extras (`ExtrasPane` in `settings/SettingsPage.tsx`, list `EXTRAS` in
`settings/panes.ts`). Three working switches: ad and tracker blocking, the pop-out and post buttons
(`siteButtons`, which had no switch before) and the mini player. Everything else shows "Coming",
and anything that sends data says so. Parity scene `settings-extras`.

## Open

- Whether Extras lives in Settings only, or also as a shelf in Lens Apps (recommended: both,
  the store row just opens the settings section).
