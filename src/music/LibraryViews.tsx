// Lens Music's library views on the stage: Home, Songs, Albums, Artists, and an artist's or an
// album's own page. Built from this PC's listening (library.ts); with "Fill in artist and album
// pages" on, open music databases add photos, bios, years and full track lists (catalog.ts).
// Nothing here needs a music service account. docs/plans/lens-music.md §Library.
import { dragSong, songFromLib } from "./PlaylistViews";
import React from "react";
import { ArrowDownUp, Disc3, Heart, Music2, Pin as PinIcon, PinOff, Sparkles, UserRound } from "lucide-react";
import { formatTime } from "./model";
import { libraryAlbums, libraryArtists, mostPlayed, pinId, type LibAlbum, type LibArtist, type LibSong, type Pin } from "./library";
import { isLiked, type LikedSong } from "./localLikes";
import { albumLength, albumRows, artistFacts, discography, useAlbumInfo, useArtistInfo, useCover, type Discography } from "./catalog";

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
      <div key={s.key} role="listitem" className="lm-row" {...dragSong(songFromLib(s))}>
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
  const count = view === "songs" ? songsLabel(songs.length) : view === "albums" ? `${albums.length} ${albums.length === 1 ? "album" : "albums"}` : view === "artists" ? `${artists.length} ${artists.length === 1 ? "artist" : "artists"}` : "From the last 100 songs played on this PC";
  return (
    <section className="lm-lib" aria-label={title}>
      <header className="lm-lib-head">
        <h2 className="lm-lib-title">{title}</h2>
        <span className="lm-lib-count">{count}</span>
        <span className="lm-spacer" />
        {view !== "home" && (
          <button type="button" data-weight="light" className="lm-tool is-bare" aria-label={az ? "Sort by most recent" : "Sort A to Z"} data-tip={az ? "Sort by most recent" : "Sort A to Z"} onClick={() => setAz(!az)}><ArrowDownUp size={16} /></button>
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
export const ArtistPage: React.FC<{ artist: LibArtist; likes: LikedSong[]; nav: LibNav; pins: Pin[]; onPin: (p: Pin) => void } & CatalogProps> = ({ artist, likes, nav, pins, onPin, catalog, onCatalog, open }) => {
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
            {artist.plays > 0 && <span className="lm-chip">{playsLabel(artist.plays)}</span>}
            {artist.lastMs > 0 && <span className="lm-chip">Last played {agoLabel(artist.lastMs)}</span>}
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
        {artist.songs.length > 0 && <><h3 className="lm-lib-section">Your top songs</h3><SongRows songs={artist.songs.slice(0, 10)} nav={nav} likes={likes} meta="plays" showAlbum /></>}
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
export const AlbumPage: React.FC<{ album: LibAlbum; likes: LikedSong[]; nav: LibNav; pins: Pin[]; onPin: (p: Pin) => void } & CatalogProps> = ({ album, likes, nav, pins, onPin, catalog, onCatalog, open }) => {
  const pin: Pin = { kind: "album", album: album.album, artist: album.artist };
  const pinned = pins.some((p) => pinId(p) === pinId(pin));
  const info = useAlbumInfo(album.album, album.artist, catalog);
  const got = info && info !== "loading" && info.found ? info : null;
  const cover = useCover(album.art ? null : got?.mbid, catalog);
  const rows = got && got.tracks.length > 0 ? albumRows(got.tracks, album.songs) : null;
  const multiDisc = (got?.discs ?? 0) > 1;
  return (
    <section className="lm-lib lm-album-page" aria-label={album.album}>
      <header className="lm-hero lm-album-hero">
        <Art src={album.art ?? cover} className="lm-art" />
        <div className="lm-hero-text">
          <h1 className="lm-title">{album.album}</h1>
          <div className="lm-artists"><span className="lm-artist-line"><Credits artist={album.artist} nav={nav} /></span></div>
          <div className="lm-chips">
            <span className="lm-chip"><Disc3 size={12} aria-hidden />{got?.kind || "Album"}</span>
            {got?.year && <span className="lm-chip">{got.year}</span>}
            {got && got.tracks.length > 0 && <span className="lm-chip">{albumLength(got.tracks)}</span>}
            {album.songs.length > 0 && <span className="lm-chip">{songsLabel(album.songs.length)} played</span>}
            {album.plays > 0 && <span className="lm-chip">{playsLabel(album.plays)}</span>}
          </div>
          <div className="lm-actions"><PinButton pinned={pinned} onPin={() => onPin(pin)} /></div>
        </div>
      </header>
      <div className="lm-lib-body">
        {info === "loading" && <Loading />}
        {!catalog && <FillIn what="album" onCatalog={onCatalog} />}
        {rows ? (
          <>
            <div className="lm-list-rows lm-lib-rows lm-cat-tracks" role="list">
              {rows.map((r, i) => (
                <React.Fragment key={`${r.disc}-${r.n}-${i}`}>
                  {multiDisc && r.n === 1 && r.disc > 0 && <div className="lm-cat-disc">Disc {r.disc}</div>}
                  {r.disc === 0 && (i === 0 || rows[i - 1].disc !== 0) && <div className="lm-cat-disc">Also played from this album</div>}
                  <div role="listitem" className={`lm-row${r.song ? " is-played" : " is-unplayed"}`}>
                    <span className="lm-row-i lm-mono">{r.n || ""}</span>
                    <span className="lm-row-title">{r.title}{r.song && isLiked(likes, r.song.title, r.song.artist) && <Heart size={12} fill="currentColor" className="lm-row-heart" aria-label="Liked" />}</span>
                    <span className="lm-row-meta">{r.song ? <><b>{playsLabel(r.song.plays)}</b><span>{agoLabel(r.song.lastMs)}</span></> : null}</span>
                    <span className="lm-row-dur lm-mono">{r.lengthMs > 0 ? formatTime(r.lengthMs) : ""}</span>
                  </div>
                </React.Fragment>
              ))}
            </div>
            <div className="lm-q-empty">Track list from <Source url={got?.sourceUrl ?? ""} open={open}>MusicBrainz</Source>. Songs you played on this PC are bright.</div>
          </>
        ) : (
          <>
            {album.songs.length > 0 && <SongRows songs={album.songs} nav={nav} likes={likes} meta="plays" />}
            <div className="lm-q-empty">{info && info !== "loading" && info.note && !info.off ? info.note : "Only songs you played on this PC are here."}</div>
          </>
        )}
      </div>
    </section>
  );
};
