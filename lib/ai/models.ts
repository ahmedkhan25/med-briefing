export const MODEL_OPTIONS = [
  {
    id: "openai:gpt-4o-mini",
    label: "GPT-4o Mini",
    provider: "OpenAI",
    model: "gpt-4o-mini",
    description: "Fast default for low-cost MVP testing.",
  },
  {
    id: "openai:gpt-5.5",
    label: "GPT-5.5",
    provider: "OpenAI",
    model: "gpt-5.5",
    description: "Current flagship option available to this OpenAI account.",
  },
  {
    id: "anthropic:claude-sonnet-4-6",
    label: "Claude Sonnet 4.6",
    provider: "Anthropic",
    model: "claude-sonnet-4-6",
    description: "Balanced interactive reasoning model.",
  },
  {
    id: "anthropic:claude-opus-4-8",
    label: "Claude Opus 4.8",
    provider: "Anthropic",
    model: "claude-opus-4-8",
    description: "Deep reasoning tier for slower, higher-quality work.",
  },
  {
    id: "anthropic:claude-haiku-4-5-20251001",
    label: "Claude Haiku 4.5",
    provider: "Anthropic",
    model: "claude-haiku-4-5-20251001",
    description: "Fast Anthropic option for lightweight turns.",
  },
  {
    id: "inception:mercury-2",
    label: "Mercury 2",
    provider: "Inception Labs",
    model: "mercury-2",
    description: "OpenAI-compatible Mercury diffusion language model.",
  },
] as const;

export type ModelId = (typeof MODEL_OPTIONS)[number]["id"];

export const DEFAULT_MODEL_ID: ModelId = "openai:gpt-4o-mini";

export const MODEL_IDS = MODEL_OPTIONS.map((option) => option.id) as [
  ModelId,
  ...ModelId[],
];

export function getModelOption(modelId: ModelId) {
  return MODEL_OPTIONS.find((option) => option.id === modelId) ?? MODEL_OPTIONS[0];
}

