// Lens Buddy studio: things to say to it. A press puts one in the talk box, to send or to change first.
import React from "react";
import { Button } from "../../ui";

export const Sayings: React.FC<{ label: string; list: readonly string[]; onTry: (say: string) => void }> = ({ label, list, onTry }) => (
  <div className="bst-try" role="group" aria-label={label}>
    {list.map((say) => (
      <Button key={say} size="sm" onClick={() => onTry(say)}>
        {say}
      </Button>
    ))}
  </div>
);
