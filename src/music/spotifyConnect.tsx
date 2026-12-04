// Connect Spotify (Settings › Music, optional and for developers only): the sign-in flow.
// Lens binds the sign-in port before the browser opens, so a busy port is reported here in plain
// words (or a fallback port is used and named) instead of the sign-in just never arriving.
import React, { useCallback, useState } from "react";
import { openExternal } from "../ai/open";
import { music, type SpotifyStatus } from "./api";
import { connectError } from "./model";

export const DEFAULT_REDIRECTS = ["http://127.0.0.1:43117/callback", "http://127.0.0.1:43118/callback", "http://127.0.0.1:43119/callback"];

export function useSpotifyConnect(onConnected?: (s: SpotifyStatus) => void) {
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const connect = useCallback(async (clientId: string) => {
    setError(null);
    setNotice(null);
    try {
      const begin = await music.spotifyBegin(clientId.trim());
      setNotice(begin.notice ?? null);
      setConnecting(true);
      openExternal(begin.url);
      await music.spotifyFinish();
      setNotice(null);
      onConnected?.(await music.spotifyStatus());
    } catch (e) {
      setError(connectError(e));
    } finally {
      setConnecting(false);
    }
  }, [onConnected]);
  return { connecting, error, notice, connect };
}

/** The redirect addresses to register, the usual one first. */
export const RedirectList: React.FC<{ uris: string[] }> = ({ uris }) => (
  <>
    <span className="lm-mono">{uris[0]}</span>
    {uris.length > 1 && (
      <span> (optional, used only when that port is busy: {uris.slice(1).map((u, i) => <React.Fragment key={u}>{i > 0 && ", "}<span className="lm-mono">{u}</span></React.Fragment>)})</span>
    )}
  </>
);
