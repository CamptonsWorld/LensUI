// Lens Music's library views on the stage: Home, Songs, Albums, Artists, and an artist's or an
// album's own page. Built from this PC's listening (library.ts); with "Fill in artist and album
// pages" on, open music databases add photos, bios, years and full track lists (catalog.ts).
// Nothing here needs a music service account. docs/plans/lens-music.md §Library.
import { AddToPlaylistItems, dragSong, songFromLib, type SongRef } from "./PlaylistViews";
import React from "react";
import { invoke } from "@tauri-apps/api/core";
import { ArrowDownUp, Copy, Disc3, Ellipsis, Heart, Music2, Pin as PinIcon, PinOff, Play, Plus, Search, Sparkles, SquareArrowOutUpRight, Tag, UserRound, X } from "lucide-react";
import { formatTime, initials, splitArtists } from "./model";
import { greeting, homeTiles, libraryAlbums, libraryArtists, mainArtist, mostPlayed, pickedForYou, pinId, rediscover, type HomeTile, type LibAlbum, type LibArtist, type LibSong, type Pin } from "./library";
import { PlCover } from "./PlaylistViews";
import { openPlace, openTarget, type PlStore } from "./playlists";
import { music } from "./api";
import { oops } from "../ui/oops";
import { Bars } from "./Bars";
import { isLiked, type LikedSong } from "./localLikes";
import { albumLength, albumRows, artistFacts, discography, useAlbumInfo, useArtistInfo, useCover, type Discography } from "./catalog";

export type LibraryView = "home" | "songs" | "albums" | "artists";

export interface LibNav {
  artist: (name: string) => void;
  album: (album: string, artist: string) => void;
  /** Home's Liked songs tile. */
  liked?: () => void;
}

/** What library pages need for playlists and the playing mark: the store, opening a playlist, the
 *  optional Spotify link (Play on Spotify) and the song playing now. */
export interface ListCtx {
  store: PlStore;
  update: (f: (s: PlStore) => PlStore) => void;
  onPlaylist: (id: string) => void;
  spotify: boolean;
  playing: { title: string; artist: string } | null;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const isPlaying = (ctx: ListCtx | undefined, title: string, artist: string) =>
  !!ctx?.playing && same(ctx.playing.title, title) && (!artist || splitArtists(ctx.playing.artist).some((a) => splitArtists(artist).some((b) => same(a, b))));

/** A row's "…" menu: add to a playlist, go to the artist or album, copy, open where it plays. */
const RowMenu: React.FC<{ song: SongRef; nav: LibNav; ctx?: ListCtx }> = ({ song, nav, ctx }) => {
  const [open, setOpen] = React.useState(false);
  const close = () => setOpen(false);
  return (
    <span className="lm-menu-wrap lm-row-more">
      <button type="button" data-weight="light" className="lm-tool is-bare" aria-label={`More for ${song.title}`} data-tip="More" aria-haspopup="menu" aria-expanded={open}
        onClick={(e) => (e.stopPropagation(), setOpen(!open))}><Ellipsis size={16} /></button>
      {open && (
        <div className="lm-menu lm-menu-down lm-row-menu" role="menu" aria-label={song.title} onMouseLeave={close} onKeyDown={(e) => e.key === "Escape" && close()}>
          {ctx && <AddToPlaylistItems song={song} store={ctx.store} update={ctx.update} onDone={(_, id) => { close(); if (id) ctx.onPlaylist(id); }} />}
          <button type="button" role="menuitem" data-weight="light" onClick={() => (close(), nav.artist(mainArtist(song.artist)))}><UserRound size={14} aria-hidden /> Go to artist</button>
          {song.album && <button type="button" role="menuitem" data-weight="light" onClick={() => (close(), nav.album(song.album, song.artist))}><Disc3 size={14} aria-hidden /> Go to album</button>}
          <button type="button" role="menuitem" data-weight="light" onClick={() => { close(); navigator.clipboard?.writeText(`${song.title} – ${song.artist}`).catch(oops("copy it")); }}><Copy size={14} aria-hidden /> Copy song</button>
          <button type="button" role="menuitem" data-weight="light" onClick={() => { close(); void invoke("launch_app_cmd", { path: openTarget(song) }).catch(oops(`open it in ${openPlace(song.source)}`)); }}><SquareArrowOutUpRight size={14} aria-hidden /> Open in {openPlace(song.source)}</button>
        </div>
      )}
    </span>
  );
};

/** Find in this list: a search key that opens a field, and the sort key beside it. */
const ListTools: React.FC<{ find: string; onFind: (q: string) => void; sortLabel: string; onSort: () => void; what: string }> = ({ find, onFind, sortLabel, onSort, what }) => {
  const [open, setOpen] = React.useState(!!find);
  const ref = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => { if (open) ref.current?.focus(); }, [open]);
  return (
    <div className="lm-list-tools">
      {open ? (
        <span className="lm-find">
          <Search size={14} aria-hidden />
          <input ref={ref} className="lm-find-input" value={find} placeholder={`Find in ${what}`} aria-label={`Find in ${what}`}
            onChange={(e) => onFind(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { onFind(""); setOpen(false); } }} />
          <button type="button" data-weight="light" className="lm-tool is-bare" aria-label="Close find" data-tip="Close" onClick={() => (onFind(""), setOpen(false))}><X size={14} /></button>
        </span>
      ) : (
        <button type="button" data-weight="light" className="lm-tool is-bare" aria-label={`Find in ${what}`} data-tip="Find" onClick={() => setOpen(true)}><Search size={16} /></button>
      )}
      <span className="lm-spacer" />
      <button type="button" data-weight="light" className="lm-tool is-bare" aria-label={sortLabel} data-tip={sortLabel} onClick={onSort}><ArrowDownUp size={16} /></button>
    </div>
  );
};

const matches = (q: string, ...fields: string[]) => { const t = q.trim().toLowerCase(); return !t || fields.some((f) => f.toLowerCase().includes(t)); };

/** "5 min ago", "2 h ago", "3 days ago". */
export function agoLabel(at: number): string {
  if (!at) return "";
  const m = Math.max(0, Math.round((Date.now() - at) / 60_000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}
/** "8 months ago" for a release in the last two years with a full date, else its year. */
export function releaseAge(date: string, nowMs = Date.now()): string | null {
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(date.trim());
  if (!m) return null;
  if (!m[2]) return m[1];
  const at = Date.UTC(+m[1], +m[2] - 1, m[3] ? +m[3] : 1);
  const days = Math.floor((nowMs - at) / 86_400_000);
  if (days < 0 || days > 730) return m[1];
  if (days < 1) return "Out today";
  if (days < 14) return `${days} day${days === 1 ? "" : "s"} ago`;
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  if (days >= 365) return "A year ago";
  return `${Math.floor(days / 30.44)} months ago`;
}
const songsLabel = (n: number) => `${n} ${n === 1 ? "song" : "songs"}`;

const Art: React.FC<{ src: string | null; className: string; round?: boolean }> = ({ src, className, round }) =>
  src ? <img className={`${className}${round ? " is-round" : ""}`} src={src} alt="" loading="lazy" />
    : <span className={`${className} lm-cover-none${round ? " is-round" : ""}`} aria-hidden>{round ? <UserRound size={22} /> : <Music2 size={18} />}</span>;

/** A clickable artist credit: each credited name opens that artist's page. */
const Credits: React.FC<{ artist: string; nav: LibNav }> = ({ artist, nav }) => {
  const names = artist.split(/(\s*(?:,|&|\bfeat\.?|\bft\.?)\s*)/i);
  return (
    <>
      {names.map((n, i) => (i % 2 === 1 || !n.trim()
        ? <span key={i}>{n}</span>
        : <button key={i} type="button" data-weight="light" className="lm-link" onClick={(e) => (e.stopPropagation(), nav.artist(n.trim()))}>{n}</button>))}
    </>
  );
};

const SongRows: React.FC<{ songs: LibSong[]; nav: LibNav; likes: LikedSong[]; meta: "plays" | "recent"; showAlbum?: boolean; ctx?: ListCtx }> = ({ songs, nav, likes, meta, showAlbum, ctx }) => (
  <div className="lm-list-rows lm-lib-rows" role="list">
    {songs.map((s, i) => {
      const live = isPlaying(ctx, s.title, s.artist);
      return (
      <div key={s.key} role="listitem" className={`lm-row${meta === "plays" ? " is-nometa" : ""}${live ? " is-now" : ""}`} {...dragSong(songFromLib(s))}>
        <span className="lm-row-i lm-mono">{live ? <Bars /> : i + 1}</span>
        <Art src={s.art} className="lm-row-art" />
        <span className="lm-row-title">{s.title}{isLiked(likes, s.title, s.artist) && <Heart size={12} fill="currentColor" className="lm-row-heart" aria-label="Liked" />}</span>
        <span className="lm-row-artist">
          {showAlbum && s.album
            ? <button type="button" data-weight="light" className="lm-link" onClick={() => nav.album(s.album, s.artist)}>{s.album}</button>
            : <Credits artist={s.artist} nav={nav} />}
        </span>
        {/* No play count or "last played" on library rows (ORION, 12-09: "remove this feature"). */}
        {meta === "recent" && <span className="lm-row-meta"><b>{s.source}</b><span>{agoLabel(s.lastMs)}</span></span>}
        <span className="lm-row-dur lm-mono">{s.durationMs > 0 ? formatTime(s.durationMs) : ""}</span>
        <RowMenu song={songFromLib(s)} nav={nav} ctx={ctx} />
      </div>
      );
    })}
  </div>
);

const AlbumCards: React.FC<{ albums: LibAlbum[]; nav: LibNav; row?: boolean }> = ({ albums, nav, row }) => (
  <div className={`lm-lib-grid${row ? " is-row" : ""}`}>
    {albums.map((a) => (
      <button key={a.key} type="button" data-weight="light" className="lm-lib-card" onClick={() => nav.album(a.album, a.artist)}>
        <Art src={a.art} className="lm-lib-cover" />
        <span className="lm-lib-name">{a.album}</span>
        <span className="lm-lib-sub">{a.artist} · {songsLabel(a.songs.length)}</span>
      </button>
    ))}
  </div>
);

const ArtistCards: React.FC<{ artists: LibArtist[]; nav: LibNav; row?: boolean }> = ({ artists, nav, row }) => (
  <div className={`lm-lib-grid is-artists${row ? " is-row" : ""}`}>
    {artists.map((a) => (
      <button key={a.key} type="button" data-weight="light" className="lm-lib-card" onClick={() => nav.artist(a.name)}>
        <Art src={a.art} className="lm-lib-cover" round />
        <span className="lm-lib-name">{a.name}</span>
        <span className="lm-lib-sub">{songsLabel(a.songs.length)}</span>
      </button>
    ))}
  </div>
);

const Empty: React.FC = () => <div className="lm-q-empty lm-lib-empty">Songs you play on this PC show up here: any player, as long as Lens Music is on.</div>;

/** One quick tile at the top of Home: a small cover and a name, the playing bars when it plays. */
const QuickTile: React.FC<{ t: HomeTile; albums: LibAlbum[]; artists: LibArtist[]; likes: LikedSong[]; nav: LibNav; ctx?: ListCtx }> = ({ t, albums, artists, likes, nav, ctx }) => {
  const playing = ctx?.playing ?? null;
  let name = "", art: React.ReactNode = null, live = false, go: (() => void) | undefined;
  if (t.kind === "liked") {
    name = "Liked songs";
    art = <span className="lm-home-tile-art lm-home-liked" aria-hidden><Heart size={18} fill="currentColor" /></span>;
    live = !!playing && isLiked(likes, playing.title, playing.artist);
    go = nav.liked;
  } else if (t.kind === "playlist") {
    const pl = ctx?.store.playlists.find((x) => x.id === t.id);
    if (!pl) return null;
    name = pl.name;
    art = <PlCover p={pl} className="lm-home-tile-art" />;
    live = pl.songs.some((x) => isPlaying(ctx, x.title, x.artist));
    go = () => ctx?.onPlaylist(pl.id);
  } else if (t.kind === "album") {
    const a = albums.find((x) => same(x.album, t.album) && same(mainArtist(x.artist), mainArtist(t.artist)));
    name = t.album;
    art = <Art src={a?.art ?? null} className="lm-home-tile-art" />;
    live = !!a && a.songs.some((x) => isPlaying(ctx, x.title, x.artist));
    go = () => nav.album(t.album, t.artist);
  } else {
    const a = artists.find((x) => same(x.name, t.name));
    name = t.name;
    art = <Art src={a?.art ?? null} className="lm-home-tile-art" round />;
    live = !!playing && splitArtists(playing.artist).some((x) => same(x, t.name));
    go = () => nav.artist(t.name);
  }
  return (
    <button type="button" data-weight="light" className={`lm-home-tile${live ? " is-now" : ""}`} onClick={go} disabled={!go}>
      {art}
      <span className="lm-home-tile-name">{name}</span>
      {live && <Bars />}
    </button>
  );
};

/** Home (12-12, ORION: "improved home menu too whatever you suggest"): quick tiles, one album
 *  picked for you, then rows. Only from this PC's listening. docs/plans/lens-music-live.md §3. */
const HomeBody: React.FC<{ songs: LibSong[]; albums: LibAlbum[]; artists: LibArtist[]; likes: LikedSong[]; pins: Pin[]; nav: LibNav; ctx?: ListCtx }> = ({ songs, albums, artists, likes, pins, nav, ctx }) => {
  const tiles = homeTiles({ liked: nav.liked ? likes.length : 0, pins, playlists: ctx?.store.playlists ?? [], albums });
  const pick = pickedForYou(albums);
  const again = albums.filter((a) => a !== pick).slice(0, 8);
  const back = rediscover(albums).filter((a) => a !== pick);
  const pickLive = !!pick && pick.songs.some((x) => isPlaying(ctx, x.title, x.artist));
  return (
    <>
      {tiles.length > 0 && (
        <div className="lm-home-tiles" role="list" aria-label="Quick picks">
          {tiles.map((t) => <span key={t.key} role="listitem" className="lm-home-tile-li"><QuickTile t={t} albums={albums} artists={artists} likes={likes} nav={nav} ctx={ctx} /></span>)}
        </div>
      )}
      {pick && (
        <>
          <h3 className="lm-lib-section">Picked for you</h3>
          <button type="button" data-weight="light" className={`lm-home-pick${pickLive ? " is-now" : ""}`} onClick={() => nav.album(pick.album, pick.artist)}>
            <Art src={pick.art} className="lm-home-pick-art" />
            <span className="lm-home-pick-text">
              <span className="lm-home-pick-kind">Album · {pick.artist}</span>
              <span className="lm-home-pick-name">{pick.album}</span>
              <span className="lm-home-pick-sub">{songsLabel(pick.songs.length)} you've played here{pick.songs[0] ? `, like "${pick.songs[0].title}"` : ""}</span>
            </span>
            {pickLive && <Bars />}
          </button>
        </>
      )}
      {again.length > 0 && <><h3 className="lm-lib-section">Listen again</h3><AlbumCards albums={again} nav={nav} row /></>}
      {back.length > 0 && <><h3 className="lm-lib-section">Rediscover</h3><AlbumCards albums={back} nav={nav} row /></>}
      {artists.length > 0 && <><h3 className="lm-lib-section">Your artists</h3><ArtistCards artists={mostPlayed(artists, 8)} nav={nav} row /></>}
      <h3 className="lm-lib-section">Most played</h3>
      <SongRows songs={mostPlayed(songs, 8)} nav={nav} likes={likes} meta="plays" ctx={ctx} />
    </>
  );
};

/** Home, Songs, Albums or Artists. */
export const LibraryPage: React.FC<{ view: LibraryView; songs: LibSong[]; likes: LikedSong[]; nav: LibNav; ctx?: ListCtx; pins?: Pin[] }> = ({ view, songs, likes, nav, ctx, pins = [] }) => {
  const [az, setAz] = React.useState(false);
  const [find, setFind] = React.useState("");
  const albums = libraryAlbums(songs);
  const artists = libraryArtists(songs);
  const sortKey = (s: { title?: string; album?: string; name?: string }) => (s.title ?? s.album ?? s.name ?? "");
  const sorted = <T extends { title?: string; album?: string; name?: string }>(l: T[]) => (az ? [...l].sort((x, y) => sortKey(x).localeCompare(sortKey(y))) : l);
  const title = { home: greeting(), songs: "Songs", albums: "Albums", artists: "Artists" }[view];
  const count = view === "songs" ? songsLabel(songs.length) : view === "albums" ? `${albums.length} ${albums.length === 1 ? "album" : "albums"}` : view === "artists" ? `${artists.length} ${artists.length === 1 ? "artist" : "artists"}` : "From the last 100 songs played on this PC";
  return (
    <section className={`lm-lib${view === "home" ? " lm-home" : ""}`} aria-label={view === "home" ? "Home" : title}>
      <header className="lm-lib-head">
        <h2 className="lm-lib-title">{title}</h2>
        <span className="lm-lib-count">{count}</span>
        <span className="lm-spacer" />
        {view !== "home" && view !== "songs" && (
          <button type="button" data-weight="light" className="lm-tool is-bare" aria-label={az ? "Sort by most recent" : "Sort A to Z"} data-tip={az ? "Sort by most recent" : "Sort A to Z"} onClick={() => setAz(!az)}><ArrowDownUp size={16} /></button>
        )}
      </header>
      <div className="lm-lib-body">
        {songs.length === 0 ? <Empty /> : view === "home" ? (
          <HomeBody songs={songs} albums={albums} artists={artists} likes={likes} pins={pins} nav={nav} ctx={ctx} />
        ) : view === "songs" ? (
          <>
            <ListTools find={find} onFind={setFind} what="your songs" sortLabel={az ? "Sort by most recent" : "Sort A to Z"} onSort={() => setAz(!az)} />
            <SongRows songs={sorted(songs).filter((x) => matches(find, x.title, x.artist, x.album))} nav={nav} likes={likes} meta="plays" ctx={ctx} />
          </>
        )
          : view === "albums" ? <AlbumCards albums={sorted(albums)} nav={nav} />
          : <ArtistCards artists={sorted(artists)} nav={nav} />}
      </div>
    </section>
  );
};

const PinButton: React.FC<{ pinned: boolean; onPin: () => void }> = ({ pinned, onPin }) => (
  <button type="button" data-weight="medium" className="lens-raised lm-pill" aria-pressed={pinned} onClick={onPin}>
    {pinned ? <PinOff size={16} aria-hidden /> : <PinIcon size={16} aria-hidden />} {pinned ? "Unpin" : "Pin"}
  </button>
);

/** The catalogue switch is off: one card offers to fill the page in. */
const FillIn: React.FC<{ what: "artist" | "album"; onCatalog: () => void }> = ({ what, onCatalog }) => (
  <div className="lm-cat-offer" role="note">
    <Sparkles size={16} aria-hidden />
    <span>{what === "artist" ? "Add their photo, a short bio and every album with its year" : "Add the full track list and the year"} from MusicBrainz, Wikipedia and the Cover Art Archive, for pages you open and the song that's playing. Lens sends only artist and album names, and keeps the answers on this PC.</span>
    <button type="button" data-weight="medium" className="lens-raised lm-pill" onClick={onCatalog}>Fill in pages</button>
  </div>
);

const Loading: React.FC = () => <div className="lm-q-empty lm-cat-loading" role="status">Looking this up in MusicBrainz…</div>;

const Source: React.FC<{ url: string; open: (url: string) => void; children: React.ReactNode }> = ({ url, open, children }) =>
  url ? <button type="button" data-weight="light" className="lm-link lm-cat-src" onClick={() => open(url)}>{children}</button> : <>{children}</>;

/** One release in an artist's discography: cover (the one Lens kept, or the Cover Art Archive's), title, year. */
const ReleaseCard: React.FC<{ r: Discography["albums"][number]; artist: string; nav: LibNav; catalog: boolean }> = ({ r, artist, nav, catalog }) => {
  const cover = useCover(r.played?.art ? null : r.mbid, catalog);
  return (
    <button type="button" data-weight="light" className={`lm-lib-card${r.played ? " is-played" : ""}`} onClick={() => nav.album(r.played?.album ?? r.title, r.played?.artist ?? artist)}>
      <Art src={r.played?.art ?? cover} className="lm-lib-cover" />
      <span className="lm-lib-name">{r.title}</span>
      <span className="lm-lib-sub">{[r.year, r.kind !== "Album" ? r.kind : null, r.played ? "Played" : null].filter(Boolean).join(" · ")}</span>
    </button>
  );
};

export interface CatalogProps {
  /** Settings › Music › "Fill in artist and album pages". */
  catalog: boolean;
  onCatalog: () => void;
  /** Opens a credit link (Wikipedia, Commons, MusicBrainz) in Lens Browser. */
  open: (url: string) => void;
}

/** An artist's page: their photo (or newest cover), who they are, your top songs here, then every
 * album and EP with its year from MusicBrainz. */
export const ArtistPage: React.FC<{ artist: LibArtist; likes: LikedSong[]; nav: LibNav; pins: Pin[]; onPin: (p: Pin) => void; ctx?: ListCtx } & CatalogProps> = ({ artist, likes, nav, pins, onPin, catalog, onCatalog, open, ctx }) => {
  const pin: Pin = { kind: "artist", name: artist.name };
  const pinned = pins.some((p) => pinId(p) === pinId(pin));
  const info = useArtistInfo(artist.name, catalog);
  const got = info && info !== "loading" && info.found ? info : null;
  const disco = got ? discography(got.releases, artist.albums) : null;
  const photo = got?.photo ?? null;
  const hero = photo?.image ?? artist.art;
  return (
    <section className="lm-lib lm-artist-page" aria-label={artist.name}>
      <header className={`lm-artist-hero${photo ? " has-photo" : ""}`}>
        {hero && <img className="lm-artist-hero-art" src={hero} alt="" />}
        <span className="lm-artist-hero-shade" aria-hidden />
        <div className="lm-artist-hero-text">
          <span className="lm-chip"><UserRound size={12} aria-hidden />Artist</span>
          <h1 className="lm-artist-name">{artist.name}</h1>
          <div className="lm-chips">
            {got && artistFacts(got).map((f) => <span key={f} className="lm-chip">{f}</span>)}
            {artist.songs.length > 0 && <span className="lm-chip">{songsLabel(artist.songs.length)}</span>}
          </div>
          <div className="lm-actions"><PinButton pinned={pinned} onPin={() => onPin(pin)} /></div>
        </div>
        {photo && (
          <span className="lm-cat-credit">
            <Source url={photo.pageUrl} open={open}>Photo: {photo.author || "Wikimedia Commons"}, {photo.license}</Source>
          </span>
        )}
      </header>
      <div className="lm-lib-body">
        {info === "loading" && <Loading />}
        {!catalog && <FillIn what="artist" onCatalog={onCatalog} />}
        {got?.about && (
          <div className="lm-cat-about">
            <p>{got.about.text}</p>
            <span className="lm-cat-meta">
              <Source url={got.about.url} open={open}>From Wikipedia</Source> (CC BY-SA)
              {got.tags.length > 0 && <> · {got.tags.join(", ")}</>}
            </span>
          </div>
        )}
        {artist.songs.length > 0 && <><h3 className="lm-lib-section">Your top songs</h3><SongRows songs={artist.songs.slice(0, 10)} nav={nav} likes={likes} meta="plays" showAlbum ctx={ctx} /></>}
        {disco ? (
          <>
            {disco.albums.length > 0 && <><h3 className="lm-lib-section">Albums</h3><div className="lm-lib-grid">{disco.albums.map((r) => <ReleaseCard key={r.mbid} r={r} artist={artist.name} nav={nav} catalog={catalog} />)}</div></>}
            {disco.smaller.length > 0 && <><h3 className="lm-lib-section">EPs and singles</h3><div className="lm-lib-grid">{disco.smaller.slice(0, 24).map((r) => <ReleaseCard key={r.mbid} r={r} artist={artist.name} nav={nav} catalog={catalog} />)}</div></>}
            <div className="lm-q-empty"><Source url={got?.sourceUrl ?? ""} open={open}>Releases from MusicBrainz</Source></div>
          </>
        ) : artist.albums.length > 0 && <><h3 className="lm-lib-section">Albums you've played</h3><AlbumCards albums={artist.albums} nav={nav} /></>}
        {info && info !== "loading" && !info.found && !info.off && info.note && <div className="lm-q-empty">{info.note}</div>}
      </div>
    </section>
  );
};

/** An album's page: the cover and its colour, the year, then its full track list with the songs
 * you played here marked (or only those, before the catalogue is on). */
export const AlbumPage: React.FC<{ album: LibAlbum; likes: LikedSong[]; nav: LibNav; pins: Pin[]; onPin: (p: Pin) => void; ctx?: ListCtx } & CatalogProps> = ({ album, likes, nav, pins, onPin, catalog, onCatalog, open, ctx }) => {
  const pin: Pin = { kind: "album", album: album.album, artist: album.artist };
  const pinned = pins.some((p) => pinId(p) === pinId(pin));
  const info = useAlbumInfo(album.album, album.artist, catalog);
  const got = info && info !== "loading" && info.found ? info : null;
  const cover = useCover(album.art ? null : got?.mbid, catalog);
  const allRows = got && got.tracks.length > 0 ? albumRows(got.tracks, album.songs) : null;
  const multiDisc = (got?.discs ?? 0) > 1;
  const [find, setFind] = React.useState("");
  const [order, setOrder] = React.useState<"track" | "title" | "length">("track");
  const [menu, setMenu] = React.useState(false);
  const [note, setNote] = React.useState<string | null>(null);
  const source = album.songs[0]?.source ?? "";
  const art = album.art ?? cover ?? null;
  // The whole album as playlist songs: its track list when known, else the songs played here.
  const refs: SongRef[] = allRows
    ? allRows.map((r) => (r.song ? songFromLib(r.song) : { title: r.title, artist: album.artist, album: album.album, source, art, durationMs: r.lengthMs }))
    : album.songs.map(songFromLib);
  const sortedRows = allRows && order !== "track"
    ? [...allRows].sort((a, b) => (order === "title" ? a.title.localeCompare(b.title) : b.lengthMs - a.lengthMs))
    : allRows;
  const rows = sortedRows?.filter((r) => matches(find, r.title)) ?? null;
  const orderLabel = order === "track" ? "Sort A to Z" : order === "title" ? "Sort longest first" : "Sort in album order";
  const nextOrder = () => setOrder(order === "track" ? "title" : order === "title" ? "length" : "track");
  const genre = got?.tags[0] ? got.tags[0][0].toUpperCase() + got.tags[0].slice(1) : null;
  const age = got?.date ? releaseAge(got.date) : null;
  const playSpotify = () => {
    setNote(null);
    music.spotifyPlayList(refs.map((r) => ({ title: r.title, artist: r.artist, uri: null })))
      .then((r) => setNote(r.missing.length ? `Playing ${r.playing} on Spotify. It couldn't find ${r.missing.length === 1 ? `"${r.missing[0]}"` : `${r.missing.length} songs`}.` : `Playing the album on Spotify.`))
      .catch((e) => setNote(String(e)));
  };
  const openApp = () => void invoke("launch_app_cmd", { path: openTarget({ title: album.album, artist: mainArtist(album.artist), source }) }).catch(oops(`open it in ${openPlace(source)}`));
  return (
    <section className="lm-lib lm-album-page" aria-label={album.album}>
      <header className="lm-hero lm-album-hero">
        <Art src={art} className="lm-art" />
        <div className="lm-hero-text">
          <h1 className="lm-title">{album.album}</h1>
          <div className="lm-artists">
            <span className="lm-avatars" aria-hidden><span className="lm-avatar">{initials(mainArtist(album.artist))}</span></span>
            <span className="lm-artist-line"><Credits artist={album.artist} nav={nav} /></span>
          </div>
          <div className="lm-chips">
            <span className="lm-chip"><Disc3 size={12} aria-hidden />{got?.kind || "Album"}</span>
            {genre && <span className="lm-chip"><Tag size={11} aria-hidden />{genre}</span>}
            {age && <span className="lm-chip">{age}</span>}
            {got && got.tracks.length > 0 && <span className="lm-chip"><Music2 size={11} aria-hidden />{albumLength(got.tracks)}</span>}
          </div>
          <div className="lm-actions">
            {ctx?.spotify
              ? <button type="button" data-weight="heavy" className="lens-raised is-primary lm-pill" disabled={refs.length === 0} onClick={playSpotify}><Play size={15} fill="currentColor" aria-hidden /> Play on Spotify</button>
              : <button type="button" data-weight="heavy" className="lens-raised is-primary lm-pill" onClick={openApp}><SquareArrowOutUpRight size={15} aria-hidden /> Open in {openPlace(source)}</button>}
            {ctx && (
              <span className="lm-menu-wrap">
                <button type="button" data-weight="medium" className="lens-raised lm-pill" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}><Plus size={15} aria-hidden /> Add</button>
                {menu && (
                  <div className="lm-menu lm-menu-down" role="menu" aria-label="Add the album" onMouseLeave={() => setMenu(false)} onKeyDown={(e) => e.key === "Escape" && setMenu(false)}>
                    <AddToPlaylistItems song={refs} name={album.album} store={ctx.store} update={ctx.update} onDone={(msg, id) => { setMenu(false); setNote(msg); if (id) ctx.onPlaylist(id); }} />
                  </div>
                )}
              </span>
            )}
            <span className="lm-spacer" />
            <PinButton pinned={pinned} onPin={() => onPin(pin)} />
          </div>
          {note && <div className="lm-note" role="status">{note}</div>}
        </div>
      </header>
      <div className="lm-lib-body">
        {info === "loading" && <Loading />}
        {!catalog && <FillIn what="album" onCatalog={onCatalog} />}
        {rows ? (
          <>
            <ListTools find={find} onFind={setFind} what="this album" sortLabel={orderLabel} onSort={nextOrder} />
            <div className="lm-list-rows lm-lib-rows lm-cat-tracks" role="list">
              {rows.map((r, i) => {
                const live = isPlaying(ctx, r.title, r.song?.artist ?? album.artist);
                const ref: SongRef = r.song ? songFromLib(r.song) : { title: r.title, artist: album.artist, album: album.album, source, art, durationMs: r.lengthMs };
                const feat = ref.artist !== album.artist ? ref.artist : null;
                return (
                  <React.Fragment key={`${r.disc}-${r.n}-${i}`}>
                    {order === "track" && !find && multiDisc && r.n === 1 && r.disc > 0 && <div className="lm-cat-disc">Disc {r.disc}</div>}
                    {order === "track" && !find && r.disc === 0 && (i === 0 || rows[i - 1].disc !== 0) && <div className="lm-cat-disc">Also played from this album</div>}
                    <div role="listitem" className={`lm-row is-nometa${r.song ? " is-played" : " is-unplayed"}${live ? " is-now" : ""}`} {...dragSong(ref)}>
                      <span className="lm-row-i lm-mono">{live ? <Bars /> : r.n || ""}</span>
                      <span className="lm-row-title lm-row-two">
                        <span>{r.title}{r.song && isLiked(likes, r.song.title, r.song.artist) && <Heart size={12} fill="currentColor" className="lm-row-heart" aria-label="Liked" />}</span>
                        {feat && <small><Credits artist={feat} nav={nav} /></small>}
                      </span>
                      <span className="lm-row-dur lm-mono">{r.lengthMs > 0 ? formatTime(r.lengthMs) : ""}</span>
                      <RowMenu song={ref} nav={nav} ctx={ctx} />
                    </div>
                  </React.Fragment>
                );
              })}
              {rows.length === 0 && <div className="lm-q-empty">Nothing on this album matches "{find}".</div>}
            </div>
            <div className="lm-q-empty">Track list from <Source url={got?.sourceUrl ?? ""} open={open}>MusicBrainz</Source>. Songs you played on this PC are bright.</div>
          </>
        ) : (
          <>
            {album.songs.length > 0 && <SongRows songs={album.songs} nav={nav} likes={likes} meta="plays" ctx={ctx} />}
            <div className="lm-q-empty">{info && info !== "loading" && info.note && !info.off ? info.note : "Only songs you played on this PC are here."}</div>
          </>
        )}
      </div>
    </section>
  );
};
