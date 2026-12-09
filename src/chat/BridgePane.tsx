// A Lens Messages conversation (a messenger's web-app space, a desktop app, a Matrix room or a
// Beeper chat)
// shown in Lens Chat's right pane. Same rules as before: badge only for web apps, Matrix replies
// go through the approval card. The logic is MessagesPanel's, kept in one place here.
import React, { useEffect, useState } from "react";
import { ConversationView } from "../messages/ConversationView";
import { messagesApi } from "../messages/api";
import type { Conversation } from "../types/generated";
import { browserOpen } from "../browser/api";
import { useAiRequest } from "../ai/client";
import { oops, quiet } from "../ui/oops";
import { useBeeperLines } from "../messages/useBeeper";

export const BridgePane: React.FC<{ row: Conversation; onBack?: () => void }> = ({ row, onBack }) => {
  const ai = useAiRequest();
  const [pending, setPending] = useState<{ id: string; text: string; result?: { ok: boolean; message: string }[] } | null>(null);
  const [caught, setCaught] = useState(false);
  const [sent, setSent] = useState(0);
  const lines = useBeeperLines(row, sent);
  const openApp = (c: Conversation) => void browserOpen(c.url).catch(oops(`open ${c.title}`));
  const catchUp = async (c: Conversation) => {
    const lines: [string, string][] = c.lastPreview ? [[c.title, c.lastPreview]] : [];
    if (!lines.length) return;
    const prompt = await messagesApi.catchUp(c.title, lines);
    setCaught(true);
    await ai.ask({ prompt, context: {}, allow_tools: false });
  };
  const review = async (text: string) => {
    const a = await messagesApi.sendRequest(row.id, text);
    setPending({ id: a.approvalId, text: a.text });
  };
  const approve = async () => {
    if (!pending) return;
    try {
      await messagesApi.approve(pending.id);
      await messagesApi.send(pending.id);
      setPending({ ...pending, result: [{ ok: true, message: "Sent." }] });
      setSent((n) => n + 1);
    } catch (e) {
      setPending({ ...pending, result: [{ ok: false, message: String(e) }] });
    }
  };
  const sentOk = !!pending?.result?.every((r) => r.ok);
  useEffect(() => {
    if (!sentOk) return;
    const t = window.setTimeout(() => setPending(null), 1800);
    return () => window.clearTimeout(t);
  }, [sentOk]);
  const deny = () => {
    if (pending) void messagesApi.deny(pending.id).catch(quiet);
    setPending(null);
  };
  return (
    <section className="lc-convo lc-bridge">
      <ConversationView
        c={row}
        lines={lines}
        catchUp={caught ? ai.text : null}
        onBack={onBack}
        onOpenApp={openApp}
        onCatchUp={(c) => void catchUp(c).catch(oops("catch you up"))}
        onReview={(t) => void review(t).catch(oops("prepare that reply"))}
        pending={pending}
        onApprove={approve}
        onDeny={deny}
      />
    </section>
  );
};
