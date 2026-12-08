// Lens Music's library views on the stage: Home, Songs, Albums, Artists, and an artist's or an
// album's own page. Everything comes from this PC's listening (library.ts); nothing here needs a
// music service. docs/plans/lens-music.md §Library.
import React from "react";
import { ArrowDownUp, Disc3, Heart, Music2, Pin as PinIcon, PinOff, UserRound } from "lucide-react";
import { formatTime } from "./model";
import { libraryAlbums, libraryArtists, mostPlayed, pinId, type LibAlbum, type LibArtist, type LibSong, type Pin } from "./library";
import { isLiked, type LikedSong } from "./localLikes";

export type LibraryView = "home" | "songs" | "albums" | "artists";

export interface LibNav {
  artist: (name: string) => void;
  album: (album: string, artist: string) => void;
}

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
const playsLabel = (n: number) => `${n} ${n === 1 ? "play" : "plays"}`;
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

const SongRows: React.FC<{ songs: LibSong[]; nav: LibNav; likes: LikedSong[]; meta: "plays" | "recent"; showAlbum?: boolean }> = ({ songs, nav, likes, meta, showAlbum }) => (
  <div className="lm-list-rows lm-lib-rows" role="list">
    {songs.map((s, i) => (
      <div key={s.key} role="listitem" className="lm-row">
        <span className="lm-row-i lm-mono">{i + 1}</span>
        <Art src={s.art} className="lm-row-art" />
        <span className="lm-row-title">{s.title}{isLiked(likes, s.title, s.artist) && <Heart size={12} fill="currentColor" className="lm-row-heart" aria-label="Liked" />}</span>
        <span className="lm-row-artist">
          {showAlbum && s.album
            ? <button type="button" data-weight="light" className="lm-link" onClick={() => nav.album(s.album, s.artist)}>{s.album}</button>
            : <Credits artist={s.artist} nav={nav} />}
        </span>
        <span className="lm-row-meta">{meta === "plays" ? <><b>{playsLabel(s.plays)}</b><span>{agoLabel(s.lastMs)}</span></> : <><b>{s.source}</b><span>{agoLabel(s.lastMs)}</span></>}</span>
        <span className="lm-row-dur lm-mono">{s.durationMs > 0 ? formatTime(s.durationMs) : ""}</span>
        <span />
      </div>
    ))}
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
        <span className="lm-lib-sub">{songsLabel(a.songs.length)} · {playsLabel(a.plays)}</span>
      </button>
    ))}
  </div>
);

const Empty: React.FC = () => <div className="lm-q-empty lm-lib-empty">Songs you play on this PC show up here: any player, as long as Lens Music is on.</div>;

/** Home, Songs, Albums or Artists. */
export const LibraryPage: React.FC<{ view: LibraryView; songs: LibSong[]; likes: LikedSong[]; nav: LibNav }> = ({ view, songs, likes, nav }) => {
  const [az, setAz] = React.useState(false);
  const albums = libraryAlbums(songs);
  const artists = libraryArtists(songs);
  const sortKey = (s: { title?: string; album?: string; name?: string }) => (s.title ?? s.album ?? s.name ?? "");
  const sorted = <T extends { title?: string; album?: string; name?: string }>(l: T[]) => (az ? [...l].sort((x, y) => sortKey(x).localeCompare(sortKey(y))) : l);
  const title = { home: "Home", songs: "Songs", albums: "Albums", artists: "Artists" }[view];
  const count = view === "songs" ? songsLabel(songs.length) : view === "albums" ? `${albums.length} ${albums.length === 1 ? "album" : "albums"}` : view === "artists" ? `${artists.length} ${artists.length === 1 ? "artist" : "artists"}` : "From your listening on this PC";
  return (
    <section className="lm-lib" aria-label={title}>
      <header className="lm-lib-head">
        <h2 className="lm-lib-title">{title}</h2>
        <span className="lm-lib-count">{count}</span>
        <span className="lm-spacer" />
        {view !== "home" && (
          <button type="button" data-weight="light" className="lm-tool is-bare" aria-label={az ? "Sorted A to Z" : "Sorted by most recent"} onClick={() => setAz(!az)}><ArrowDownUp size={16} /></button>
        )}
      </header>
      <div className="lm-lib-body">
        {songs.length === 0 ? <Empty /> : view === "home" ? (
          <>
            {albums.length > 0 && <><h3 className="lm-lib-section">Listen again</h3><AlbumCards albums={albums.slice(0, 8)} nav={nav} row /></>}
            {artists.length > 0 && <><h3 className="lm-lib-section">Your artists</h3><ArtistCards artists={mostPlayed(artists, 8)} nav={nav} row /></>}
            <h3 className="lm-lib-section">Most played</h3>
            <SongRows songs={mostPlayed(songs, 8)} nav={nav} likes={likes} meta="plays" />
          </>
        ) : view === "songs" ? <SongRows songs={sorted(songs)} nav={nav} likes={likes} meta="plays" />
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

/** An artist's page: their picture is their newest cover, then their songs and albums from this PC. */
export const ArtistPage: React.FC<{ artist: LibArtist; likes: LikedSong[]; nav: LibNav; pins: Pin[]; onPin: (p: Pin) => void }> = ({ artist, likes, nav, pins, onPin }) => {
  const pin: Pin = { kind: "artist", name: artist.name };
  const pinned = pins.some((p) => pinId(p) === pinId(pin));
  return (
    <section className="lm-lib lm-artist-page" aria-label={artist.name}>
      <header className="lm-artist-hero">
        {artist.art && <img className="lm-artist-hero-art" src={artist.art} alt="" />}
        <span className="lm-artist-hero-shade" aria-hidden />
        <div className="lm-artist-hero-text">
          <span className="lm-chip"><UserRound size={12} aria-hidden />Artist</span>
          <h1 className="lm-artist-name">{artist.name}</h1>
          <div className="lm-chips">
            <span className="lm-chip">{songsLabel(artist.songs.length)}</span>
            <span className="lm-chip">{playsLabel(artist.plays)}</span>
            <span className="lm-chip">Last played {agoLabel(artist.lastMs)}</span>
          </div>
          <div className="lm-actions"><PinButton pinned={pinned} onPin={() => onPin(pin)} /></div>
        </div>
      </header>
      <div className="lm-lib-body">
        <h3 className="lm-lib-section">Your top songs</h3>
        <SongRows songs={artist.songs.slice(0, 10)} nav={nav} likes={likes} meta="plays" showAlbum />
        {artist.albums.length > 0 && <><h3 className="lm-lib-section">Albums you've played</h3><AlbumCards albums={artist.albums} nav={nav} /></>}
      </div>
    </section>
  );
};

/** An album's page: the cover and its colour, then the songs from it played on this PC. */
export const AlbumPage: React.FC<{ album: LibAlbum; likes: LikedSong[]; nav: LibNav; pins: Pin[]; onPin: (p: Pin) => void }> = ({ album, likes, nav, pins, onPin }) => {
  const pin: Pin = { kind: "album", album: album.album, artist: album.artist };
  const pinned = pins.some((p) => pinId(p) === pinId(pin));
  return (
    <section className="lm-lib lm-album-page" aria-label={album.album}>
      <header className="lm-hero lm-album-hero">
        <Art src={album.art} className="lm-art" />
        <div className="lm-hero-text">
          <h1 className="lm-title">{album.album}</h1>
          <div className="lm-artists"><span className="lm-artist-line"><Credits artist={album.artist} nav={nav} /></span></div>
          <div className="lm-chips">
            <span className="lm-chip"><Disc3 size={12} aria-hidden />Album</span>
            <span className="lm-chip">{songsLabel(album.songs.length)} played</span>
            <span className="lm-chip">{playsLabel(album.plays)}</span>
          </div>
          <div className="lm-actions"><PinButton pinned={pinned} onPin={() => onPin(pin)} /></div>
        </div>
      </header>
      <div className="lm-lib-body">
        <SongRows songs={album.songs} nav={nav} likes={likes} meta="plays" />
        <div className="lm-q-empty">Only songs you played on this PC are here.</div>
      </div>
    </section>
  );
};
