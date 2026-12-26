// Feeds & Messages setup (docs/plans/social-feed-inbox.md, "Onboarding"): what one feed and one
// inbox mean, pick your channels, connect the ones that need a sign-in, keep it calm, and a
// receipt. A sign-in is real the moment it succeeds, so every source added here is held switched
// off until Finish; Skip setup removes what this setup added, unlinks Beeper if this setup linked
// it, and puts Matrix back as it was.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Check, Hand, KeyRound, Route as RouteIcon } from "lucide-react";
import { RainbowOrb } from "../Tour";
import { SetupSlides, SlideHead, DoneSlide } from "./SetupSlides";
import {
  ALERT_CHOICES,
  CHANNEL_GROUPS,
  REFRESH_CHOICES,
  SOCIAL_PAGES,
  draftIds,
  feedCards,
  feedsPatch,
  hasChanges,
  hhmm,
  messagesPatch,
  parseHhmm,
  pickedIn,
  socialDraft,
  socialSummary,
  togglePick,
  type SocialDraft,
} from "./socialSetup";
import { channelsIn, type Channel } from "../../feeds/channels";
import { feedsApi, rssSource, type FeedsSettings, type SourceView } from "../../feeds/api";
import { messagesApi } from "../../messages/api";
import { BeeperLink } from "../../messages/BeeperLink";
import { SourceDot } from "../../feeds/FeedColumn";
import { browserOpen } from "../../browser/api";
import { openCoreApp } from "../../coreapps/registry";
import type { MessagesSettings } from "../../types/generated";
import { failText, oops, quiet } from "../../ui/oops";
import "../../feeds/Feeds.css";

type CardKind = ReturnType<typeof feedCards>[number]["kind"];
interface CardState {
  busy?: boolean;
  error?: string;
  /** What the last success fetched ("Newest: …"), or a plain "Connected." */
  note?: string;
}

const BSKY_APP_PASSWORDS = "https://bsky.app/settings/app-passwords";
const GITHUB_TOKENS = "https://github.com/settings/tokens";

export const SocialFlow: React.FC<{ onClose: () => void; accent?: string }> = ({ onClose, accent }) => {
  const [index, setIndex] = useState(0);
  const [feeds, setFeeds] = useState<FeedsSettings | null>(null);
  const [msgs, setMsgs] = useState<MessagesSettings | null>(null);
  const [draft, setDraft] = useState<SocialDraft>(() => socialDraft(null));
  const [sources, setSources] = useState<SourceView[]>([]);
  const before = useRef<string[] | null>(null);
  const [cards, setCards] = useState<Partial<Record<CardKind | "matrix", CardState>>>({});
  const [form, setForm] = useState<Record<string, string>>({});
  const [matrix, setMatrix] = useState<string | null>(null);
  // True when this setup linked Beeper (a link that was there before is left alone by Skip).
  const [beeper, setBeeper] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const opml = useRef<HTMLInputElement>(null);
  const page = SOCIAL_PAGES[index].id;
  const eyebrow = (what: string) => `Step ${index + 1} of ${SOCIAL_PAGES.length} · ${what}`;

  useEffect(() => {
    feedsApi
      .settings()
      .then((s) => {
        setFeeds(s);
        setDraft((d) => ({ ...socialDraft(s), picked: d.picked }));
      })
      .catch((e) => setError(failText("load Lens Feeds", e)));
    feedsApi
      .sources()
      .then((s) => {
        before.current = s.map((x) => x.id);
        setSources(s);
      })
      .catch((e) => setError(failText("load your feeds", e)));
    messagesApi.settings().then(setMsgs).catch(quiet);
    // Mastodon's sign-in: Lens is handed the server's own sign-in page to open.
    const un = listen<string>("lens://feeds/oauth-url", (e) => void browserOpen(e.payload).catch(oops("open the sign-in page")));
    return () => void un.then((f) => f()).catch(quiet);
  }, []);

  const drafts = useMemo(() => draftIds(before.current ?? sources.map((s) => s.id), sources), [sources]);
  const connected = useMemo(() => sources.filter((s) => drafts.includes(s.id)), [sources, drafts]);
  const feedList = feedCards(draft);
  const inboxPicked = pickedIn(draft, "inbox");
  const sideFeed = pickedIn(draft, "feed").filter((c) => c.connect === "none");
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const card = (k: CardKind | "matrix", s: CardState) => setCards((c) => ({ ...c, [k]: s }));

  /** Runs one connect action, then holds whatever it added switched off until Finish. */
  const connect = async (kind: CardKind, action: () => Promise<unknown>, clear: string[]) => {
    card(kind, { busy: true });
    try {
      await action();
      const now = await feedsApi.sources();
      const added = draftIds(before.current ?? [], now).filter((id) => now.find((s) => s.id === id)?.enabled);
      let note = "Connected.";
      if (added.length === 1) {
        // Show it working: the newest post it brings, read once before the draft is switched off.
        try {
          const tl = await feedsApi.refresh("all", added[0]);
          const first = tl.items.find((i) => i.feed === added[0]);
          if (first) note = `Newest: ${(first.title || first.text).slice(0, 90)}`;
        } catch {
          /* connected all the same; the first refresh after Finish fetches it */
        }
      } else if (added.length > 1) note = `${added.length} feeds added.`;
      let held = now;
      for (const id of added) held = await feedsApi.toggleSource(id, false);
      setSources(held);
      setForm((f) => Object.fromEntries(Object.entries(f).filter(([k]) => !clear.includes(k))));
      card(kind, { note });
    } catch (e) {
      card(kind, { error: String(e) });
    }
  };

  const addFeed = (kind: "rss" | "youtube", key: string) =>
    connect(kind, () => feedsApi.probe(form[key] ?? "").then((p) => feedsApi.addSource(rssSource(p.url, p.title, p.kind === "youtube" ? "youtube" : "rss"))), [key]);

  const importOpml = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    await connect("rss", () => feedsApi.importOpml(text), []);
  };

  const matrixSignIn = async () => {
    if (!msgs) return;
    card("matrix", { busy: true });
    try {
      const user = (form.mxUser ?? "").trim();
      await messagesApi.setSettings({ ...msgs, matrixHomeserver: (form.mxServer ?? "").trim() || null, matrixUser: user || null });
      await messagesApi.matrixLogin(form.mxPass ?? "");
      // The rooms are there when Messages opens; if this read fails, Messages asks again.
      void messagesApi.matrixSync().catch(quiet);
      setMatrix(user);
      setForm((f) => ({ ...f, mxPass: "" }));
      card("matrix", { note: "Signed in." });
    } catch (e) {
      card("matrix", { error: String(e) });
    }
  };

  const skipAll = () => {
    // Nothing this setup added stays: the draft sources go, with their sealed sign-ins.
    for (const id of drafts) void feedsApi.removeSource(id).catch(quiet);
    if (matrix && msgs) {
      void messagesApi.matrixLogout().catch(quiet);
      void messagesApi.setSettings(msgs).catch(quiet);
    }
    if (beeper) void messagesApi.beeperDisconnect().catch(quiet);
    onClose();
  };

  const finish = async () => {
    try {
      if (feeds && hasChanges(draft, drafts, matrix, beeper)) {
        for (const id of drafts) await feedsApi.toggleSource(id, true);
        await feedsApi.setSettings(feedsPatch(feeds, draft));
        const base = msgs && matrix ? { ...msgs, matrixHomeserver: (form.mxServer ?? "").trim() || null, matrixUser: matrix } : msgs;
        const mp = base ? messagesPatch(base, draft) ?? (matrix || beeper ? { ...base, enabled: true } : null) : null;
        if (mp) {
          await messagesApi.setSettings(mp);
          await messagesApi.focus(draft.alerts);
        }
        if (drafts.length) void feedsApi.refresh("all").catch(quiet);
        if (drafts.length || draft.picked.length) void openCoreApp("feeds").catch(quiet);
      }
      onClose();
    } catch (e) {
      setError(failText("finish the setup", e));
    }
  };

  const skipStep = () => {
    // Skipping a page forgets its picks (docs/SETUP_PATTERN.md, rule 3).
    if (page === "channels") setDraft((d) => ({ ...d, picked: [] }));
    if (page === "calm") setDraft((d) => ({ ...socialDraft(feeds), picked: d.picked }));
    setIndex((i) => i + 1);
  };

  const status = (k: CardKind | "matrix") => {
    const s = cards[k];
    if (!s) return null;
    if (s.busy) return <p className="soc-status" role="status">Connecting…</p>;
    if (s.error) return <p className="soc-status is-bad" role="alert">{s.error}</p>;
    return s.note ? <p className="soc-status is-ok" role="status"><Check size={14} aria-hidden /> {s.note}</p> : null;
  };
  const field = (k: string, label: string, type = "text") => (
    <input className="cc-input soc-input" aria-label={label} placeholder={label} type={type} value={form[k] ?? ""} onChange={set(k)} autoComplete="off" spellCheck={false} />
  );
  const go = (label: string, run: () => void, k: CardKind | "matrix", ready: boolean) => (
    <button data-weight="medium" type="button" className="cc-btn soc-go" disabled={!ready || !!cards[k]?.busy} onClick={run}>
      {label}
    </button>
  );
  const link = (label: string, url: string) => (
    <button data-weight="light" type="button" className="soc-link" onClick={() => void browserOpen(url).catch(oops("open that page"))}>
      {label}
    </button>
  );
  const names = (cs: Channel[]) => cs.map((c) => c.label).join(" and ");

  const tile = (c: Channel) => {
    const on = draft.picked.includes(c.id);
    return (
      <button key={c.id} data-weight="medium" type="button" role="checkbox" aria-checked={on} aria-label={`${c.label}: ${c.tag}`} className={`soc-tile ${on ? "is-on" : ""}`} onClick={() => setDraft((d) => ({ ...d, picked: togglePick(d.picked, c.id) }))}>
        <SourceDot source={c.id} size={22} />
        <span className="soc-tile-text">
          <b>{c.label}</b>
          <span>{c.tag}</span>
        </span>
        <span className="soc-tick" aria-hidden>
          {on && <Check size={13} />}
        </span>
      </button>
    );
  };

  return (
    <SetupSlides
      title="Set up Feeds and Messages"
      accent={accent}
      pages={SOCIAL_PAGES}
      index={index}
      onIndex={setIndex}
      onSkipAll={skipAll}
      onFinish={() => void finish()}
      nextLabel={page === "welcome" ? "Pick your channels" : page === "done" ? "Finish" : undefined}
      skippable={(id) => id !== "welcome" && id !== "done"}
      onSkipStep={skipStep}
    >
      {page === "welcome" && (
        <div className="wiz-slide wiz-split tour-split">
          <div className="wiz-split-text">
            <RainbowOrb size="small" />
            <SlideHead eyebrow="Feeds & Messages" title="One feed, one inbox" lead="Everything you follow in one calm column, and every place people write to you in one list." sub="About 2 minutes. You sign in to each channel yourself. Nothing is saved until you press Finish." />
            {error && <p className="fsu-note" role="alert">{error}</p>}
          </div>
          <ul className="fsu-promises" aria-label="How Lens treats your channels">
            <li>
              <Hand size={18} aria-hidden />
              <span>
                <b>Nothing sent without you</b> Every post and reply waits for a press and hold from you.
              </span>
            </li>
            <li>
              <KeyRound size={18} aria-hidden />
              <span>
                <b>Sign-ins stay here</b> Each one is sealed on this PC by Windows. Lens has no server that sees them.
              </span>
            </li>
            <li>
              <RouteIcon size={18} aria-hidden />
              <span>
                <b>Every channel says how</b> Some let Lens read posts. Others open side by side, and Lens shows only a count.
              </span>
            </li>
          </ul>
        </div>
      )}

      {page === "channels" && (
        <div className="wiz-slide wiz-slide-wide soc-channels">
          <div>
            <SlideHead eyebrow={eyebrow("Your channels")} title="Pick your channels" lead="Tick the ones you use. Each says how Lens reaches it." />
          </div>
          {CHANNEL_GROUPS.map((g) => (
            <section key={g.group} className="soc-group" aria-label={g.title}>
              <h2 className="soc-group-title">
                {g.title} <span>{g.line}</span>
              </h2>
              <div className="soc-tiles" role="group" aria-label={g.title}>
                {channelsIn(g.group).map(tile)}
              </div>
            </section>
          ))}
        </div>
      )}

      {page === "feed" && (
        <div className="wiz-slide wiz-slide-wide soc-connect">
          <div>
            <SlideHead eyebrow={eyebrow("Your feed")} title="Connect your feed" lead={feedList.length ? "One card for each channel that needs you. Skip any you'd like to do later." : "Nothing to connect here."} sub={feedList.length ? undefined : "Channels that open side by side need no sign-in from Lens. Go back to pick more, or go on."} />
          </div>
          <div className="soc-cards">
            {feedList.map(({ kind, channels }) => (
              <section key={kind} className="cc-card soc-card" aria-label={names(channels)}>
                <header className="soc-card-head">
                  {channels.map((c) => (
                    <SourceDot key={c.id} source={c.id} size={20} />
                  ))}
                  <b>{names(channels)}</b>
                </header>
                {kind === "rss" && (
                  <>
                    <p className="soc-card-line">Paste a site or feed address. Lens finds the feed.</p>
                    <div className="soc-fields">
                      {field("rss", "Site or feed address")}
                      {go("Add", () => void addFeed("rss", "rss"), "rss", !!form.rss?.trim())}
                    </div>
                    <input ref={opml} type="file" accept=".opml,.xml,text/xml" className="soc-file" aria-label="A reader's export file" onChange={(e) => void importOpml(e.target.files?.[0]).catch(oops("read that file"))} />
                    <button data-weight="light" type="button" className="soc-link" onClick={() => opml.current?.click()}>
                      Bring feeds from another reader (an OPML file)
                    </button>
                  </>
                )}
                {kind === "youtube" && (
                  <>
                    <p className="soc-card-line">Paste a channel's address. Add as many as you like.</p>
                    <div className="soc-fields">
                      {field("yt", "Channel address")}
                      {go("Add", () => void addFeed("youtube", "yt"), "youtube", !!form.yt?.trim())}
                    </div>
                  </>
                )}
                {kind === "bluesky" && (
                  <>
                    <p className="soc-card-line">Use an app password, made on Bluesky for Lens alone. Your main password is never asked for.</p>
                    <div className="soc-fields">
                      {field("bskyHandle", "Handle, like you.bsky.social")}
                      {field("bskyPass", "App password", "password")}
                      {go("Connect", () => void connect("bluesky", () => feedsApi.connectBluesky((form.bskyHandle ?? "").trim(), form.bskyPass ?? ""), ["bskyPass"]), "bluesky", !!form.bskyHandle?.trim() && !!form.bskyPass)}
                    </div>
                    {link("Make an app password on Bluesky", BSKY_APP_PASSWORDS)}
                  </>
                )}
                {kind === "mastodon" && (
                  <>
                    <p className="soc-card-line">
                      Type your server. Its own sign-in page opens in Lens Browser.
                      {channels.some((c) => c.id === "threads") && " Threads accounts you follow from Mastodon arrive with it, marked as Threads."}
                    </p>
                    <div className="soc-fields">
                      {field("masto", "Server, like mastodon.social")}
                      {go("Sign in", () => void connect("mastodon", () => feedsApi.connectMastodon((form.masto ?? "").trim()), []), "mastodon", !!form.masto?.trim())}
                    </div>
                  </>
                )}
                {kind === "github" && (
                  <>
                    <p className="soc-card-line">A token that can read notifications, and nothing else.</p>
                    <div className="soc-fields">
                      {field("ghUser", "GitHub username")}
                      {field("ghToken", "Token", "password")}
                      {go("Connect", () => void connect("github", () => feedsApi.connectToken("github", (form.ghUser ?? "").trim(), form.ghToken ?? ""), ["ghToken"]), "github", !!form.ghUser?.trim() && !!form.ghToken)}
                    </div>
                    {link("Make a token on GitHub", GITHUB_TOKENS)}
                  </>
                )}
                {status(kind)}
              </section>
            ))}
          </div>
          {connected.length > 0 && (
            <p className="soc-held" role="status">
              Ready to switch on at Finish: {connected.map((s) => s.label).join(", ")}
            </p>
          )}
          {sideFeed.length > 0 && <p className="soc-card-line">Opening side by side, with nothing to connect: {sideFeed.map((c) => c.label).join(", ")}.</p>}
        </div>
      )}

      {page === "inbox" && (
        <div className="wiz-slide wiz-slide-wide soc-connect">
          <div>
            <SlideHead
              eyebrow={eyebrow("Your inbox")}
              title="Connect your inbox"
              lead={inboxPicked.length ? "Your messengers open side by side in Lens Browser." : "No messengers picked."}
              sub={inboxPicked.length ? "Lens shows how many are unread, read from the tab's title. It never reads inside the page." : "Go back to pick some, or go on."}
            />
          </div>
          <div className="soc-cards">
            {inboxPicked.filter((c) => c.connect === "none").length > 0 && (
              <section className="cc-card soc-card" aria-label="Side by side">
                <ul className="soc-rows">
                  {inboxPicked
                    .filter((c) => c.connect === "none")
                    .map((c) => (
                      <li key={c.id}>
                        <SourceDot source={c.id} size={20} />
                        <span className="soc-row-text">
                          <b>{c.label}</b>
                          <span>{c.tag}</span>
                        </span>
                      </li>
                    ))}
                </ul>
                <p className="soc-card-line">Nothing to do here. Sign in to each the first time you open it from Lens Chat.</p>
              </section>
            )}
            {inboxPicked.some((c) => c.connect === "beeper") && (
              <section className="cc-card soc-card" aria-label="Beeper">
                <header className="soc-card-head">
                  <SourceDot source="beeper" size={20} />
                  <b>Beeper</b>
                </header>
                <p className="soc-card-line">Lens talks only to the Beeper on this PC, with a token you make in Beeper and can remove there. The token is sealed on this PC.</p>
                <BeeperLink onLinked={() => setBeeper(true)} onUnlinked={() => setBeeper(false)} />
              </section>
            )}
            {inboxPicked.some((c) => c.connect === "matrix") && (
              <section className="cc-card soc-card" aria-label="Matrix">
                <header className="soc-card-head">
                  <SourceDot source="matrix" size={20} />
                  <b>Matrix</b>
                </header>
                <p className="soc-card-line">Lens keeps a sign-in token, sealed on this PC, and never your password.</p>
                <div className="soc-fields">
                  {field("mxServer", "Server, like matrix.org")}
                  {field("mxUser", "Username")}
                  {field("mxPass", "Password", "password")}
                  {go("Sign in", () => void matrixSignIn(), "matrix", !!form.mxServer?.trim() && !!form.mxUser?.trim() && !!form.mxPass)}
                </div>
                {status("matrix")}
              </section>
            )}
          </div>
        </div>
      )}

      {page === "calm" && (
        <div className="wiz-slide wiz-split tour-split">
          <div className="wiz-split-text">
            <SlideHead eyebrow={eyebrow("Keep it calm")} title="Keep it calm" lead="Your feed is in time order, newest first. Nothing is ranked to keep you scrolling." sub="You can change all of this later in Settings › Focus & Notifications." />
          </div>
          <div className="fsu-choices soc-calm">
            <div className="cc-card soc-card">
              <label className="soc-switch">
                <span className="soc-row-text">
                  <b>
                    Quiet hours <span className="wiz-tag wiz-tag-recommended">Recommended</span>
                  </b>
                  <span>No refresh and no new-post count between these times.</span>
                </span>
                <button data-weight="medium" type="button" role="switch" aria-checked={draft.quiet} aria-label="Quiet hours" className={`cc-toggle ${draft.quiet ? "on" : ""}`} onClick={() => setDraft((d) => ({ ...d, quiet: !d.quiet }))} />
              </label>
              {draft.quiet && (
                <div className="soc-times">
                  <input className="cc-input" type="time" aria-label="Quiet hours start" value={hhmm(draft.quietStartMin)} onChange={(e) => setDraft((d) => ({ ...d, quietStartMin: parseHhmm(e.target.value, d.quietStartMin) }))} />
                  <span>to</span>
                  <input className="cc-input" type="time" aria-label="Quiet hours end" value={hhmm(draft.quietEndMin)} onChange={(e) => setDraft((d) => ({ ...d, quietEndMin: parseHhmm(e.target.value, d.quietEndMin) }))} />
                </div>
              )}
              <label className="soc-switch">
                <span className="soc-row-text">
                  <b>AI digest</b>
                  <span>Five lines on what you missed, when you ask. Written on this PC unless you allowed a cloud model.</span>
                </span>
                <button data-weight="medium" type="button" role="switch" aria-checked={draft.digest} aria-label="AI digest" className={`cc-toggle ${draft.digest ? "on" : ""}`} onClick={() => setDraft((d) => ({ ...d, digest: !d.digest }))} />
              </label>
            </div>
            <div className="soc-pick" role="radiogroup" aria-label="How often Lens checks for new posts">
              {REFRESH_CHOICES.map((r) => (
                <button key={r.minutes} data-weight="medium" type="button" role="radio" aria-checked={draft.refreshMinutes === r.minutes} className={`tour-path-btn ${draft.refreshMinutes === r.minutes ? "is-on" : ""}`} onClick={() => setDraft((d) => ({ ...d, refreshMinutes: r.minutes }))}>
                  <span className="tour-path-title">{r.label}</span>
                  <span className="tour-path-desc">{r.line}</span>
                </button>
              ))}
            </div>
            {(inboxPicked.length > 0 || !!matrix || beeper) && (
              <div className="soc-pick soc-pick-two" role="radiogroup" aria-label="Who may alert you">
                {ALERT_CHOICES.map((a) => (
                  <button key={a.id} data-weight="medium" type="button" role="radio" aria-checked={draft.alerts === a.id} className={`tour-path-btn ${draft.alerts === a.id ? "is-on" : ""}`} onClick={() => setDraft((d) => ({ ...d, alerts: a.id }))}>
                    <span className="tour-path-title">{a.label}</span>
                    <span className="tour-path-desc">{a.line}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {page === "done" && (
        <>
          <DoneSlide
            title={hasChanges(draft, drafts, matrix, beeper) ? "Your feed and inbox are ready" : "Nothing picked yet"}
            sub={hasChanges(draft, drafts, matrix, beeper) ? "Finish switches these on and opens Lens Feeds. Change any of it in Settings › Focus & Notifications." : "Finish closes this setup with nothing changed. Run it again from Lens Feeds or Settings › Focus & Notifications."}
            rows={socialSummary(draft, connected.map((s) => s.label), matrix, beeper)}
          />
          {error && <p className="fsu-note" role="alert">{error}</p>}
        </>
      )}
    </SetupSlides>
  );
};
