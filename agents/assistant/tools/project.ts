import { tool } from "ai";
import { z } from "zod";

export const getProjectSnapshotTool = tool({
  description:
    "Return the current Medical Briefing Agent capabilities and the recommended local-to-Vercel test path.",
  inputSchema: z.object({}),
  execute: async () => {
    return {
      stack: ["Next.js App Router", "Vercel AI SDK", "OpenAI provider", "Markdown skills"],
      briefingCapabilities: [
        "BriefingJsonSchema output",
        "Seeded PDF/RAG-style evidence",
        "ClinicalTrials.gov API v2 lookup",
        "JSON export",
        "Print/PDF export",
      ],
      localChecks: ["npm install", "npm run dev", "npm run typecheck", "npm run build"],
      deploymentChecks: [
        "Set at least one provider API key locally and in Vercel",
        "Deploy with vercel or Vercel Git integration",
        "Smoke test NSCLC, T2D, HFrEF, Alzheimer's disease, COPD, and diabetes ambiguity",
      ],
      nextExtensionPoints: [
        "Full PDF chunk index over sample documents",
        "Valyu retrieval tool",
        "openFDA/DailyMed treatment grounding",
        "UMLS/RxNorm condition normalization",
        "Persistent feedback review queue",
      ],
    };
  },
});
