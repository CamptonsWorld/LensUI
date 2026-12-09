// Lens Chat (was Lens Messages): your people, your messengers, your AI agents and your pet in
// one list. Messengers stay their own official apps (Lens reads only the unread count; Matrix
// replies wait for your OK). Plan: docs/plans/lens-chat.md.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import type { Conversation, LensConfig } from "../../types/generated";
import { AppShell } from "../shell/AppShell";
import { coreApp } from "../registry";
import { LensChat } from "../../chat/LensChat";
import { BridgePane } from "../../chat/BridgePane";
import { fromInbox, type Chat } from "../../chat/model";
import { loadChats, saveChats } from "../../chat/store";
import { looksFrom, type ChatLooks } from "../../chat/themes/chatThemes";
import { messagesApi, EVT_UNREAD } from "../../messages/api";
import { quiet } from "../../ui/oops";
import "../../feeds/Feeds.css";
import "../../messages/Messages.css";

const LOOKS_KEY = "lens.chat.looks.v1";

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
  useEffect(() => {
    void messagesApi.inbox().then(setRows).catch(quiet);
    let un: (() => void) | null = null;
    void listen(EVT_UNREAD, () => void messagesApi.inbox().then(setRows).catch(quiet)).then((u) => (un = u));
    return () => un?.();
  }, []);
  const chats = useMemo(() => [...own, ...rows.map(fromInbox)], [own, rows]);
  const onChats = useCallback((next: Chat[]) => {
    const mine = next.filter((c) => c.contact.kind !== "bridge");
    setOwn(mine);
    saveChats(mine);
  }, []);
  return (
    <AppShell app={coreApp("messages")!} config={config} updateConfig={updateConfig}>
      <div className="ca-column lc-host">
        <LensChat
          chats={chats}
          onChats={onChats}
          looks={looks}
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
