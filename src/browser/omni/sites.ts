// Bundled site lists for the search box: well-known sites (so "youtube" offers youtube.com on a
// fresh install, before there is any history) and "!bang" shortcuts ("!yt cats", "cats !w").
// Lists only; nothing is fetched.

/** Well-known sites, roughly most visited first. Optional words after the domain also find it. */
const TOP = `google.com
youtube.com yt
facebook.com fb
wikipedia.org wiki
instagram.com insta ig
reddit.com
x.com twitter
amazon.com
chatgpt.com openai
whatsapp.com
linkedin.com
netflix.com
bing.com
yahoo.com
tiktok.com
live.com outlook hotmail
office.com microsoft365
microsoft.com
twitch.tv
github.com
discord.com
pinterest.com
duckduckgo.com ddg
claude.ai anthropic
gemini.google.com
ebay.com
spotify.com
apple.com
zoom.us
paypal.com
imdb.com
quora.com
weather.com
cnn.com
bbc.co.uk bbc
nytimes.com
theguardian.com guardian
espn.com
walmart.com
etsy.com
craigslist.org
stackoverflow.com
docs.google.com
drive.google.com
mail.google.com gmail
maps.google.com
calendar.google.com
news.google.com
translate.google.com
photos.google.com
icloud.com
dropbox.com
notion.so
figma.com
canva.com
slack.com
teams.microsoft.com
booking.com
airbnb.com
tripadvisor.com
expedia.com
uber.com
doordash.com
target.com
bestbuy.com
costco.com
homedepot.com
ikea.com
aliexpress.com
temu.com
shein.com
roblox.com
steampowered.com steam
store.steampowered.com
epicgames.com
xbox.com
playstation.com
nintendo.com
medium.com
substack.com
wordpress.com
tumblr.com
vimeo.com
soundcloud.com
bandcamp.com
archive.org
news.ycombinator.com hn hackernews
producthunt.com
npmjs.com npm
developer.mozilla.org mdn
w3schools.com
gitlab.com
vercel.com
cloudflare.com
aws.amazon.com aws
azure.microsoft.com azure
openstreetmap.org osm
wolframalpha.com wolfram
khanacademy.org
coursera.org
duolingo.com
quizlet.com
chess.com
lichess.org
goodreads.com
letterboxd.com
rottentomatoes.com
hulu.com
disneyplus.com disney
max.com hbo
primevideo.com
crunchyroll.com
bsky.app bluesky
threads.net
mastodon.social
telegram.org
signal.org
proton.me protonmail
yelp.com
zillow.com
indeed.com
glassdoor.com
fiverr.com
upwork.com
coinbase.com
binance.com
robinhood.com
chase.com
bankofamerica.com
wellsfargo.com
fidelity.com
accuweather.com
weather.gov
usps.com
fedex.com
ups.com
irs.gov
nasa.gov
who.int
bbc.com
reuters.com
apnews.com
bloomberg.com
wsj.com
forbes.com
theverge.com verge
arstechnica.com
wired.com
techcrunch.com
9gag.com
fandom.com
deviantart.com
artstation.com
behance.net
dribbble.com
unsplash.com
pexels.com
huggingface.co
perplexity.ai
kagi.com
search.brave.com brave
ecosia.org
startpage.com`;

export interface KnownSite {
  host: string;
  words: string[];
  rank: number;
}

export const TOP_SITES: KnownSite[] = TOP.split("\n").map((line, rank) => {
  const [host, ...words] = line.trim().split(/\s+/);
  return { host, words, rank };
});

export interface Bang {
  bang: string;
  name: string;
  /** `{q}` is the search; the home page when there is none. */
  url: string;
  home: string;
}

const BANG_LIST: [string, string, string, string][] = [
  ["g", "Google", "https://www.google.com/search?q={q}", "https://www.google.com"],
  ["yt", "YouTube", "https://www.youtube.com/results?search_query={q}", "https://www.youtube.com"],
  ["w", "Wikipedia", "https://en.wikipedia.org/w/index.php?search={q}", "https://en.wikipedia.org"],
  ["wiki", "Wikipedia", "https://en.wikipedia.org/w/index.php?search={q}", "https://en.wikipedia.org"],
  ["ddg", "DuckDuckGo", "https://duckduckgo.com/?q={q}", "https://duckduckgo.com"],
  ["b", "Bing", "https://www.bing.com/search?q={q}", "https://www.bing.com"],
  ["brave", "Brave Search", "https://search.brave.com/search?q={q}", "https://search.brave.com"],
  ["sp", "Startpage", "https://www.startpage.com/do/search?q={q}", "https://www.startpage.com"],
  ["eco", "Ecosia", "https://www.ecosia.org/search?q={q}", "https://www.ecosia.org"],
  ["a", "Amazon", "https://www.amazon.com/s?k={q}", "https://www.amazon.com"],
  ["r", "Reddit", "https://www.reddit.com/search/?q={q}", "https://www.reddit.com"],
  ["gh", "GitHub", "https://github.com/search?q={q}", "https://github.com"],
  ["so", "Stack Overflow", "https://stackoverflow.com/search?q={q}", "https://stackoverflow.com"],
  ["mdn", "MDN", "https://developer.mozilla.org/search?q={q}", "https://developer.mozilla.org"],
  ["npm", "npm", "https://www.npmjs.com/search?q={q}", "https://www.npmjs.com"],
  ["x", "X", "https://x.com/search?q={q}", "https://x.com"],
  ["tw", "X", "https://x.com/search?q={q}", "https://x.com"],
  ["m", "Maps", "https://www.openstreetmap.org/search?query={q}", "https://www.openstreetmap.org"],
  ["maps", "Maps", "https://www.openstreetmap.org/search?query={q}", "https://www.openstreetmap.org"],
  ["gm", "Google Maps", "https://www.google.com/maps/search/{q}", "https://www.google.com/maps"],
  ["i", "Images", "https://www.google.com/search?tbm=isch&q={q}", "https://images.google.com"],
  ["n", "News", "https://news.google.com/search?q={q}", "https://news.google.com"],
  ["imdb", "IMDb", "https://www.imdb.com/find/?q={q}", "https://www.imdb.com"],
  ["e", "eBay", "https://www.ebay.com/sch/i.html?_nkw={q}", "https://www.ebay.com"],
  ["ebay", "eBay", "https://www.ebay.com/sch/i.html?_nkw={q}", "https://www.ebay.com"],
  ["sw", "Spotify", "https://open.spotify.com/search/{q}", "https://open.spotify.com"],
  ["spotify", "Spotify", "https://open.spotify.com/search/{q}", "https://open.spotify.com"],
  ["wa", "Wolfram Alpha", "https://www.wolframalpha.com/input?i={q}", "https://www.wolframalpha.com"],
  ["t", "Translate", "https://translate.google.com/?text={q}", "https://translate.google.com"],
  ["gt", "Translate", "https://translate.google.com/?text={q}", "https://translate.google.com"],
  ["d", "Dictionary", "https://www.merriam-webster.com/dictionary/{q}", "https://www.merriam-webster.com"],
  ["th", "Thesaurus", "https://www.thesaurus.com/browse/{q}", "https://www.thesaurus.com"],
  ["ud", "Urban Dictionary", "https://www.urbandictionary.com/define.php?term={q}", "https://www.urbandictionary.com"],
  ["hn", "Hacker News", "https://hn.algolia.com/?q={q}", "https://news.ycombinator.com"],
  ["pp", "Perplexity", "https://www.perplexity.ai/search?q={q}", "https://www.perplexity.ai"],
  ["kagi", "Kagi", "https://kagi.com/search?q={q}", "https://kagi.com"],
  ["arch", "Arch Wiki", "https://wiki.archlinux.org/index.php?search={q}", "https://wiki.archlinux.org"],
  ["tt", "TikTok", "https://www.tiktok.com/search?q={q}", "https://www.tiktok.com"],
  ["pin", "Pinterest", "https://www.pinterest.com/search/pins/?q={q}", "https://www.pinterest.com"],
  ["li", "LinkedIn", "https://www.linkedin.com/search/results/all/?keywords={q}", "https://www.linkedin.com"],
  ["gr", "Goodreads", "https://www.goodreads.com/search?q={q}", "https://www.goodreads.com"],
  ["osm", "OpenStreetMap", "https://www.openstreetmap.org/search?query={q}", "https://www.openstreetmap.org"],
];

export const BANGS: Record<string, Bang> = Object.fromEntries(BANG_LIST.map(([bang, name, url, home]) => [bang, { bang, name, url, home }]));

export interface BangHit {
  bang: Bang;
  query: string;
  url: string;
}

/** "!yt cats", "cats !yt" or "!yt" alone (the site's home page). */
export function parseBang(input: string): BangHit | null {
  const q = input.trim();
  const lead = /^!(\w+)(?:\s+(.*))?$/.exec(q);
  const trail = lead ? null : /^(.*\S)\s+!(\w+)$/.exec(q);
  const key = (lead?.[1] ?? trail?.[2] ?? "").toLowerCase();
  const rest = (lead ? lead[2] ?? "" : trail?.[1] ?? "").trim();
  const bang = BANGS[key];
  if (!bang) return null;
  return { bang, query: rest, url: rest ? bang.url.replace("{q}", encodeURIComponent(rest)) : bang.home };
}
