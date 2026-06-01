import { tool } from "ai";
import { z } from "zod";
import { buildMedicalBriefing, resolveConditionQuery, retrieveSeedEvidence, searchClinicalTrials } from "@/lib/medical/conditions";
import { BriefingJsonSchema, SourceModeSchema } from "@/lib/medical/schema";

export const resolveConditionQueryTool = tool({
  description:
    "Normalize a medical condition query, including seeded abbreviations and ICD-like inputs. Call before briefing generation when ambiguity is possible.",
  inputSchema: z.object({
    query: z.string().min(1),
  }),
  execute: async ({ query }) => resolveConditionQuery(query),
});

export const retrieveMedicalEvidenceTool = tool({
  description:
    "Retrieve RAG/API-style evidence packs for a resolved seeded condition. This MVP returns seeded PDF/guideline citations and declares API extension points.",
  inputSchema: z.object({
    conditionKey: z.enum([
      "type_2_diabetes",
      "heart_failure",
      "non_small_cell_lung_cancer",
      "alzheimers_disease",
      "copd",
    ]),
    sourceMode: SourceModeSchema.default("hybrid"),
  }),
  execute: async ({ conditionKey, sourceMode }) => {
    const { seed, citations } = retrieveSeedEvidence(conditionKey, sourceMode);

    return {
      ok: true,
      conditionKey,
      canonicalName: seed.canonicalName,
      sourceMode,
      citations,
      extensionPoints: [
        "Valyu search/contents for broad medical RAG and proprietary datasets",
        "Full PDF chunk index over the seeded documents",
        "openFDA/DailyMed for approved drug labels",
        "UMLS or RxNorm for terminology normalization",
      ],
    };
  },
});

export const searchClinicalTrialsTool = tool({
  description:
    "Search ClinicalTrials.gov API v2 for active studies tied to a condition. Use for the emerging treatments section and do not invent missing trial fields.",
  inputSchema: z.object({
    condition: z.string().min(1),
    limit: z.number().int().min(1).max(10).default(6),
  }),
  execute: async ({ condition, limit }) => {
    const trials = await searchClinicalTrials(condition, limit);

    return {
      ok: true,
      condition,
      trials,
      verify: trials.some((trial) => trial.verify),
      source: "https://clinicaltrials.gov/api/v2/studies",
    };
  },
});

export const createMedicalBriefingTool = tool({
  description:
    "Create the full Medical Condition Intelligence Briefing JSON for a condition. Returns conditionSummary, standardOfCare, emergingTreatments, keyPlayers, citations, confidence, verifyFlags, and audit.",
  inputSchema: z.object({
    query: z.string().min(1),
    sourceMode: SourceModeSchema.default("hybrid"),
  }),
  execute: async ({ query, sourceMode }) => {
    const result = await buildMedicalBriefing(query, sourceMode);

    if ("status" in result) {
      return {
        ok: false,
        ...result,
      };
    }

    return {
      ok: true,
      briefing: BriefingJsonSchema.parse(result),
    };
  },
});

export const submitBriefingFeedbackTool = tool({
  description:
    "Record section-level feedback for a generated briefing. This MVP returns a review-queue acknowledgement without persistent storage.",
  inputSchema: z.object({
    normalizedCondition: z.string().min(1),
    section: z.enum([
      "conditionSummary",
      "standardOfCare",
      "emergingTreatments",
      "keyPlayers",
      "citations",
      "confidence",
    ]),
    issueType: z.enum(["outdated", "incorrect", "incomplete"]),
    note: z.string().max(1000).optional(),
  }),
  execute: async ({ normalizedCondition, section, issueType, note }) => {
    return {
      ok: true,
      reviewQueueId: `review_${Date.now()}`,
      normalizedCondition,
      section,
      issueType,
      note: note ?? "",
      routedTo: "human_analyst_review_queue",
    };
  },
});
