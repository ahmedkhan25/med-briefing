import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { DEFAULT_MODEL_ID, getModelOption, type ModelId } from "@/lib/ai/models";

const openai = createOpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const anthropic = createAnthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

const inception = createOpenAICompatible({
  name: "inception",
  apiKey: process.env.INCEPTION_API_KEY,
  baseURL: "https://api.inceptionlabs.ai/v1",
});

export function getChatModel(modelId: ModelId = DEFAULT_MODEL_ID) {
  const option = getModelOption(modelId);

  if (option.id.startsWith("anthropic:")) {
    return anthropic(option.model);
  }

  if (option.id.startsWith("inception:")) {
    return inception(option.model);
  }

  return openai(option.model);
}

export function getMissingApiKey(modelId: ModelId) {
  const option = getModelOption(modelId);

  if (option.id.startsWith("anthropic:") && !process.env.ANTHROPIC_API_KEY) {
    return "ANTHROPIC_API_KEY";
  }

  if (option.id.startsWith("inception:") && !process.env.INCEPTION_API_KEY) {
    return "INCEPTION_API_KEY";
  }

  if (option.id.startsWith("openai:") && !process.env.OPENAI_API_KEY) {
    return "OPENAI_API_KEY";
  }

  return null;
}
