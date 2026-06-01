import { z } from "zod";

export const SourceModeSchema = z.enum(["docs", "api", "hybrid"]);
export type SourceMode = z.infer<typeof SourceModeSchema>;

export const CitationSchema = z.object({
  id: z.string(),
  title: z.string(),
  publisher: z.string(),
  sourceType: z.enum([
    "sample_pdf",
    "clinicaltrials_api",
    "guideline_reference",
    "curated_seed",
    "web_api_placeholder",
  ]),
  url: z.string().url().optional(),
  publishedAt: z.string().optional(),
  retrievedAt: z.string(),
  reliability: z.enum(["authoritative", "primary", "secondary", "unknown"]),
  snippet: z.string().optional(),
});

export const VerifyFlagSchema = z.object({
  path: z.string(),
  severity: z.enum(["low", "medium", "high"]),
  reason: z.string(),
  sourceRefs: z.array(z.string()).default([]),
});

export const ConfidenceSchema = z.object({
  overall: z.number().min(0).max(1),
  bySection: z.object({
    conditionSummary: z.number().min(0).max(1),
    standardOfCare: z.number().min(0).max(1),
    emergingTreatments: z.number().min(0).max(1),
    keyPlayers: z.number().min(0).max(1),
  }),
  rationale: z.string(),
});

export const BriefingJsonSchema = z.object({
  conditionSummary: z.object({
    canonicalName: z.string(),
    aliases: z.array(z.string()),
    icdCodes: z.array(
      z.object({
        code: z.string(),
        label: z.string(),
        system: z.string(),
      }),
    ),
    tags: z.object({
      therapeuticArea: z.string(),
      organSystem: z.string(),
      chronicity: z.string(),
    }),
    prevalence: z.string(),
    diseaseBurden: z.string(),
    clinicalSubclassification: z.array(z.string()),
    sourceRefs: z.array(z.string()),
  }),
  standardOfCare: z.object({
    guidelineBody: z.string(),
    guidelineYear: z.string(),
    guidelineUrl: z.string().url().optional(),
    recentlyUpdated: z.boolean(),
    contested: z.boolean(),
    notes: z.string(),
    treatmentLines: z.array(
      z.object({
        line: z.enum(["first", "second", "third", "later", "supportive"]),
        regimen: z.string(),
        mechanismSummary: z.string(),
        patientContext: z.string(),
        sourceRefs: z.array(z.string()),
      }),
    ),
    sourceRefs: z.array(z.string()),
  }),
  emergingTreatments: z.object({
    pipeline: z.array(
      z.object({
        therapy: z.string(),
        modality: z.string(),
        sponsor: z.string(),
        phase: z.string(),
        status: z.string(),
        trialId: z.string().optional(),
        primaryEndpoint: z.string(),
        estimatedReadout: z.string(),
        proximity: z.enum(["early", "mid", "late", "pre_registration", "unknown"]),
        verify: z.boolean(),
        sourceRefs: z.array(z.string()),
      }),
    ),
    sourceRefs: z.array(z.string()),
  }),
  keyPlayers: z.object({
    players: z.array(
      z.object({
        name: z.string(),
        organizationType: z.enum([
          "large_pharma",
          "mid_cap",
          "biotech",
          "academic_medical_center",
          "government",
          "advocacy",
          "professional_society",
          "other",
        ]),
        focus: z.string(),
        sourceRefs: z.array(z.string()),
      }),
    ),
    sourceRefs: z.array(z.string()),
  }),
  citations: z.array(CitationSchema),
  confidence: ConfidenceSchema,
  verifyFlags: z.array(VerifyFlagSchema),
  audit: z.object({
    query: z.string(),
    normalizedCondition: z.string(),
    sourceMode: SourceModeSchema,
    generatedAt: z.string(),
    modelVersion: z.string(),
    toolsUsed: z.array(z.string()),
    retrievalNotes: z.string(),
    limitations: z.array(z.string()),
  }),
});

export type Citation = z.infer<typeof CitationSchema>;
export type VerifyFlag = z.infer<typeof VerifyFlagSchema>;
export type BriefingJson = z.infer<typeof BriefingJsonSchema>;
