// Lens Chat (was Lens Messages): your people, your messengers, your AI agents and your pet in
// one list. Messengers stay their own official apps (Lens reads only the unread count; Matrix
// replies wait for your OK). Plan: docs/plans/lens-chat.md.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import type { Conversation, LensConfig } from "../../types/generated";
import { AppShell } from "../shell/AppShell";
import { coreApp } from "../registry";
import { LensChat } from "../../chat/LensChat";
import { BridgePane } from "../../chat/BridgePane";
import { fromInbox, type Chat } from "../../chat/model";
import { chooseChats, loadChats, saveChats } from "../../chat/store";
import { readDiskChats, writeDiskChats } from "../../chat/disk";
import { lensChatKeys } from "../../chat/keysLive";
import { looksFrom, type ChatLooks } from "../../chat/themes/chatThemes";
import { messagesApi, EVT_UNREAD } from "../../messages/api";
import { useBeeperSync } from "../../messages/useBeeper";
import { quiet } from "../../ui/oops";
import "../../feeds/Feeds.css";
import "../../messages/Messages.css";

const LOOKS_KEY = "lens.chat.looks.v1";
/** Lens Studio emits this after Apply, with the whole looks object, so an open chat changes at once. */
export const EVT_LOOKS = "lens://chat-looks-changed";

export const Messages: React.FC<{ config: LensConfig | null; updateConfig: (c: LensConfig) => Promise<void> }> = ({ config, updateConfig }) => {
  const [own, setOwn] = useState<Chat[]>(() => loadChats(Date.now()));
  const [looks, setLooks] = useState<ChatLooks>(() => {
    try {
      return looksFrom(JSON.parse(localStorage.getItem(LOOKS_KEY) ?? "null"));
    } catch {
      return looksFrom(null);
    }
  });
  const [rows, setRows] = useState<Conversation[]>([]);
  useBeeperSync();
  useEffect(() => {
    void messagesApi.inbox().then(setRows).catch(quiet);
    // Unsubscribes even when the app closes before the subscription is ready.
    const un = listen(EVT_UNREAD, () => void messagesApi.inbox().then(setRows).catch(quiet));
    return () => {
      un.then((f) => f()).catch(quiet);
    };
  }, []);
  const chats = useMemo(() => [...own, ...rows.map(fromInbox)], [own, rows]);
  // The chats on disk are the ones that last; the window's own copy only draws the list at once.
  // A change made before the file answers wins over the file.
  const touched = useRef(false);
  useEffect(() => {
    let live = true;
    void readDiskChats().then((disk) => {
      if (!live || touched.current || disk === undefined) return;
      const pick = chooseChats(disk, own);
      if (pick.migrate) writeDiskChats(pick.chats, true);
      else {
        setOwn(pick.chats);
        saveChats(pick.chats);
      }
    });
    return () => {
      live = false;
    };
    // Once, on open: `own` here is the list drawn from the window's copy.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const onChats = useCallback((next: Chat[]) => {
    const mine = next.filter((c) => c.contact.kind !== "bridge");
    touched.current = true;
    setOwn(mine);
    saveChats(mine);
    writeDiskChats(mine);
  }, []);
  // Looks changed somewhere else (Lens Studio, another Lens Chat window): take them in without a reopen.
  useEffect(() => {
    let un: (() => void) | undefined;
    void listen<unknown>(EVT_LOOKS, (e) => setLooks(looksFrom(e.payload))).then((u) => (un = u)).catch(quiet);
    const onStorage = (e: StorageEvent) => {
      if (e.key !== LOOKS_KEY || !e.newValue) return;
      try {
        setLooks(looksFrom(JSON.parse(e.newValue)));
      } catch {
        quiet(); // half-written value: the next change brings a whole one
      }
    };
    window.addEventListener("storage", onStorage);
    return () => (un?.(), window.removeEventListener("storage", onStorage));
  }, []);

  return (
    <AppShell app={coreApp("messages")!} config={config} updateConfig={updateConfig}>
      <div className="ca-column lc-host">
        <LensChat
          chats={chats}
          onChats={onChats}
          looks={looks}
          keys={lensChatKeys}
          onLooks={(next) => {
            setLooks(next);
            try {
              localStorage.setItem(LOOKS_KEY, JSON.stringify(next));
            } catch {
              /* storage full: the look lasts until the window closes */
            }
          }}
          renderBridge={(c, back) => {
            const row = rows.find((r) => `inbox:${r.id}` === c.id);
            return row ? <BridgePane row={row} onBack={back} /> : null;
          }}
        />
      </div>
    </AppShell>
  );
};
