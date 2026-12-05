// The new tab's centre search: one inlaid box, drawn like the top address bar (newTab.css
// .lb-newtab-search). Kept as its own small component so a richer box (instant answers and
// autocomplete) can take its place without touching the rest of the page.
import { useRef } from "react";
import { Search } from "lucide-react";
import { Key } from "./ApprovalCard";

export function NewTabSearch({ onGo }: { onGo(input: string): void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <form
      className="lb-newtab-search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        const q = input.current?.value.trim();
        if (q) onGo(q);
      }}
    >
      <Search size={18} className="lb-newtab-search-icon" aria-hidden />
      <input ref={input} name="q" placeholder="Search or enter an address" aria-label="Search or enter an address" autoComplete="off" spellCheck={false} />
      <Key k="⏎" />
    </form>
  );
}
