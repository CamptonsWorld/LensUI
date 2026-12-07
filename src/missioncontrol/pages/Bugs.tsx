import React, { useEffect, useMemo, useState } from "react";
import { call, gh, R, stateGet, stateSet } from "../api";
import { L } from "../loaders";
import { filterInbox, fromBrain, fromCrashes, fromIssues, mergeInbox, type InboxItem, type InboxKind } from "../model/inbox";
import type { Decisions } from "../model/suggestions";
import { actionFor, buttonText, queue, reasonFrom, type FeedbackItem } from "../model/verdict";
import { Btn, LoadState, Muted, Page, Pill, Section, useConfirm, useLoad, refreshAll } from "../ui";
import { toast } from "../../ui";

const SEV_TONE = { Critical: "bad", High: "bad", Medium: "warn", Low: "muted", "?": "muted" } as const;
const KIND_LABEL: Record<InboxKind, string> = { issue: "GitHub", brain: "BUGS.md", crash: "Crash" };

type View = "needs" | "waiting" | "done" | "all";
const VIEW_LABEL: Record<View, string> = { needs: "Needs you", waiting: "Being read", done: "Decided", all: "Everything" };

/** Feedback: Claude's verdict on each report, waiting for Campton's agree or overrule. "Everything" is
 *  the full inbox (GitHub, BUGS.md, crash reports on this PC). */
export function Bugs() {
  const fb = useLoad("feedback", L.feedback);
  const [view, setView] = useState<View>("needs");
  const q = useMemo(() => queue(fb.data?.issues ?? []), [fb.data]);
  const counts: Record<View, number | null> = { needs: q.needsYou.length, waiting: q.waiting.length, done: q.done.length, all: null };
  return (
    <Page title="Feedback" sub="Every report is read by Claude within a minute. Agree or overrule what it decided." actions={<Btn onClick={refreshAll}>Refresh</Btn>}>
      <div className="mc-filters" role="toolbar" aria-label="Feedback views">
        <div className="mc-seg" role="radiogroup" aria-label="View">
          {(Object.keys(VIEW_LABEL) as View[]).map((v) => (
            <button key={v} type="button" role="radio" aria-checked={view === v} data-weight="medium" className={view === v ? "is-on" : ""} onClick={() => setView(v)}>
              {VIEW_LABEL[v]}{counts[v] ? <span className="mc-count">{counts[v]}</span> : null}
            </button>
          ))}
        </div>
      </div>
      {view === "all" ? <Inbox /> : (
        <LoadState load={fb}>
          {() => <Queue items={view === "needs" ? q.needsYou : view === "waiting" ? q.waiting : q.done} view={view} />}
        </LoadState>
      )}
      {fb.data?.offline ? <p className="mc-foot">Offline: reports are from the cache.</p> : null}
    </Page>
  );
}

const SEVERITY_TONE = { high: "bad", medium: "warn", low: "muted" } as const;
const EMPTY: Record<Exclude<View, "all">, string> = { needs: "Nothing needs you. Every report is decided.", waiting: "Nothing waiting to be read.", done: "Nothing decided yet." };

function Queue({ items, view }: { items: FeedbackItem[]; view: Exclude<View, "all"> }) {
  const [sel, setSel] = useState<number | null>(null);
  const current = items.find((i) => i.number === sel) ?? items[0];
  if (!items.length) return <p className="mc-empty mc-fb-empty">{EMPTY[view]}</p>;
  return (
    <div className="mc-split">
      <ul className="mc-list mc-scroll" role="listbox" aria-label="Reports">
        {items.map((i) => (
          <li key={i.number}>
            <button type="button" role="option" aria-selected={current?.number === i.number} data-weight="light" className={`mc-row is-button ${current?.number === i.number ? "is-on" : ""}`} onClick={() => setSel(i.number)}>
              <Pill tone={i.verdict === "approved" ? "ok" : i.verdict === "declined" ? "bad" : "muted"}>{i.verdict === "approved" ? "Yes" : i.verdict === "declined" ? "No" : "…"}</Pill>
              <span className="mc-row-main">
                <span className="mc-mono">#{i.number}</span> {i.title}
              </span>
              <Muted>{i.kind === "idea" ? "Idea" : i.kind === "bug" ? "Bug" : "Feedback"}</Muted>
            </button>
          </li>
        ))}
      </ul>
      {current ? <Decide key={current.number} item={current} /> : null}
    </div>
  );
}

function Decide({ item }: { item: FeedbackItem }) {
  const confirm = useConfirm();
  const [why, setWhy] = useState<{ reason: string; note: string } | null>(null);
  const [noNote, setNoNote] = useState(false);
  useEffect(() => {
    let live = true;
    setNoNote(false);
    gh<{ body?: string | null }[]>(`${R}/issues/${item.number}/comments?per_page=50`)
      .then((a) => { const r = reasonFrom(Array.isArray(a.data) ? a.data : []); if (live) setWhy(r ? { reason: r.reason, note: r.note } : null); })
      .catch(() => { if (live) setNoNote(true); });
    return () => { live = false; };
  }, [item.number]);
  const text = buttonText(item);
  const act = (choice: "agree" | "overrule") => confirm(actionFor(item, choice), refreshAll);
  return (
    <div className="mc-detail mc-fb" aria-label={`Report #${item.number}`}>
      <div className="mc-detail-head">
        {item.severity ? <Pill tone={SEVERITY_TONE[item.severity]}>{item.severity}</Pill> : null}
        <h2 className="mc-detail-title">#{item.number} {item.title}</h2>
      </div>
      <p className="mc-muted">{[item.kind === "idea" ? "Idea" : item.kind === "bug" ? "Bug" : "Feedback", item.area, item.at, item.duplicate ? "possible duplicate" : "", item.needsInfo ? "needs more info" : ""].filter(Boolean).join(" · ")}</p>
      {item.body ? <p className="mc-body mc-fb-body">{item.body}</p> : null}
      {item.verdict !== "waiting" ? (
        <div className={`mc-fb-verdict is-${item.verdict}`}>
          <p className="mc-fb-verdict-h">Claude says {item.verdict === "approved" ? "yes" : "no"}{why?.reason ? `: ${why.reason}` : "."}</p>
          {why?.note ? <p className="mc-muted">Told the sender: “{why.note}”</p> : null}
          {noNote ? <p className="mc-muted">Couldn't load Claude's note. Open it on GitHub to read it.</p> : null}
        </div>
      ) : <p className="mc-muted">Not read yet. It usually takes a minute.</p>}
      {!item.decided && item.verdict !== "waiting" ? (
        <div className="mc-actions">
          <Btn weight="heavy" onClick={() => act("agree")}>{text.agree}</Btn>
          <Btn onClick={() => act("overrule")}>{text.overrule}</Btn>
        </div>
      ) : null}
      {item.url ? <a className="mc-link" href={item.url} target="_blank" rel="noreferrer">Open on GitHub</a> : null}
    </div>
  );
}

/** The full inbox (was the whole Bugs page): GitHub issues, BUGS.md rows and crash reports on this PC. */
function Inbox() {
  const issues = useLoad("issues", L.issues);
  const docs = useLoad("docs", L.docs);
  const local = useLoad("local", L.local);
  const [kind, setKind] = useState<InboxKind | "all">("all");
  const [openOnly, setOpenOnly] = useState(true);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const all = useMemo(() => mergeInbox(fromIssues(issues.data?.issues ?? []), fromBrain(docs.data?.bugs ?? []), fromCrashes(local.data?.crashReports ?? [])), [issues.data, docs.data, local.data]);
  const shown = filterInbox(all, { kind, open: openOnly ? true : undefined, q });
  const current = all.find((i) => i.id === sel) ?? shown[0];
  return (
    <>
      <div className="mc-filters" role="toolbar" aria-label="Filter bugs">
        <div className="mc-seg" role="radiogroup" aria-label="Source">
          {(["all", "issue", "brain", "crash"] as const).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} data-weight="medium" className={kind === k ? "is-on" : ""} onClick={() => setKind(k)}>
              {k === "all" ? "All" : KIND_LABEL[k]}
            </button>
          ))}
        </div>
        <label className="mc-check">
          <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} /> Open only
        </label>
        <input className="mc-input mc-search" type="search" aria-label="Search bugs" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} data-mc-search />
        <Muted>{shown.length} shown</Muted>
      </div>
      <LoadState load={docs}>
        {() => (
          <div className="mc-split">
            <ul className="mc-list mc-scroll" role="listbox" aria-label="Bugs">
              {shown.map((i) => (
                <li key={i.id}>
                  <button type="button" role="option" aria-selected={current?.id === i.id} data-weight="light" className={`mc-row is-button ${current?.id === i.id ? "is-on" : ""}`} onClick={() => setSel(i.id)}>
                    <Pill tone={SEV_TONE[i.severity]}>{i.severity}</Pill>
                    <span className="mc-row-main">
                      <span className="mc-mono">{i.ref}</span> {i.title}
                    </span>
                    <Muted>{KIND_LABEL[i.kind]}{i.open ? "" : " · closed"}</Muted>
                  </button>
                </li>
              ))}
              {!shown.length ? <li className="mc-empty">Nothing matches.</li> : null}
            </ul>
            {current ? <Triage key={current.id} item={current} /> : null}
          </div>
        )}
      </LoadState>
      {issues.data?.offline ? <p className="mc-foot">Offline: issues are from the cache.</p> : null}
    </>
  );
}

function Triage({ item }: { item: InboxItem }) {
  const confirm = useConfirm();
  const [labels, setLabels] = useState("");
  const [note, setNote] = useState("");
  const [pr, setPr] = useState("");
  const [crash, setCrash] = useState<string | null>(null);
  const queue = async () => {
    const d = (await stateGet<Decisions>("decisions").catch(() => ({}))) as Decisions;
    const id = `bug:${item.ref}`;
    await stateSet("decisions", { ...d, [id]: { state: "accepted", at: new Date().toISOString().slice(0, 10), title: `Fix ${item.ref}: ${item.title}` } });
    toast("Queued for the next wave. Publish the queue from Suggestions.", { kind: "success" });
  };
  return (
    <div className="mc-detail" aria-label={`Bug ${item.ref}`}>
      <div className="mc-detail-head">
        <Pill tone={SEV_TONE[item.severity]}>{item.severity}</Pill>
        <h2 className="mc-detail-title">
          {item.ref} {item.title}
        </h2>
      </div>
      <p className="mc-body">{item.detail || "No details."}</p>
      {item.labels.length ? <p className="mc-body">Labels: {item.labels.join(", ")}</p> : null}
      <div className="mc-actions">
        <Btn onClick={queue}>Queue for next wave</Btn>
        {item.kind === "crash" ? <Btn onClick={() => call<string>("mc_crash", { name: item.ref }).then(setCrash).catch((e) => toast(String(e), { kind: "error" }))}>Show report</Btn> : null}
      </div>
      {crash ? <pre className="mc-pre">{crash}</pre> : null}
      {item.kind === "issue" && item.number ? (
        <>
          <Section title="Label">
            <div className="mc-actions">
              <input className="mc-input" aria-label="Labels, comma separated" placeholder="high, dock" value={labels} onChange={(e) => setLabels(e.target.value)} />
              <Btn disabled={!labels.trim()} onClick={() => confirm({ kind: "label", issue: item.number!, labels: labels.split(",").map((s) => s.trim()).filter(Boolean) }, () => setLabels(""))}>
                Add labels…
              </Btn>
            </div>
          </Section>
          <Section title="Link a PR">
            <div className="mc-actions">
              <input className="mc-input" aria-label="PR number" inputMode="numeric" placeholder="PR number" value={pr} onChange={(e) => setPr(e.target.value.replace(/\D/g, ""))} />
              <Btn disabled={!pr} onClick={() => confirm({ kind: "comment", issue: item.number!, body: `Tracked in #${pr}.` }, () => setPr(""))}>
                Comment "Tracked in #{pr || "…"}"…
              </Btn>
            </div>
          </Section>
          {item.open ? (
            <Section title="Close">
              <textarea className="mc-input mc-textarea" aria-label="Closing note" placeholder="Fixed in #120 — thanks for the report." value={note} onChange={(e) => setNote(e.target.value)} />
              <div className="mc-actions">
                <Btn weight="heavy" variant="danger" onClick={() => confirm({ kind: "close", issue: item.number!, note, notPlanned: false }, refreshAll)}>
                  Close as fixed…
                </Btn>
                <Btn onClick={() => confirm({ kind: "close", issue: item.number!, note, notPlanned: true }, refreshAll)}>Close as not planned…</Btn>
              </div>
            </Section>
          ) : null}
        </>
      ) : null}
      {item.kind === "brain" ? <p className="mc-muted">BUGS.md rows change through a PR. Queue it, or open BUGS.md in Brain.</p> : null}
    </div>
  );
}
