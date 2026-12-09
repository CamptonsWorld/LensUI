// Lens playlists and folders (src/music/playlists.ts): kept on this PC, made of songs Lens saw.
import { describe, expect, test } from "bun:test";
import {
  addSongs, createFolder, createPlaylist, moveSong, moveToFolder, nextName, openPlace, openTarget, parseStore, removeFolder,
  removePlaylist, removeSong, renamePlaylist, restorePlaylist, toggleFolder, type PlStore,
} from "../music/playlists";

const song = (title: string, artist = "Mira Vale", source = "Spotify") => ({ title, artist, album: "", source, art: null, durationMs: 1000 });
const empty: PlStore = { playlists: [], folders: [] };

describe("Lens playlists", () => {
  test("a new playlist gets a name that doesn't clash", () => {
    const [a] = createPlaylist(empty);
    const [b] = createPlaylist(a);
    expect(b.playlists.map((p) => p.name)).toEqual(["New playlist 2", "New playlist"]);
    expect(nextName(b)).toBe("New playlist 3");
  });

  test("adding skips songs already there, ignoring case", () => {
    const [s, id] = createPlaylist(empty, { name: "Night drive" });
    const [s2, n] = addSongs(s, id, [song("Glass Canyon"), song("glass canyon", "MIRA VALE"), song("Lantern")]);
    expect(n).toBe(2);
    expect(s2.playlists[0].songs.map((x) => x.title)).toEqual(["Glass Canyon", "Lantern"]);
  });

  test("songs move, come out, and a blank rename keeps the old name", () => {
    const [s, id] = createPlaylist(empty, { name: "A" });
    let st = addSongs(s, id, [song("1"), song("2"), song("3")])[0];
    st = moveSong(st, id, 0, 2);
    expect(st.playlists[0].songs.map((x) => x.title)).toEqual(["2", "3", "1"]);
    st = removeSong(st, id, 1);
    expect(st.playlists[0].songs.map((x) => x.title)).toEqual(["2", "1"]);
    expect(renamePlaylist(st, id, "   ").playlists[0].name).toBe("A");
  });

  test("removing a folder keeps its playlists; Undo puts a deleted playlist back in place", () => {
    const [s, fid] = createFolder(empty, "Moods");
    const [s2, a] = createPlaylist(s, { name: "A", folder: fid });
    const [s3, b] = createPlaylist(s2, { name: "B" });
    expect(toggleFolder(s3, fid).folders[0].open).toBe(false);
    const out = removeFolder(s3, fid);
    expect(out.folders).toEqual([]);
    expect(out.playlists.find((p) => p.id === a)?.folder).toBeNull();
    const gone = s3.playlists.find((p) => p.id === a)!;
    const back = restorePlaylist(removePlaylist(s3, a), gone, 1);
    expect(back.playlists.map((p) => p.id)).toEqual([b, a]);
    expect(moveToFolder(s3, b, "nope").playlists.find((p) => p.id === b)?.folder).toBeNull();
  });

  test("a damaged save never breaks Music", () => {
    expect(parseStore("not json")).toEqual(empty);
    const s = parseStore(JSON.stringify({ folders: [{ id: "f", name: "" }], playlists: [{ id: "p", name: "", folder: "f", cover: "javascript:x", songs: [{ title: "" }, { title: "Ok", uri: "spotify:track:abc" }, { title: "Bad", uri: "http://x" }] }] }));
    expect(s.folders).toEqual([]);
    expect(s.playlists[0]).toMatchObject({ name: "Playlist", folder: null, cover: null });
    expect(s.playlists[0].songs.map((x) => [x.title, x.uri])).toEqual([["Ok", "spotify:track:abc"], ["Bad", undefined]]);
  });

  test("Open goes back to where a song played", () => {
    expect(openTarget(song("Glass Canyon"))).toBe("spotify:search:Glass%20Canyon%20Mira%20Vale");
    expect(openTarget(song("X", "Y", "Apple Music"))).toStartWith("https://music.apple.com/search?term=");
    expect(openTarget(song("X", "Y", "Microsoft Edge"))).toStartWith("https://music.youtube.com/search?q=");
    expect(openPlace("Google Chrome")).toBe("YouTube Music");
  });
});
