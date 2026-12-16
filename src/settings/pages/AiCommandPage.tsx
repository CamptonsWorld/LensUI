import React from "react";
import { invoke } from "@tauri-apps/api/core";
import { AiCard } from "../../components/AiCard";
import { CommandCard } from "../../components/CommandCard";
import { ClipboardCard } from "../../components/ClipboardCard";
import { ConnectionsCard } from "../../bridge/ConnectionsCard";
import { ConnectClaudeCard } from "../../bridge/ConnectClaudeCard";
import { BridgeInbox } from "../../bridge/BridgeInbox";
import { TranscriptionCard } from "../../media/TranscriptionCard";
import { McpCard } from "../../components/McpCard";
import { AgentsPane } from "../../components/AgentsPane";
import { MagicCard } from "../../components/MagicCard";
import { SelectionBarCard } from "../../magic/selection/SelectionBarCard";
import { ContextMenuCard } from "../../context/ContextMenuCard";
import { PackEditor } from "../../context/PackEditor";
import { ClipperCard } from "../../context/templates/ClipperCard";
import { PermissionsCard } from "../../approval/PermissionsCard";
import { AgentSafetyCard } from "../../agentsafe/AgentSafetyCard";
import { GuideCard } from "../../components/GuideCard";
import { BrowserCard } from "../../components/BrowserCard";
import { SnipCard } from "../../components/SnipCard";
import { PresenceCard } from "../../presence/PresenceCard";
import { Section, StateNote } from "../ui/primitives";
import { SectionGroup } from "../ui/SectionGroup";
import type { PageProps } from "./common";
import { oops } from "../../ui/oops";
import { effectiveMode } from "../simple/mode";
import { MeetMagic } from "../../lensmagic/MeetMagic";
import { engineLabel } from "../../lensmagic/engine";
import { openSettingsAt } from "../../update/useLensUpdate";
import { AgentLook, LivingNotes, MagicStudio } from "../../lensmagic/MagicStudio";

/** The expert sections: for AI apps that connect to Lens, and for people who tune how it acts. */
export const MAGIC_EXPERT_SECTIONS = ["connections", "mcp", "permissions", "safety", "presence", "agents", "packs", "rightclick", "transcription"] as const;

/** Lens › Lens Magic (docs/LENS_MAGIC.md), in three groups so the page reads top down: start here
 *  (what it is, which AI answers), everyday (the places Magic shows up), then the expert sections
 *  under one row that is closed in Simple mode. Agents used to be a separate tab; it's a section. */
export const AiCommandPage: React.FC<PageProps> = ({ section, config, updateConfig }) => (
  <>
    <SectionGroup id="start" title="Start here">
      <Section id="meet" title="Meet Lens Magic" summary="Helpful everywhere · any model · local by default · no telemetry" defaultOpen={!section || section === "meet"} forceOpen={section === "meet"}>
        <MeetMagic engine={engineLabel(config?.ai)} onPickEngine={() => void openSettingsAt("ai#engine")} />
      </Section>
      <BridgeInbox />
      <Section id="claude" title="Connect Claude" summary="Claude Desktop and Claude Code, one click each" defaultOpen={section === "claude"} forceOpen={section === "claude"}>
        <ConnectClaudeCard config={config} updateConfig={updateConfig} />
      </Section>
      <Section id="engine" title="AI engine" summary="Claude, OpenAI, Gemini, local models and more · privacy · keys" forceOpen={section === "engine"}>
        <AiCard onTryIt={() => invoke("show_command_cmd", { payload: { layout: "full" } }).catch(oops("open Command"))} />
      </Section>
    </SectionGroup>
    <SectionGroup id="everyday" title="Everyday">
      <StateNote
        kind="info"
        action={
          <button type="button" data-weight="medium" className="cc-btn cc-btn-ghost" onClick={() => void openSettingsAt("handsfree#voice")}>
            Open Voice
          </button>
        }
      >
        Voice is in Settings › Hands-free now, beside camera gestures.
      </StateNote>
      <Section id="command" title="Lens Command" summary="Hotkey, Mini, slash commands" defaultOpen={section === "command"} forceOpen={section === "command"}>
        <CommandCard config={config} onUpdateConfig={updateConfig} />
      </Section>
      <Section id="magic" title="Magic right-click" summary="Ctrl+Alt+right-click anywhere" defaultOpen={section === "magic"} forceOpen={section === "magic"}>
        <MagicCard config={config} />
      </Section>
      <Section id="selectionbar" title="Selection bar" summary="Select text → Copy, Search, Ask Lens, your actions" defaultOpen={section === "selectionbar"} forceOpen={section === "selectionbar"}>
        <SelectionBarCard config={config} updateConfig={updateConfig} advanced={!config || effectiveMode(config) !== "simple"} />
      </Section>
      <Section id="snip" title="Lens Snip" summary="Capture, redact, pin, paste to Claude" defaultOpen={section === "snip"} forceOpen={section === "snip"}>
        <SnipCard />
      </Section>
      <Section id="clipboard" title="Clipboard history" summary="Encrypted, password-safe" defaultOpen={section === "clipboard"} forceOpen={section === "clipboard"}>
        <ClipboardCard />
      </Section>
      <Section id="browser" title="Lens Browser" summary="Spaces, tabs, agent approvals" defaultOpen={section === "browser"} forceOpen={section === "browser"}>
        <BrowserCard />
      </Section>
      <Section id="make" title="Make it yours" summary="Routines, skills, living notes, how Lens shows its work" defaultOpen={section === "make"} forceOpen={section === "make"}>
        <MagicStudio />
        <LivingNotes />
        <AgentLook />
      </Section>
      <Section id="guide" title="Guide" summary="Lessons and “how do I…” help" defaultOpen={section === "guide"} forceOpen={section === "guide"}>
        <GuideCard />
      </Section>
    </SectionGroup>
    <SectionGroup
      id="expert"
      title="For AI apps and experts"
      summary="Connections, AI apps (MCP), permissions, agent safety and five more"
      fold
      simple={!!config && effectiveMode(config) === "simple"}
      ids={MAGIC_EXPERT_SECTIONS}
      section={section}
    >
      <Section id="connections" title="Connections" summary="Browser, File Explorer, Claude Desktop" defaultOpen={section === "connections"} forceOpen={section === "connections"}>
        <ConnectionsCard />
      </Section>
      <Section id="mcp" title="AI apps (MCP)" summary="Let Claude Desktop and Claude Code use Lens" defaultOpen={section === "mcp"} forceOpen={section === "mcp"}>
        <McpCard config={config} onUpdateConfig={updateConfig} />
      </Section>
      <Section id="permissions" title="Permissions" summary="What each AI app may do" defaultOpen={section === "permissions"} forceOpen={section === "permissions"}>
        <PermissionsCard />
      </Section>
      <Section id="safety" title="Agent safety" summary="Sandbox profile, scam and injection guards" defaultOpen={section === "safety"} forceOpen={section === "safety"}>
        <AgentSafetyCard />
      </Section>
      <Section id="presence" title="Lens at work" summary="See each step Lens or Claude takes; Esc, the orb or the pause key stops it" defaultOpen={section === "presence"} forceOpen={section === "presence"}>
        <PresenceCard />
      </Section>
      <Section id="agents" title="Agents" summary="Automations and macros" defaultOpen={section === "agents"} forceOpen={section === "agents"}>
        <AgentsPane config={config} onUpdateConfig={updateConfig} />
      </Section>
      <Section id="packs" title="Context packs & clipper" summary="Bundles for Claude, Markdown templates" defaultOpen={section === "packs"} forceOpen={section === "packs"}>
        <PackEditor />
        <ClipperCard />
      </Section>
      <Section id="rightclick" title="Right-click menu" summary="Order, pins, custom actions" defaultOpen={section === "rightclick"} forceOpen={section === "rightclick"}>
        <ContextMenuCard />
      </Section>
      <Section id="transcription" title="Transcription" summary="whisper.cpp, local" defaultOpen={section === "transcription"} forceOpen={section === "transcription"}>
        <TranscriptionCard />
      </Section>
    </SectionGroup>
  </>
);
