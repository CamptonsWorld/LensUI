import React, { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { emit } from "@tauri-apps/api/event";
import { UpdatesCard } from "../../components/UpdatesCard";
import { CrashReportsCard } from "../../components/CrashReportsCard";
import { FailsafeCard } from "../../components/FailsafeCard";
import { SafetyCard } from "../../components/SafetyCard";
import { BackupRestoreCard } from "../../components/BackupRestoreCard";
import { TesterHubCard } from "../../tester/TesterHubCard";
import { ReportProblem } from "../../report/ReportProblem";
import { Troubleshoot } from "../../report/Troubleshoot";
import { AboutLens } from "../../report/AboutLens";
import { CreditsPanel } from "../../credits/CreditsPanel";
import creditsData from "../../credits/credits.json";
import { MagicPreviewSection } from "../../magicwaves/MagicPreviewSection";
import { LinkRow, Row, Section, StateNote, Toggle, WinLink } from "../ui/primitives";
import type { PageProps } from "./common";

/**
 * Status › Help & Feedback: report a problem or share an idea, Troubleshoot (export logs, self-test),
 * Lens updates, crash reports, the safety net, backups, Tester Hub, and About Lens.
 */
export const AboutPage: React.FC<PageProps> = ({ section, config, updateConfig }) => {
  const [restoreMsg, setRestoreMsg] = useState<string | null>(null);
  const feedback = section === "feedback";
  const troubleshoot = section === "troubleshoot" || section === "selftest";
  return (
    <>
      <div id="sec-feedback" className="sh-anchor" />
      <Section
        id="report"
        title="Report a problem or share an idea"
        summary="You see everything before it's shared"
        defaultOpen={section === "report" || feedback}
        forceOpen={section === "report" || feedback}
      >
        <ReportProblem key={feedback ? "idea" : "problem"} initialKind={feedback ? "idea" : "problem"} />
      </Section>
      <Section id="troubleshoot" title="Troubleshoot" summary="Export logs, self-test" defaultOpen={troubleshoot} forceOpen={troubleshoot}>
        <Troubleshoot />
      </Section>
      <Section id="updates" title="Updates & crash reports" summary="Lens updates are signed" forceOpen={section === "updates"}>
        <UpdatesCard />
        <CrashReportsCard />
      </Section>
      <Section id="setup" title="Setup" summary="Dock, colours and extras, nothing changes until Finish" forceOpen={section === "setup"}>
        <Row label="Run setup again" desc="Pick a Dock, colours and optional extras. Skipping keeps everything as it is.">
          <button data-weight="medium" type="button" className="cc-btn" data-setup-open onClick={() => void emit("lens://setup-open", true)}>
            Run setup
          </button>
        </Row>
      </Section>
      <Section id="safety" title="Safety net" summary="What Lens touches, Safe Mode, the ways back" defaultOpen={section === "safety"} forceOpen={section === "safety"}>
        <SafetyCard />
        <FailsafeCard />
      </Section>
      <Section id="backup" title="Back up & restore" summary="Settings, themes and Remove all Lens changes" defaultOpen={section === "backup"} forceOpen={section === "backup"}>
        <BackupRestoreCard />
        <Row label="Restore Windows settings changed here" desc="Startup apps and animation effects go back to how Windows had them.">
          <button data-weight="medium"
            type="button"
            className="cc-btn"
            onClick={() =>
              invoke<string>("sys_restore_cmd")
                .then(setRestoreMsg)
                .catch((e) => setRestoreMsg(`Couldn't restore everything: ${e}`))
            }
          >
            Restore
          </button>
        </Row>
        {restoreMsg && <StateNote kind="info">{restoreMsg}</StateNote>}
      </Section>
      <Section id="tester" title="Tester Hub" summary={config.tester?.enabled ? "Tester mode on" : "Checklist, log, report"} defaultOpen={section === "tester"} forceOpen={section === "tester"}>
        <Row label="Tester mode" desc="Shows a TEST BUILD badge in the top bar and turns on Ctrl+Alt+M to mark a moment in the log.">
          <Toggle label="Tester mode" checked={!!config.tester?.enabled} onChange={(v) => updateConfig({ ...config, tester: { enabled: v } })} />
        </Row>
        <TesterHubCard />
      </Section>
      <MagicPreviewSection config={config} updateConfig={updateConfig} section={section} />
      <Section id="aboutlens" title="About Lens" summary="Version, who makes it" defaultOpen={section === "aboutlens"} forceOpen={section === "aboutlens"}>
        <AboutLens />
      </Section>
      <Section id="credits" title="Open source" summary={`${creditsData.counts.projects} projects, ${creditsData.counts.packages} packages`} defaultOpen={section === "credits"} forceOpen={section === "credits"}>
        <CreditsPanel />
      </Section>
      <LinkRow>
        <WinLink uri="ms-settings:about" label="About this PC" />
      </LinkRow>
    </>
  );
};
