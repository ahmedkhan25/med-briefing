import { tool } from "ai";
import { z } from "zod";
import {
  createFrontendUxAgent,
  createPlannerAgent,
} from "@/agents/assistant/agents/parallel";
import type { ModelId } from "@/lib/ai/models";

interface AgentResult {
  name: "Planner Agent" | "Frontend UX Agent";
  status: "fulfilled" | "rejected";
  text: string;
  elapsedMs: number;
}

async function runWorker(
  name: AgentResult["name"],
  run: () => Promise<{ text: string }>,
): Promise<AgentResult> {
  const start = Date.now();

  try {
    const result = await run();
    return {
      name,
      status: "fulfilled",
      text: result.text,
      elapsedMs: Date.now() - start,
    };
  } catch (error) {
    return {
      name,
      status: "rejected",
      text: error instanceof Error ? error.message : "Worker failed with an unknown error.",
      elapsedMs: Date.now() - start,
    };
  }
}

export function createRunParallelAgentsTool(modelId: ModelId) {
  return tool({
    description:
      "Run the Planner Agent and Frontend UX Agent at the same time for architecture, scaffold, implementation, or UI/UX planning work. Use this when the user asks to run multiple agents, parallel agents, two agents, or planner plus frontend UX review.",
    inputSchema: z.object({
      task: z.string().min(1).max(1200),
    }),
    execute: async ({ task }, { abortSignal }) => {
      const plannerAgent = createPlannerAgent(modelId);
      const frontendUxAgent = createFrontendUxAgent(modelId);

      const [planner, frontendUx] = await Promise.all([
        runWorker("Planner Agent", () =>
          plannerAgent.generate({
            prompt: task,
            abortSignal,
          }),
        ),
        runWorker("Frontend UX Agent", () =>
          frontendUxAgent.generate({
            prompt: task,
            abortSignal,
          }),
        ),
      ]);

      const agents = [planner, frontendUx];
      const ok = agents.every((agent) => agent.status === "fulfilled");

      return {
        ok,
        agents,
        summaryHint: ok
          ? "Synthesize both worker outputs into one concise recommendation."
          : "One or more workers failed. Explain what succeeded, what failed, and the safest next step.",
      };
    },
  });
}

