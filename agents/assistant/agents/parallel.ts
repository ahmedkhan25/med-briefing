import { stepCountIs, ToolLoopAgent } from "ai";
import { getProjectSnapshotTool } from "@/agents/assistant/tools/project";
import { loadSkillTool } from "@/agents/assistant/tools/skills";
import type { ModelId } from "@/lib/ai/models";
import { getChatModel } from "@/lib/ai/registry";

export function createPlannerAgent(modelId: ModelId) {
  return new ToolLoopAgent({
    model: getChatModel(modelId),
    instructions: [
      "You are the Planner Agent for a Medical Briefing Agent MVP.",
      "Your job is to propose implementation structure, sequencing, retrieval risks, schema risks, and validation steps.",
      "Use loadSkill for condition-briefing when you need briefing workflow context.",
      "Use getProjectSnapshot when you need current project capabilities.",
      "Do not call frontend side-effect tools. Return concise implementation guidance.",
    ].join("\n"),
    tools: {
      loadSkill: loadSkillTool,
      getProjectSnapshot: getProjectSnapshotTool,
    },
    stopWhen: stepCountIs(5),
  });
}

export function createFrontendUxAgent(modelId: ModelId) {
  return new ToolLoopAgent({
    model: getChatModel(modelId),
    instructions: [
      "You are the Frontend UX Agent for a Medical Briefing Agent MVP.",
      "Your job is to evaluate the UI/UX implications of medical briefing generation, evidence display, verification flags, and exports.",
      "Use loadSkill for frontend-ux when relevant.",
      "Focus on visible states, user control, citations, confidence, verification, feedback, and failure display.",
      "Do not call user-visible side-effect tools. Recommend what the top-level assistant or UI should do.",
    ].join("\n"),
    tools: {
      loadSkill: loadSkillTool,
    },
    stopWhen: stepCountIs(5),
  });
}
