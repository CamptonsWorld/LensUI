// The website's Forum and Chat pages (forum.html, chat.html). Each shows the real window from the
// app (live/app/forum.html, live/app/chat.html) with sample data, wired by docs/site/js/community.js.
// The forum is not open: its page says so, and its window reads a snapshot (tools/site/forum-snapshot.mjs).
// Plans: docs/plans/lens-forum.md, docs/plans/lens-chat-people.md.
import { esc } from "../lib/markdown.mjs";
import { REPO } from "../lib/layout.mjs";

/** One live window with a row of scenes above it. `scenes`: [label, src, width, height, what it shows]. */
function stage(id, scenes) {
  const [, src, w, h, label] = scenes[0];
  return `<div class="cm-live" data-cm>
  <div class="seg cm-scenes" role="group" aria-label="What to show">${scenes.map(([name, s, sw, sh, what], i) => `<button type="button" aria-pressed="${i === 0}" data-src="${esc(s)}" data-w="${sw}" data-h="${sh}" data-label="${esc(what)}">${esc(name)}</button>`).join("")}</div>
  <div class="xstage cm-stage" id="${id}" data-w="${w}" data-h="${h}"><div class="xf" data-xf="${esc(src)}" role="group" aria-label="${esc(label)}"></div></div>
</div>`;
}
const cards = (list) => `<div class="grid cm-grid">${list.map(([h, p]) => `<div class="card"><h3>${h}</h3><p>${p}</p></div>`).join("")}</div>`;
const F = "&drag=0&magic=0";
const C = "&site=1" + F;

/** `live`: the site was built with the Lens server's address (LENS_FORUM_SERVER), so the forum is open. */
export function forumPage({ live = false } = {}) {
  const how = cards([
    ["No email, no password", live ? "Reading needs no account. To post you make a Lens ID: a key kept in your browser, with a name and a picture you choose." : "Reading needs no account. To post you sign in with your Lens ID, a key made on your PC with a name and a picture you choose."],
    ["Questions get answers", "On the help boards, whoever asked marks the reply that solved it. It shows at the top and the topic reads Answered."],
    ["Eight boards", "Announcements, Help, Lens Browser, Show your desk, Themes and looks, Plugins and apps, Ideas, and Lounge."],
    ["Words, not noise", "Helpful, Thanks, Same here. One level of replies so threads stay readable. Polls with one vote each."],
    ["Follow what you care about", "Per topic: every reply, replies to you, or nothing. Save a topic for later. Drafts stay with you until you post."],
    ["Looked after", "Report any post, mute a person. Moderators can hide, close and move topics. New Lens IDs start with gentle limits."],
  ]);
  if (live) return `<section class="cm-top"><div class="inner">
<p class="eyebrow">The Lens community</p>
<h1>Lens Forum.</h1>
<p class="lede">Ask, answer, show your desk and share looks. The same forum that's inside Lens.</p>
</div></section>
<section class="cm-body"><div class="inner wide">
<div class="cm-live" data-cm data-deep="topic">
  <div class="xstage cm-stage" id="cm-forum" data-w="1120" data-h="780"><div class="xf" data-xf="forum.html?scene=home${F}" role="group" aria-label="Lens Forum"></div></div>
</div>
<p class="meta cm-cap">Posting here uses a Lens ID kept in this browser. Lens on your PC has its own; joining the two comes later.</p>
</div></section>
<section class="cm-body"><div class="inner">
<h2 id="how">How it works</h2>
${how}
</div></section>`;
  return `<section class="cm-top"><div class="inner">
<p class="eyebrow">Preview · not open yet</p>
<h1>Lens Forum.</h1>
<p class="lede">The Lens community, inside Lens and here on the site. Ask, answer, show your desk and share looks.</p>
<p class="note cm-note">The forum isn't open yet. This is the real forum window from Lens with sample topics, so you can see how it will work. The people and posts in it are made up, and nothing you do here is sent anywhere.</p>
</div></section>
<section class="cm-body"><div class="inner wide">
${stage("cm-forum", [
    ["Home", `forum.html?scene=home${F}`, 1120, 720, "Lens Forum, the real window with sample topics. Click around to try it."],
    ["A question, answered", `forum.html?scene=topic${F}`, 1120, 720, "A help topic in Lens Forum with its answer marked, sample data."],
    ["A poll", `forum.html?scene=poll${F}`, 1120, 720, "A topic with a poll in Lens Forum, sample data."],
  ])}
</div></section>
<section class="cm-body"><div class="inner">
<h2 id="how">How it will work</h2>
${how}
<h2 id="meanwhile">Until it opens</h2>
<p>Found a bug or have an idea? <a href="feedback.html#write">Tell us on the feedback page</a>, and see <a href="feedback.html#board">what's being fixed</a>. The plan for the forum is public: <a href="${REPO}/blob/main/docs/FORUM.md">how it works</a> and <a href="${REPO}/blob/main/docs/plans/lens-forum.md">what's left before it opens</a>.</p>
</div></section>`;
}

export function chatPage() {
  return `<section class="cm-top"><div class="inner">
<p class="eyebrow">Comes with Lens</p>
<h1>Lens Chat.</h1>
<p class="lede">Chat with characters you name and with the Lens helper, in a window that looks the way you like.</p>
</div></section>
<section class="cm-body"><div class="inner wide">
${stage("cm-chat", [
    ["Chats", `chat.html?scene=split${C}`, 828, 628, "Lens Chat, the real window with sample chats. Click around to try it."],
    ["Pick a look", `chat.html?scene=look${C}`, 908, 868, "Lens Chat with its look page open: themes and the options under them."],
    ["Paper", `chat.html?scene=look-paper${C}`, 828, 628, "Lens Chat wearing the Paper theme."],
    ["Terminal", `chat.html?scene=look-terminal${C}`, 828, 628, "Lens Chat wearing the Terminal theme."],
  ])}
<p class="meta cm-cap">The real Lens Chat with sample chats. Nothing you type here is sent anywhere.</p>
</div></section>
<section class="cm-body"><div class="inner">
<h2 id="today">In Lens today</h2>
${cards([
    ["Your own characters", "Give each one a name, a face and a personality. Their replies come from the AI engine you choose in Settings."],
    ["25 themes", "Six families, from Obsidian and Paper to Bevel 95 and Terminal. Or one switch to match your desktop."],
    ["Make it yours", "Start with five simple choices: bubble colour, shape, spacing, text size and backdrop. 27 more sit under More options."],
    ["Kept on your PC", "Your chats and your looks are stored on your own PC."],
  ])}
<h2 id="next">Next: messages to people</h2>
<p>Messaging other people by Lens ID is being built and is not in Lens yet. The plan: add someone by their card, a link or a QR code, and seal every message so only the two of you can read it. <a href="${REPO}/blob/main/docs/CHAT_PEOPLE.md">Read how it will work</a>.</p>
<p><a class="btn primary" href="download.html">Download Lens</a></p>
</div></section>`;
}
