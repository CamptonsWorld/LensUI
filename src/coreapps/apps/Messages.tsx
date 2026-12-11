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
import { messagesApi, EVT_UNREAD } from "../../messages/api";
import { quiet } from "../../ui/oops";
import "../../feeds/Feeds.css";
import "../../messages/Messages.css";

export const Messages: React.FC<{ config: LensConfig | null; updateConfig: (c: LensConfig) => Promise<void> }> = ({ config, updateConfig }) => {
  const [own, setOwn] = useState<Chat[]>(() => loadChats(Date.now()));
  const [rows, setRows] = useState<Conversation[]>([]);
  useEffect(() => {
    void messagesApi.inbox().then(setRows).catch(quiet);
    // Unsubscribes even when the app closes before the subscription is ready.
    const un = listen(EVT_UNREAD, () => void messagesApi.inbox().then(setRows).catch(quiet));
    return () => {
      un.then((f) => f()).catch(quiet);
    };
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
          renderBridge={(c, back) => {
            const row = rows.find((r) => `inbox:${r.id}` === c.id);
            return row ? <BridgePane row={row} onBack={back} /> : null;
          }}
        />
      </div>
    </AppShell>
  );
};
