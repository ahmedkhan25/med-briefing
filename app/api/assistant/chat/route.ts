import { convertToModelMessages, stepCountIs, streamText, type UIMessage } from "ai";
import { z } from "zod";
import { buildAssistantPrompt } from "@/agents/assistant/prompt";
import {
  createMedicalBriefingTool,
  retrieveMedicalEvidenceTool,
  resolveConditionQueryTool,
  searchClinicalTrialsTool,
  submitBriefingFeedbackTool,
} from "@/agents/assistant/tools/medical";
import { setFrontendModeTool } from "@/agents/assistant/tools/frontend";
import { createRunParallelAgentsTool } from "@/agents/assistant/tools/parallel";
import { loadSkillTool } from "@/agents/assistant/tools/skills";
import { DEFAULT_MODEL_ID, MODEL_IDS } from "@/lib/ai/models";
import { getChatModel, getMissingApiKey } from "@/lib/ai/registry";

export const runtime = "nodejs";
export const maxDuration = 300;

const ChatRequestSchema = z.object({
  messages: z.array(z.custom<UIMessage>()),
  modelId: z.enum(MODEL_IDS).default(DEFAULT_MODEL_ID),
});

export async function POST(req: Request) {
  const { messages, modelId } = ChatRequestSchema.parse(await req.json());
  const missingApiKey = getMissingApiKey(modelId);

  if (missingApiKey) {
    return Response.json(
      {
        error:
          `${missingApiKey} is not set. Add it to .env.local for local use and to Vercel project environment variables before deploying.`,
      },
      { status: 400 },
    );
  }

  const result = streamText({
    model: getChatModel(modelId),
    system: buildAssistantPrompt(),
    messages: await convertToModelMessages(messages),
    tools: {
      loadSkill: loadSkillTool,
      resolveConditionQuery: resolveConditionQueryTool,
      retrieveMedicalEvidence: retrieveMedicalEvidenceTool,
      searchClinicalTrials: searchClinicalTrialsTool,
      createMedicalBriefing: createMedicalBriefingTool,
      submitBriefingFeedback: submitBriefingFeedbackTool,
      setFrontendMode: setFrontendModeTool,
      runParallelAgents: createRunParallelAgentsTool(modelId),
    },
    stopWhen: stepCountIs(10),
  });

  return result.toUIMessageStreamResponse();
}
