"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DefaultChatTransport } from "ai";
import { useChat } from "@ai-sdk/react";
import { DEFAULT_MODEL_ID, MODEL_OPTIONS, type ModelId } from "@/lib/ai/models";
import type { BriefingJson } from "@/lib/medical/schema";

type SourceMode = "docs" | "api" | "hybrid";
type FeedbackSection =
  | "conditionSummary"
  | "standardOfCare"
  | "emergingTreatments"
  | "keyPlayers"
  | "citations"
  | "confidence";
type FeedbackIssue = "outdated" | "incorrect" | "incomplete";

interface ToolPart {
  type: string;
  state?: string;
  toolCallId?: string;
  output?: unknown;
  result?: unknown;
}

interface MedicalBriefingToolOutput {
  ok: boolean;
  briefing?: BriefingJson;
  status?: "ambiguous" | "unsupported";
  message?: string;
  options?: string[];
}

const quickConditions = [
  "NSCLC",
  "T2D",
  "HFrEF",
  "Alzheimer's disease",
  "COPD",
];

function isMedicalBriefingOutput(output: unknown): output is MedicalBriefingToolOutput {
  if (!output || typeof output !== "object") return false;
  const value = output as MedicalBriefingToolOutput;
  return typeof value.ok === "boolean" && ("briefing" in value || "status" in value);
}

function textFromParts(parts: Array<{ type: string; text?: string }>) {
  return parts
    .filter((part) => part.type === "text")
    .map((part) => part.text ?? "")
    .join("");
}

function getCompletedOutput(part: ToolPart) {
  const done = part.state === "output-available" || part.state === "result";
  if (!done) return null;
  return part.output ?? part.result ?? null;
}

function downloadJson(briefing: BriefingJson) {
  const blob = new Blob([JSON.stringify(briefing, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${briefing.audit.normalizedCondition.toLowerCase().replaceAll(" ", "-")}-briefing.json`;
  link.click();
  URL.revokeObjectURL(url);
}

function PhaseBadge({ proximity, phase }: { proximity: string; phase: string }) {
  return (
    <span className="phase-badge" data-proximity={proximity}>
      {phase}
    </span>
  );
}

function FeedbackButtons({
  section,
  onFlag,
}: {
  section: FeedbackSection;
  onFlag: (section: FeedbackSection, issueType: FeedbackIssue) => void;
}) {
  return (
    <div className="feedback-row" aria-label={`Flag ${section}`}>
      <button onClick={() => onFlag(section, "outdated")} type="button">
        Outdated
      </button>
      <button onClick={() => onFlag(section, "incorrect")} type="button">
        Incorrect
      </button>
      <button onClick={() => onFlag(section, "incomplete")} type="button">
        Incomplete
      </button>
    </div>
  );
}

function VerifyFlags({ briefing }: { briefing: BriefingJson }) {
  if (briefing.verifyFlags.length === 0) {
    return <p className="quiet">No verify flags generated for this briefing.</p>;
  }

  return (
    <div className="flag-list">
      {briefing.verifyFlags.map((flag, index) => (
        <div className="flag" data-severity={flag.severity} key={`${flag.path}-${index}`}>
          <strong>{flag.severity.toUpperCase()}</strong>
          <span>{flag.path}</span>
          <p>{flag.reason}</p>
        </div>
      ))}
    </div>
  );
}

function BriefingView({
  briefing,
  onFlag,
}: {
  briefing: BriefingJson;
  onFlag: (section: FeedbackSection, issueType: FeedbackIssue) => void;
}) {
  return (
    <article className="briefing" id="briefing-print-area">
      <header className="briefing-header">
        <div>
          <p className="eyebrow">Medical Condition Intelligence Briefing</p>
          <h2>{briefing.conditionSummary.canonicalName}</h2>
          <p>{briefing.audit.retrievalNotes}</p>
        </div>
        <div className="confidence">
          <span>{Math.round(briefing.confidence.overall * 100)}%</span>
          <p>Overall confidence</p>
        </div>
      </header>

      <section className="section-grid">
        <div className="panel">
          <div className="panel-title">
            <h3>Condition Summary</h3>
            <span>{briefing.conditionSummary.tags.therapeuticArea}</span>
          </div>
          <dl className="summary-list">
            <div>
              <dt>Organ system</dt>
              <dd>{briefing.conditionSummary.tags.organSystem}</dd>
            </div>
            <div>
              <dt>Chronicity</dt>
              <dd>{briefing.conditionSummary.tags.chronicity}</dd>
            </div>
            <div>
              <dt>ICD context</dt>
              <dd>
                {briefing.conditionSummary.icdCodes.map((code) => (
                  <span className="code-pill" key={code.code}>
                    {code.system} {code.code}
                  </span>
                ))}
              </dd>
            </div>
          </dl>
          <p>{briefing.conditionSummary.prevalence}</p>
          <p>{briefing.conditionSummary.diseaseBurden}</p>
          <ul>
            {briefing.conditionSummary.clinicalSubclassification.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <FeedbackButtons onFlag={onFlag} section="conditionSummary" />
        </div>

        <div className="panel">
          <div className="panel-title">
            <h3>Standard of Care</h3>
            <span>{briefing.standardOfCare.guidelineBody} · {briefing.standardOfCare.guidelineYear}</span>
          </div>
          <p>{briefing.standardOfCare.notes}</p>
          <div className="treatment-lines">
            {briefing.standardOfCare.treatmentLines.map((line) => (
              <div className="line-item" key={`${line.line}-${line.regimen}`}>
                <strong>{line.line} line</strong>
                <p>{line.regimen}</p>
                <small>{line.mechanismSummary}</small>
              </div>
            ))}
          </div>
          <FeedbackButtons onFlag={onFlag} section="standardOfCare" />
        </div>

        <div className="panel wide">
          <div className="panel-title">
            <h3>Emerging Treatments</h3>
            <span>{briefing.emergingTreatments.pipeline.length} active entries</span>
          </div>
          {briefing.emergingTreatments.pipeline.length === 0 ? (
            <p className="quiet">No ClinicalTrials.gov records returned during this request.</p>
          ) : (
            <div className="pipeline">
              {briefing.emergingTreatments.pipeline.map((trial, index) => (
                <div className="trial" key={trial.trialId ?? `${trial.therapy}-${index}`}>
                  <div className="trial-head">
                    <h4>{trial.therapy}</h4>
                    <PhaseBadge phase={trial.phase} proximity={trial.proximity} />
                  </div>
                  <div className="trial-meta">
                    <span>{trial.sponsor}</span>
                    <span>{trial.modality}</span>
                    <span>{trial.trialId ?? "NCT verify"}</span>
                    <span>{trial.status}</span>
                  </div>
                  <p>{trial.primaryEndpoint}</p>
                  <small>Estimated readout: {trial.estimatedReadout}</small>
                  {trial.verify ? <strong className="verify-chip">Verify</strong> : null}
                </div>
              ))}
            </div>
          )}
          <FeedbackButtons onFlag={onFlag} section="emergingTreatments" />
        </div>

        <div className="panel">
          <div className="panel-title">
            <h3>Key Players</h3>
            <span>{briefing.keyPlayers.players.length} organizations</span>
          </div>
          <div className="players">
            {briefing.keyPlayers.players.map((player) => (
              <div className="player" key={player.name}>
                <strong>{player.name}</strong>
                <span>{player.organizationType.replaceAll("_", " ")}</span>
                <p>{player.focus}</p>
              </div>
            ))}
          </div>
          <FeedbackButtons onFlag={onFlag} section="keyPlayers" />
        </div>

        <div className="panel">
          <div className="panel-title">
            <h3>Confidence & Verify</h3>
            <span>{briefing.verifyFlags.length} flags</span>
          </div>
          <p>{briefing.confidence.rationale}</p>
          <VerifyFlags briefing={briefing} />
          <FeedbackButtons onFlag={onFlag} section="confidence" />
        </div>

        <div className="panel wide">
          <div className="panel-title">
            <h3>Citations</h3>
            <span>{briefing.citations.length} sources</span>
          </div>
          <div className="citations">
            {briefing.citations.map((citation) => (
              <a href={citation.url} key={citation.id} rel="noreferrer" target="_blank">
                <strong>{citation.title}</strong>
                <span>
                  {citation.publisher} · {citation.sourceType.replaceAll("_", " ")} · {citation.publishedAt ?? "date verify"}
                </span>
                {citation.snippet ? <p>{citation.snippet}</p> : null}
              </a>
            ))}
          </div>
          <FeedbackButtons onFlag={onFlag} section="citations" />
        </div>
      </section>
    </article>
  );
}

function MedicalToolRenderer({
  output,
  onBriefing,
}: {
  output: MedicalBriefingToolOutput;
  onBriefing: (briefing: BriefingJson) => void;
}) {
  useEffect(() => {
    if (output.ok && output.briefing) {
      onBriefing(output.briefing);
    }
  }, [onBriefing, output]);

  if (!output.ok) {
    return (
      <div className="tool-card">
        <strong>{output.status === "ambiguous" ? "Clarification needed" : "Unsupported condition"}</strong>
        <p>{output.message}</p>
        {output.options ? (
          <div className="option-row">
            {output.options.map((option) => (
              <span key={option}>{option}</span>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  if (!output.briefing) return null;

  return (
    <div className="tool-card">
      <strong>Briefing JSON generated</strong>
      <p>
        {output.briefing.conditionSummary.canonicalName} · {output.briefing.audit.sourceMode} source mode ·{" "}
        {output.briefing.citations.length} citations
      </p>
    </div>
  );
}

export default function Home() {
  const [input, setInput] = useState("NSCLC");
  const [sourceMode, setSourceMode] = useState<SourceMode>("hybrid");
  const [selectedModel, setSelectedModel] = useState<ModelId>(DEFAULT_MODEL_ID);
  const selectedModelRef = useRef<ModelId>(DEFAULT_MODEL_ID);
  const [activeBriefing, setActiveBriefing] = useState<BriefingJson | null>(null);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/assistant/chat",
        body: () => ({
          modelId: selectedModelRef.current,
        }),
      }),
    [],
  );

  const { messages, sendMessage, status, error } = useChat({ transport });
  const isBusy = status === "submitted" || status === "streaming";
  const chatMessages = messages as Array<{ id: string; role: string; parts: Array<ToolPart & { text?: string }> }>;
  const selectedModelOption =
    MODEL_OPTIONS.find((option) => option.id === selectedModel) ?? MODEL_OPTIONS[0];

  useEffect(() => {
    selectedModelRef.current = selectedModel;
  }, [selectedModel]);

  function submitBriefing(condition: string) {
    const query = condition.trim();
    if (!query || isBusy) return;
    sendMessage({
      text: `Generate a Medical Condition Intelligence Briefing for "${query}" using sourceMode "${sourceMode}". Return the structured BriefingJsonSchema via the medical briefing tool.`,
    });
  }

  function submitFeedback(section: FeedbackSection, issueType: FeedbackIssue) {
    if (!activeBriefing || isBusy) return;
    sendMessage({
      text: `Submit briefing feedback for "${activeBriefing.audit.normalizedCondition}": section "${section}" is ${issueType}. Route it to the analyst review queue with the feedback tool.`,
    });
  }

  return (
    <main className="page">
      <aside className="side">
        <div className="brand">
          <div className="mark">MB</div>
          <div>
            <h1>Medical Briefing Agent</h1>
            <p>RAG/API-grounded condition intelligence</p>
          </div>
        </div>

        <label className="field">
          <span>Condition</span>
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="NSCLC, T2D, HFrEF, COPD"
          />
        </label>

        <div className="quick-grid">
          {quickConditions.map((condition) => (
            <button
              className="chip"
              disabled={isBusy}
              key={condition}
              onClick={() => {
                setInput(condition);
                submitBriefing(condition);
              }}
              type="button"
            >
              {condition}
            </button>
          ))}
        </div>

        <label className="field">
          <span>Source mode</span>
          <select value={sourceMode} onChange={(event) => setSourceMode(event.target.value as SourceMode)}>
            <option value="hybrid">Hybrid: docs + APIs</option>
            <option value="docs">Docs/RAG only</option>
            <option value="api">APIs only</option>
          </select>
        </label>

        <label className="field">
          <span>Model</span>
          <select
            disabled={isBusy}
            value={selectedModel}
            onChange={(event) => setSelectedModel(event.target.value as ModelId)}
          >
            {MODEL_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
          <small>
            {selectedModelOption.provider} · {selectedModelOption.model}
          </small>
        </label>

        <button className="primary-action" disabled={isBusy || !input.trim()} onClick={() => submitBriefing(input)}>
          {isBusy ? "Generating" : "Generate Briefing"}
        </button>

        <div className="export-actions">
          <button disabled={!activeBriefing} onClick={() => activeBriefing && downloadJson(activeBriefing)} type="button">
            Export JSON
          </button>
          <button disabled={!activeBriefing} onClick={() => window.print()} type="button">
            Export PDF
          </button>
        </div>

        <div className="source-stack">
          <strong>Retrieval stack</strong>
          <span>Seed PDFs</span>
          <span>ClinicalTrials.gov API v2</span>
          <span>Valyu hook planned</span>
          <span>openFDA/DailyMed hook planned</span>
          <span>UMLS/RxNorm hook planned</span>
        </div>
      </aside>

      <section className="main">
        <header className="topbar">
          <div>
            <p className="eyebrow">Internal strategy prototype</p>
            <h2>Condition Briefing Workspace</h2>
          </div>
          <p>
            Generates `BriefingJsonSchema` with condition summary, standard of care, emerging treatments, key
            players, citations, confidence, verify flags, and audit metadata.
          </p>
        </header>

        <div className="workspace">
          {activeBriefing ? (
            <BriefingView briefing={activeBriefing} onFlag={submitFeedback} />
          ) : (
            <div className="empty">
              <h3>Generate the first briefing.</h3>
              <p>
                Start with NSCLC, T2D, HFrEF, Alzheimer's disease, or COPD. The first pass uses seeded authoritative
                document references and live ClinicalTrials.gov data where available.
              </p>
            </div>
          )}
        </div>

        <section className="transcript">
          <h3>Agent Transcript</h3>
          {error ? <div className="error">{error.message}</div> : null}
          <div className="messages">
            {chatMessages.length === 0 ? (
              <p className="quiet">Tool calls and short assistant summaries appear here.</p>
            ) : (
              chatMessages.map((message) => {
                const text = textFromParts(message.parts);
                const toolParts = message.parts.filter((part) => part.type.startsWith("tool-"));

                return (
                  <div className={`message ${message.role}`} key={message.id}>
                    {text ? <p>{text}</p> : null}
                    {toolParts.map((part, index) => {
                      const output = getCompletedOutput(part);
                      if (part.type === "tool-createMedicalBriefing") {
                        if (isMedicalBriefingOutput(output)) {
                          return (
                            <MedicalToolRenderer
                              key={`${message.id}-${index}`}
                              onBriefing={setActiveBriefing}
                              output={output}
                            />
                          );
                        }
                        return (
                          <div className="tool-card" key={`${message.id}-${index}`}>
                            Running medical briefing workers...
                          </div>
                        );
                      }

                      return (
                        <div className="tool-card muted" key={`${message.id}-${index}`}>
                          {part.type.replace("tool-", "Tool: ")} {part.state ? `· ${part.state}` : ""}
                        </div>
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </section>
    </main>
  );
}
