import type { BriefingJson, Citation, SourceMode, VerifyFlag } from "@/lib/medical/schema";
import { citationFromDoc, SAMPLE_DOCS } from "@/lib/medical/sample-docs";

type ConditionKey =
  | "type_2_diabetes"
  | "heart_failure"
  | "non_small_cell_lung_cancer"
  | "alzheimers_disease"
  | "copd";

interface ConditionSeed {
  key: ConditionKey;
  canonicalName: string;
  aliases: string[];
  ambiguousTerms?: string[];
  icdCodes: Array<{ code: string; label: string; system: string }>;
  tags: {
    therapeuticArea: string;
    organSystem: string;
    chronicity: string;
  };
  prevalence: string;
  diseaseBurden: string;
  clinicalSubclassification: string[];
  guidelineBody: string;
  guidelineYear: string;
  guidelineUrl?: string;
  recentlyUpdated: boolean;
  contested: boolean;
  socNotes: string;
  treatmentLines: BriefingJson["standardOfCare"]["treatmentLines"];
  keyPlayers: BriefingJson["keyPlayers"]["players"];
  trialQuery: string;
}

export const CONDITION_SEEDS: Record<ConditionKey, ConditionSeed> = {
  type_2_diabetes: {
    key: "type_2_diabetes",
    canonicalName: "Type 2 diabetes mellitus",
    aliases: ["T2D", "T2DM", "type 2 diabetes", "diabetes mellitus type 2", "E11"],
    ambiguousTerms: ["diabetes"],
    icdCodes: [{ code: "E11", label: "Type 2 diabetes mellitus", system: "ICD-10-CM" }],
    tags: {
      therapeuticArea: "Endocrinology and metabolism",
      organSystem: "Endocrine/metabolic",
      chronicity: "Chronic",
    },
    prevalence:
      "Recent CDC/NCHS data brief evidence supports high U.S. adult diabetes prevalence, with separate diagnosed and undiagnosed components.",
    diseaseBurden:
      "Major long-term burden includes cardiovascular disease, chronic kidney disease, neuropathy, retinopathy, amputations, mortality risk, and health system cost.",
    clinicalSubclassification: [
      "Prediabetes and insulin resistance spectrum",
      "Type 2 diabetes without complications",
      "Type 2 diabetes with cardiovascular, kidney, neurologic, or ophthalmic complications",
    ],
    guidelineBody: "American Diabetes Association",
    guidelineYear: "2025",
    guidelineUrl: "https://diabetesjournals.org/care/issue/48/Supplement_1",
    recentlyUpdated: true,
    contested: false,
    socNotes:
      "Treatment selection is individualized by ASCVD, heart failure, chronic kidney disease, weight goals, hypoglycemia risk, access, and patient preference.",
    treatmentLines: [
      {
        line: "first",
        regimen: "Lifestyle intervention plus metformin or comorbidity-directed first-line therapy",
        mechanismSummary:
          "Metformin lowers hepatic glucose production; GLP-1 receptor agonists enhance incretin signaling; SGLT2 inhibitors promote urinary glucose excretion.",
        patientContext:
          "Initial therapy depends on A1c, symptoms, ASCVD, heart failure, CKD, weight, and access constraints.",
        sourceRefs: ["doc_cdc_diabetes_db516", "guideline_ada_2025"],
      },
      {
        line: "second",
        regimen: "Add GLP-1 receptor agonist, SGLT2 inhibitor, DPP-4 inhibitor, TZD, sulfonylurea, or basal insulin based on phenotype",
        mechanismSummary:
          "Second-line classes target incretin signaling, renal glucose excretion, insulin sensitivity, insulin secretion, or insulin replacement.",
        patientContext: "Preference shifts toward GLP-1 RA or SGLT2 inhibitor when cardiometabolic or kidney benefit is prioritized.",
        sourceRefs: ["guideline_ada_2025"],
      },
      {
        line: "third",
        regimen: "Combination injectable therapy or insulin intensification when glycemic goals remain unmet",
        mechanismSummary:
          "Basal and prandial insulin replace or supplement endogenous insulin; GLP-1 combinations reduce glucose and weight burden.",
        patientContext: "Used when oral/incretin/SGLT2-based combinations do not reach individualized targets.",
        sourceRefs: ["guideline_ada_2025"],
      },
    ],
    keyPlayers: [
      {
        name: "American Diabetes Association",
        organizationType: "professional_society",
        focus: "Publishes Standards of Care and clinical practice recommendations.",
        sourceRefs: ["guideline_ada_2025"],
      },
      {
        name: "CDC",
        organizationType: "government",
        focus: "Tracks U.S. diabetes prevalence and public health burden.",
        sourceRefs: ["doc_cdc_diabetes_db516"],
      },
      {
        name: "Novo Nordisk",
        organizationType: "large_pharma",
        focus: "GLP-1, insulin, and cardiometabolic therapeutic franchises.",
        sourceRefs: ["clinicaltrials_live"],
      },
    ],
    trialQuery: "type 2 diabetes",
  },
  heart_failure: {
    key: "heart_failure",
    canonicalName: "Heart failure",
    aliases: ["HF", "HFrEF", "HFpEF", "heart failure", "I50"],
    icdCodes: [{ code: "I50", label: "Heart failure", system: "ICD-10-CM" }],
    tags: {
      therapeuticArea: "Cardiology",
      organSystem: "Cardiovascular",
      chronicity: "Chronic with acute decompensation episodes",
    },
    prevalence:
      "Heart failure affects a large and growing population, especially older adults and patients with cardiometabolic comorbidity.",
    diseaseBurden:
      "High burden is driven by hospitalization, mortality, reduced quality of life, renal comorbidity, device/procedure needs, and recurrent decompensation.",
    clinicalSubclassification: [
      "HFrEF: reduced ejection fraction",
      "HFmrEF: mildly reduced ejection fraction",
      "HFpEF: preserved ejection fraction",
      "Acute decompensated versus chronic stable heart failure",
    ],
    guidelineBody: "AHA/ACC/HFSA",
    guidelineYear: "2022",
    guidelineUrl: "https://www.ahajournals.org/doi/10.1161/CIR.0000000000001063",
    recentlyUpdated: false,
    contested: false,
    socNotes:
      "Modern HFrEF care emphasizes four foundational drug classes, with device and advanced therapies for selected patients.",
    treatmentLines: [
      {
        line: "first",
        regimen: "ARNI or ACEi/ARB, evidence beta blocker, mineralocorticoid receptor antagonist, and SGLT2 inhibitor",
        mechanismSummary:
          "Neurohormonal blockade reduces maladaptive RAAS/sympathetic activation; SGLT2 inhibitors provide cardiorenal benefit.",
        patientContext: "Core HFrEF foundational therapy unless contraindicated.",
        sourceRefs: ["doc_nhlbi_heart_disease_living_well", "guideline_aha_acc_hfsa_2022"],
      },
      {
        line: "second",
        regimen: "Hydralazine/isosorbide dinitrate, ivabradine, vericiguat, or diuretics for congestion when indicated",
        mechanismSummary:
          "Adjuncts target vascular tone, heart rate, soluble guanylate cyclase signaling, or volume overload.",
        patientContext: "Used for residual symptoms, specific phenotypes, or intolerance to foundational therapies.",
        sourceRefs: ["guideline_aha_acc_hfsa_2022"],
      },
      {
        line: "third",
        regimen: "ICD/CRT, LVAD, transplant evaluation, or palliative/supportive care for advanced disease",
        mechanismSummary:
          "Device and advanced therapies address arrhythmia risk, dyssynchrony, or end-stage pump failure.",
        patientContext: "Selected patients with advanced or refractory disease.",
        sourceRefs: ["guideline_aha_acc_hfsa_2022"],
      },
    ],
    keyPlayers: [
      {
        name: "AHA/ACC/HFSA",
        organizationType: "professional_society",
        focus: "Guideline development for heart failure care.",
        sourceRefs: ["guideline_aha_acc_hfsa_2022"],
      },
      {
        name: "NHLBI",
        organizationType: "government",
        focus: "Patient and clinician education; cardiovascular research support.",
        sourceRefs: ["doc_nhlbi_heart_disease_living_well"],
      },
      {
        name: "Bayer",
        organizationType: "large_pharma",
        focus: "Cardiorenal and heart failure therapeutic development.",
        sourceRefs: ["clinicaltrials_live"],
      },
    ],
    trialQuery: "heart failure",
  },
  non_small_cell_lung_cancer: {
    key: "non_small_cell_lung_cancer",
    canonicalName: "Non-small cell lung cancer",
    aliases: ["NSCLC", "non small cell lung cancer", "lung adenocarcinoma", "C34"],
    ambiguousTerms: ["lung cancer"],
    icdCodes: [{ code: "C34", label: "Malignant neoplasm of bronchus and lung", system: "ICD-10-CM" }],
    tags: {
      therapeuticArea: "Oncology",
      organSystem: "Respiratory",
      chronicity: "Cancer; acute-to-chronic treatment course varies by stage",
    },
    prevalence:
      "NSCLC represents the majority of lung cancer cases; incidence and survival vary substantially by stage, molecular subtype, smoking exposure, and screening status.",
    diseaseBurden:
      "Burden is driven by high mortality in advanced disease, treatment toxicity, biomarker testing needs, and rapid evolution of targeted and immune therapies.",
    clinicalSubclassification: [
      "Adenocarcinoma, squamous cell carcinoma, and large-cell carcinoma",
      "Early-stage resectable disease versus locally advanced disease versus metastatic disease",
      "Molecularly defined subsets including EGFR, ALK, ROS1, BRAF, MET, RET, NTRK, KRAS, and HER2 alterations",
    ],
    guidelineBody: "NCCN",
    guidelineYear: "2025",
    guidelineUrl: "https://www.nccn.org/guidelines/category_1",
    recentlyUpdated: true,
    contested: false,
    socNotes:
      "Guidelines change frequently as biomarker-directed targeted therapies and immunotherapy combinations expand across stages.",
    treatmentLines: [
      {
        line: "first",
        regimen: "Stage- and biomarker-directed surgery, radiation, platinum chemotherapy, immunotherapy, or targeted therapy",
        mechanismSummary:
          "Therapies include cytotoxic DNA damage, immune checkpoint blockade, and oncogenic driver inhibition.",
        patientContext: "Requires histology, stage, performance status, PD-L1, and broad molecular testing.",
        sourceRefs: ["doc_acs_nsclc_treatment", "guideline_nccn_nsclc_2025"],
      },
      {
        line: "second",
        regimen: "Subsequent targeted therapy, docetaxel-based regimens, immunotherapy, or clinical trial depending on prior treatment and biomarkers",
        mechanismSummary:
          "Later-line options target resistance mechanisms, immune response, angiogenesis, or cytotoxic vulnerability.",
        patientContext: "Biomarker re-testing and trial enrollment are important in progressive metastatic disease.",
        sourceRefs: ["doc_acs_nsclc_treatment", "guideline_nccn_nsclc_2025"],
      },
      {
        line: "third",
        regimen: "Clinical trial, later-line systemic therapy, local palliation, and supportive care",
        mechanismSummary:
          "Focus shifts to resistant disease biology, symptom control, and toxicity-balanced disease control.",
        patientContext: "Used after exhaustion of approved biomarker-directed and immunotherapy options.",
        sourceRefs: ["guideline_nccn_nsclc_2025"],
      },
    ],
    keyPlayers: [
      {
        name: "NCCN",
        organizationType: "professional_society",
        focus: "Publishes frequently updated oncology treatment guidelines.",
        sourceRefs: ["guideline_nccn_nsclc_2025"],
      },
      {
        name: "American Cancer Society",
        organizationType: "advocacy",
        focus: "Patient education and cancer burden resources.",
        sourceRefs: ["doc_acs_nsclc_treatment"],
      },
      {
        name: "AstraZeneca",
        organizationType: "large_pharma",
        focus: "Targeted therapy and immuno-oncology programs in lung cancer.",
        sourceRefs: ["clinicaltrials_live"],
      },
    ],
    trialQuery: "non-small cell lung cancer",
  },
  alzheimers_disease: {
    key: "alzheimers_disease",
    canonicalName: "Alzheimer's disease",
    aliases: ["AD", "Alzheimer disease", "Alzheimer's", "G30"],
    icdCodes: [{ code: "G30", label: "Alzheimer disease", system: "ICD-10-CM" }],
    tags: {
      therapeuticArea: "Neurology",
      organSystem: "Central nervous system",
      chronicity: "Chronic progressive neurodegenerative disease",
    },
    prevalence:
      "Alzheimer's disease is a leading cause of dementia, with prevalence rising sharply with age.",
    diseaseBurden:
      "Burden includes progressive cognitive and functional decline, caregiver impact, institutional care needs, mortality, and high societal cost.",
    clinicalSubclassification: [
      "Preclinical Alzheimer's disease",
      "Mild cognitive impairment due to Alzheimer's disease",
      "Mild, moderate, and severe Alzheimer's dementia",
    ],
    guidelineBody: "NIA/Alzheimer's Association and specialty society guidance",
    guidelineYear: "2024",
    guidelineUrl: "https://www.nia.nih.gov/health/alzheimers-and-dementia",
    recentlyUpdated: true,
    contested: true,
    socNotes:
      "Disease-modifying anti-amyloid therapies have created evolving guidance around diagnosis, biomarker confirmation, monitoring, and patient selection.",
    treatmentLines: [
      {
        line: "first",
        regimen: "Diagnostic confirmation, risk-factor management, cognitive support, caregiver planning, and symptomatic therapy when appropriate",
        mechanismSummary:
          "Cholinesterase inhibitors increase cholinergic signaling; memantine modulates glutamatergic neurotransmission.",
        patientContext: "Used across symptomatic disease, with selection by severity and tolerability.",
        sourceRefs: ["doc_nia_alzheimers_fact_sheet"],
      },
      {
        line: "second",
        regimen: "Anti-amyloid monoclonal antibody evaluation for selected early-stage patients",
        mechanismSummary: "Antibodies target amyloid beta pathology and require biomarker confirmation and safety monitoring.",
        patientContext: "Appropriate only for selected patients after detailed risk-benefit assessment.",
        sourceRefs: ["doc_nia_alzheimers_fact_sheet", "guideline_nia_alz_2024"],
      },
      {
        line: "supportive",
        regimen: "Behavioral, caregiver, safety, and advanced-care planning interventions",
        mechanismSummary: "Non-pharmacologic support addresses function, safety, behavior, and caregiver burden.",
        patientContext: "Core longitudinal management across disease stages.",
        sourceRefs: ["doc_nia_alzheimers_fact_sheet"],
      },
    ],
    keyPlayers: [
      {
        name: "National Institute on Aging",
        organizationType: "government",
        focus: "Research funding and public education for Alzheimer's disease.",
        sourceRefs: ["doc_nia_alzheimers_fact_sheet"],
      },
      {
        name: "Alzheimer's Association",
        organizationType: "advocacy",
        focus: "Advocacy, patient support, research convening, and clinical guidance collaboration.",
        sourceRefs: ["guideline_nia_alz_2024"],
      },
      {
        name: "Eisai",
        organizationType: "large_pharma",
        focus: "Anti-amyloid therapeutic development and commercialization.",
        sourceRefs: ["clinicaltrials_live"],
      },
    ],
    trialQuery: "Alzheimer disease",
  },
  copd: {
    key: "copd",
    canonicalName: "Chronic obstructive pulmonary disease",
    aliases: ["COPD", "chronic obstructive pulmonary disease", "J44"],
    icdCodes: [{ code: "J44", label: "Other chronic obstructive pulmonary disease", system: "ICD-10-CM" }],
    tags: {
      therapeuticArea: "Pulmonology",
      organSystem: "Respiratory",
      chronicity: "Chronic with exacerbations",
    },
    prevalence:
      "COPD is a common chronic respiratory disease, with burden concentrated among smokers, older adults, and exposed populations.",
    diseaseBurden:
      "Burden includes dyspnea, exacerbations, hospitalization, oxygen needs, mortality, productivity loss, and comorbid cardiovascular disease.",
    clinicalSubclassification: [
      "Chronic bronchitis phenotype",
      "Emphysema phenotype",
      "Frequent exacerbator phenotype",
      "Eosinophilic or asthma-overlap features",
    ],
    guidelineBody: "GOLD",
    guidelineYear: "2025",
    guidelineUrl: "https://goldcopd.org",
    recentlyUpdated: true,
    contested: false,
    socNotes:
      "Therapy is stratified by symptoms, exacerbation risk, spirometry, inhaler technique, and eosinophil-informed inhaled corticosteroid decisions.",
    treatmentLines: [
      {
        line: "first",
        regimen: "Smoking cessation, vaccination, pulmonary rehabilitation, rescue bronchodilator, and long-acting bronchodilator therapy",
        mechanismSummary: "Bronchodilators relax airway smooth muscle through beta-agonist or muscarinic-antagonist pathways.",
        patientContext: "Foundational management for symptomatic COPD.",
        sourceRefs: ["doc_nhlbi_copd_quick_guide", "guideline_gold_2025"],
      },
      {
        line: "second",
        regimen: "Dual LABA/LAMA therapy or inhaled corticosteroid-containing therapy for selected exacerbation-prone patients",
        mechanismSummary:
          "Dual bronchodilation improves airflow; corticosteroids reduce eosinophilic airway inflammation in selected patients.",
        patientContext: "Escalated by persistent symptoms or exacerbation profile.",
        sourceRefs: ["guideline_gold_2025"],
      },
      {
        line: "third",
        regimen: "Roflumilast, chronic macrolide in selected patients, oxygen, lung volume reduction, transplant evaluation, or palliative care",
        mechanismSummary:
          "Advanced options target inflammation, infection/exacerbation prevention, gas exchange, hyperinflation, or end-stage disease burden.",
        patientContext: "Used for severe disease, chronic bronchitis, hypoxemia, or refractory exacerbations.",
        sourceRefs: ["guideline_gold_2025"],
      },
    ],
    keyPlayers: [
      {
        name: "GOLD",
        organizationType: "professional_society",
        focus: "Global COPD strategy reports and treatment recommendations.",
        sourceRefs: ["guideline_gold_2025"],
      },
      {
        name: "NHLBI",
        organizationType: "government",
        focus: "Patient education and lung disease research support.",
        sourceRefs: ["doc_nhlbi_copd_quick_guide"],
      },
      {
        name: "GSK",
        organizationType: "large_pharma",
        focus: "Respiratory inhaled therapy and COPD clinical development.",
        sourceRefs: ["clinicaltrials_live"],
      },
    ],
    trialQuery: "chronic obstructive pulmonary disease",
  },
};

export function resolveConditionQuery(query: string) {
  const normalized = query.trim().toLowerCase();
  const matches = Object.values(CONDITION_SEEDS).filter((seed) => {
    return seed.aliases.some((alias) => normalized === alias.toLowerCase()) ||
      seed.aliases.some((alias) => normalized.includes(alias.toLowerCase())) ||
      seed.ambiguousTerms?.some((term) => normalized === term.toLowerCase());
  });

  const ambiguousSeed = Object.values(CONDITION_SEEDS).find((seed) =>
    seed.ambiguousTerms?.some((term) => normalized === term.toLowerCase()),
  );

  if (ambiguousSeed && normalized === "diabetes") {
    return {
      status: "ambiguous" as const,
      query,
      options: ["Type 1 diabetes", "Type 2 diabetes mellitus", "Gestational diabetes"],
      message: "Diabetes is ambiguous. Specify Type 1, Type 2, or gestational diabetes.",
    };
  }

  const seed = matches[0] ?? Object.values(CONDITION_SEEDS).find((candidate) =>
    normalized.includes(candidate.canonicalName.toLowerCase()),
  );

  if (!seed) {
    return {
      status: "unsupported" as const,
      query,
      options: Object.values(CONDITION_SEEDS).map((candidate) => candidate.canonicalName),
      message:
        "This MVP currently has seeded document grounding for Type 2 diabetes, heart failure, NSCLC, Alzheimer's disease, and COPD.",
    };
  }

  return {
    status: "resolved" as const,
    query,
    conditionKey: seed.key,
    canonicalName: seed.canonicalName,
    aliases: seed.aliases,
    icdCodes: seed.icdCodes,
    trialQuery: seed.trialQuery,
  };
}

export function retrieveSeedEvidence(conditionKey: ConditionKey, sourceMode: SourceMode) {
  const retrievedAt = new Date().toISOString();
  const seed = CONDITION_SEEDS[conditionKey];
  const docs = SAMPLE_DOCS.filter((doc) => doc.conditionKeys.includes(conditionKey));
  const citations: Citation[] = docs.map((doc) => citationFromDoc(doc, retrievedAt));

  citations.push({
    id: guidelineId(seed),
    title: `${seed.guidelineBody} guideline context for ${seed.canonicalName}`,
    publisher: seed.guidelineBody,
    sourceType: "guideline_reference",
    url: seed.guidelineUrl,
    publishedAt: seed.guidelineYear,
    retrievedAt,
    reliability: "authoritative",
    snippet: seed.socNotes,
  });

  if (sourceMode === "api" || sourceMode === "hybrid") {
    citations.push({
      id: "clinicaltrials_live",
      title: `ClinicalTrials.gov active studies for ${seed.canonicalName}`,
      publisher: "ClinicalTrials.gov",
      sourceType: "clinicaltrials_api",
      url: `https://clinicaltrials.gov/search?cond=${encodeURIComponent(seed.trialQuery)}`,
      retrievedAt,
      reliability: "primary",
      snippet: "Live ClinicalTrials.gov API v2 search results are used when available.",
    });
  }

  return { seed, citations };
}

function guidelineId(seed: ConditionSeed) {
  if (seed.key === "type_2_diabetes") return "guideline_ada_2025";
  if (seed.key === "heart_failure") return "guideline_aha_acc_hfsa_2022";
  if (seed.key === "non_small_cell_lung_cancer") return "guideline_nccn_nsclc_2025";
  if (seed.key === "alzheimers_disease") return "guideline_nia_alz_2024";
  return "guideline_gold_2025";
}

function phaseToProximity(phase: string) {
  const value = phase.toLowerCase();
  if (value.includes("phase 4") || value.includes("not applicable")) return "unknown" as const;
  if (value.includes("phase 3")) return "late" as const;
  if (value.includes("phase 2")) return "mid" as const;
  if (value.includes("phase 1")) return "early" as const;
  return "unknown" as const;
}

function formatDate(value: unknown) {
  if (!value || typeof value !== "object") return "Verify";
  const date = (value as { date?: string }).date;
  return date || "Verify";
}

export async function searchClinicalTrials(condition: string, limit = 6) {
  const params = new URLSearchParams({
    "query.cond": condition,
    "filter.overallStatus": "RECRUITING,ACTIVE_NOT_RECRUITING,NOT_YET_RECRUITING",
    pageSize: String(limit),
    format: "json",
  });
  const url = `https://clinicaltrials.gov/api/v2/studies?${params.toString()}`;

  try {
    const response = await fetch(url, {
      headers: { accept: "application/json" },
      next: { revalidate: 3600 },
    });

    if (!response.ok) {
      throw new Error(`ClinicalTrials.gov returned ${response.status}`);
    }

    const payload = (await response.json()) as {
      studies?: Array<{
        protocolSection?: {
          identificationModule?: { nctId?: string; briefTitle?: string };
          statusModule?: { overallStatus?: string; completionDateStruct?: unknown; primaryCompletionDateStruct?: unknown };
          sponsorCollaboratorsModule?: { leadSponsor?: { name?: string } };
          designModule?: { phases?: string[] };
          armsInterventionsModule?: { interventions?: Array<{ name?: string; type?: string }> };
          outcomesModule?: { primaryOutcomes?: Array<{ measure?: string }> };
        };
      }>;
    };

    return (payload.studies ?? []).map((study) => {
      const section = study.protocolSection ?? {};
      const nctId = section.identificationModule?.nctId;
      const interventions = section.armsInterventionsModule?.interventions ?? [];
      const primary = interventions[0];
      const phase = section.designModule?.phases?.join(", ") || "Verify";
      const endpoint = section.outcomesModule?.primaryOutcomes?.[0]?.measure || "Verify";
      const estimatedReadout = formatDate(
        section.statusModule?.primaryCompletionDateStruct ?? section.statusModule?.completionDateStruct,
      );

      return {
        therapy: primary?.name || section.identificationModule?.briefTitle || "Verify",
        modality: primary?.type || "Verify",
        sponsor: section.sponsorCollaboratorsModule?.leadSponsor?.name || "Verify",
        phase,
        status: section.statusModule?.overallStatus || "Verify",
        trialId: nctId,
        primaryEndpoint: endpoint,
        estimatedReadout,
        proximity: phaseToProximity(phase),
        verify:
          !nctId ||
          !primary?.name ||
          !primary?.type ||
          !section.sponsorCollaboratorsModule?.leadSponsor?.name ||
          endpoint === "Verify" ||
          estimatedReadout === "Verify" ||
          phase === "Verify",
        sourceRefs: ["clinicaltrials_live"],
      };
    });
  } catch {
    return [];
  }
}

export async function buildMedicalBriefing(query: string, sourceMode: SourceMode): Promise<BriefingJson | { status: "ambiguous" | "unsupported"; message: string; options: string[] }> {
  const resolved = resolveConditionQuery(query);

  if (resolved.status !== "resolved") {
    return {
      status: resolved.status,
      message: resolved.message,
      options: resolved.options,
    };
  }

  const { seed, citations } = retrieveSeedEvidence(resolved.conditionKey, sourceMode);
  const liveTrials = sourceMode === "docs" ? [] : await searchClinicalTrials(seed.trialQuery);
  const verifyFlags: VerifyFlag[] = [];
  const pipeline = liveTrials.slice(0, 6);

  if (pipeline.length === 0) {
    verifyFlags.push({
      path: "emergingTreatments.pipeline",
      severity: "medium",
      reason:
        "No live ClinicalTrials.gov entries were returned during this request; pipeline section needs API retry or RAG fallback review.",
      sourceRefs: ["clinicaltrials_live"],
    });
  }

  for (const [index, trial] of pipeline.entries()) {
    if (trial.verify) {
      verifyFlags.push({
        path: `emergingTreatments.pipeline.${index}`,
        severity: "low",
        reason: "One or more structured ClinicalTrials.gov fields were missing and should be manually verified.",
        sourceRefs: trial.sourceRefs,
      });
    }
  }

  const docsAvailable = citations.some((citation) => citation.sourceType === "sample_pdf");
  if (!docsAvailable && sourceMode !== "api") {
    verifyFlags.push({
      path: "citations",
      severity: "medium",
      reason: "No seeded PDF/RAG citation was available for this condition.",
      sourceRefs: [],
    });
  }

  const briefing: BriefingJson = {
    conditionSummary: {
      canonicalName: seed.canonicalName,
      aliases: seed.aliases,
      icdCodes: seed.icdCodes,
      tags: seed.tags,
      prevalence: seed.prevalence,
      diseaseBurden: seed.diseaseBurden,
      clinicalSubclassification: seed.clinicalSubclassification,
      sourceRefs: citations
        .filter((citation) => citation.sourceType === "sample_pdf" || citation.sourceType === "guideline_reference")
        .map((citation) => citation.id),
    },
    standardOfCare: {
      guidelineBody: seed.guidelineBody,
      guidelineYear: seed.guidelineYear,
      guidelineUrl: seed.guidelineUrl,
      recentlyUpdated: seed.recentlyUpdated,
      contested: seed.contested,
      notes: seed.socNotes,
      treatmentLines: seed.treatmentLines,
      sourceRefs: seed.treatmentLines.flatMap((line) => line.sourceRefs),
    },
    emergingTreatments: {
      pipeline,
      sourceRefs: pipeline.length > 0 ? ["clinicaltrials_live"] : [],
    },
    keyPlayers: {
      players: seed.keyPlayers,
      sourceRefs: seed.keyPlayers.flatMap((player) => player.sourceRefs),
    },
    citations,
    confidence: {
      overall: pipeline.length > 0 ? 0.74 : 0.62,
      bySection: {
        conditionSummary: docsAvailable ? 0.78 : 0.62,
        standardOfCare: 0.7,
        emergingTreatments: pipeline.length > 0 ? 0.82 : 0.45,
        keyPlayers: 0.64,
      },
      rationale:
        "MVP confidence reflects curated seed documents/guideline metadata plus structured ClinicalTrials.gov fields. Valyu, openFDA, UMLS, and full PDF chunk retrieval are planned extension tools.",
    },
    verifyFlags,
    audit: {
      query,
      normalizedCondition: seed.canonicalName,
      sourceMode,
      generatedAt: new Date().toISOString(),
      modelVersion: "medical-briefing-mvp-seeded-tools-v1",
      toolsUsed: [
        "resolveConditionQuery",
        "retrieveMedicalEvidence",
        ...(sourceMode === "docs" ? [] : ["searchClinicalTrials"]),
        "createMedicalBriefing",
      ],
      retrievalNotes:
        sourceMode === "hybrid"
          ? "Used seeded PDF/RAG-style citations and live ClinicalTrials.gov API v2 when available."
          : sourceMode === "docs"
            ? "Used seeded PDF/RAG-style citations only."
            : "Used live/public API-style retrieval only where currently implemented.",
      limitations: [
        "This MVP is for internal strategy intelligence, not clinical decision support.",
        "PDFs are seeded as metadata/snippets in this first pass; full vector chunk indexing is the next RAG step.",
        "Guideline and player data are curated seed entries and should be upgraded to live retrieval or indexed document grounding.",
      ],
    },
  };

  return briefing;
}
