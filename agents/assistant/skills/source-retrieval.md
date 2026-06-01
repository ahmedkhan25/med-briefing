---
name: source-retrieval
description: Explain and inspect the RAG/API evidence layer for medical briefings.
when_to_load: User asks how RAG, sample PDFs, Valyu, ClinicalTrials.gov, openFDA, UMLS, or source grounding works.
allowed_tools: [retrieveMedicalEvidence, searchClinicalTrials]
---

# Source Retrieval

The medical briefing system grounds section agents through typed retrieval tools.
Agents do not access PDF stores, vector indexes, Valyu, ClinicalTrials.gov, openFDA,
or terminology APIs directly.

## Current MVP sources

- Seeded PDF metadata and snippets for five authoritative condition documents.
- Live ClinicalTrials.gov API v2 lookup for emerging treatments when `sourceMode`
  is `"api"` or `"hybrid"`.
- Curated guideline references for standard-of-care scaffolding.

## Planned retrieval extensions

- Full PDF chunking and vector search over the seeded document collection.
- Valyu search/contents API for unified web, PubMed, clinical trials, labels,
  WHO ICD, SEC filings, and proprietary healthcare datasets.
- openFDA and DailyMed for approved treatment and label grounding.
- UMLS or RxNorm for abbreviation, synonym, and code normalization.

## Retrieval discipline

- Return source packs with citation IDs, snippets, URLs, dates, and reliability.
- Let section agents cite source IDs rather than raw prose.
- Use verify flags when a source field is absent or weakly grounded.
