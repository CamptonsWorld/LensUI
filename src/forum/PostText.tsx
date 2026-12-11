// Draws the forum's markup tree (markup.ts). Every node is a React element built here, so text a
// person typed is only ever text. Links open through `onLink` (Lens Browser), never in this window.
import React from "react";
import { parse, type Block, type Inline } from "./markup";

const Inl: React.FC<{ nodes: Inline[]; onLink: (href: string) => void; onMention?: (short: string) => void }> = ({ nodes, onLink, onMention }) => (
  <>
    {nodes.map((n, i) => {
      switch (n.t) {
        case "text":
          return <React.Fragment key={i}>{n.text}</React.Fragment>;
        case "bold":
          return <strong key={i}><Inl nodes={n.children} onLink={onLink} onMention={onMention} /></strong>;
        case "italic":
          return <em key={i}><Inl nodes={n.children} onLink={onLink} onMention={onMention} /></em>;
        case "strike":
          return <s key={i}><Inl nodes={n.children} onLink={onLink} onMention={onMention} /></s>;
        case "code":
          return <code key={i}>{n.text}</code>;
        case "link":
          return (
            <a key={i} href={n.href} rel="noreferrer noopener" onClick={(e) => (e.preventDefault(), onLink(n.href))}>
              <Inl nodes={n.children} onLink={onLink} onMention={onMention} />
            </a>
          );
        case "mention":
          return (
            <button key={i} type="button" className="lf-mention" data-weight="light" onClick={() => onMention?.(n.short)}>
              @{n.short}
            </button>
          );
      }
    })}
  </>
);

const Blk: React.FC<{ block: Block; onLink: (href: string) => void; onMention?: (short: string) => void }> = ({ block, onLink, onMention }) => {
  const inl = (nodes: Inline[]) => <Inl nodes={nodes} onLink={onLink} onMention={onMention} />;
  switch (block.t) {
    case "p":
      return <p>{inl(block.children)}</p>;
    case "h":
      return block.level === 2 ? <h3>{inl(block.children)}</h3> : <h4>{inl(block.children)}</h4>;
    case "quote":
      return <blockquote>{block.blocks.map((b, i) => <Blk key={i} block={b} onLink={onLink} onMention={onMention} />)}</blockquote>;
    case "list": {
      const items = block.items.map((it, i) => <li key={i}>{inl(it)}</li>);
      return block.ordered ? <ol>{items}</ol> : <ul>{items}</ul>;
    }
    case "pre":
      return <pre tabIndex={0}><code>{block.text}</code></pre>;
    case "rule":
      return <hr />;
  }
};

export const Markup: React.FC<{ source: string; onLink: (href: string) => void; onMention?: (short: string) => void }> = React.memo(({ source, onLink, onMention }) => (
  <div className="lf-markup">
    {parse(source).map((b, i) => <Blk key={i} block={b} onLink={onLink} onMention={onMention} />)}
  </div>
));
