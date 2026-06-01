# Medical Briefing Agent

Next.js + Vercel AI SDK prototype for generating internal medical condition
intelligence briefings from typed agent tools.

## What Is Included

- One user-facing orchestrator at `/api/assistant/chat`.
- Markdown skills for condition briefing and source retrieval.
- Strict `BriefingJsonSchema` covering:
  - `conditionSummary`
  - `standardOfCare`
  - `emergingTreatments`
  - `keyPlayers`
  - `citations`
  - `confidence`
  - `verifyFlags`
  - `audit`
- Seeded authoritative PDF references for:
  - Type 2 diabetes
  - Heart failure
  - NSCLC
  - Alzheimer's disease
  - COPD
- Live ClinicalTrials.gov API v2 lookup for active pipeline entries.
- JSON export and print/PDF export from the briefing workspace.

## Local Setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

Set at least one provider key:

```bash
OPENAI_API_KEY=...
ANTHROPIC_API_KEY=...
INCEPTION_API_KEY=...
```

Open [http://localhost:3000](http://localhost:3000).

## Useful Test Inputs

```text
NSCLC
T2D
HFrEF
Alzheimer's disease
COPD
diabetes
```

`diabetes` should return an ambiguity prompt rather than generating a briefing.

## Architecture Notes

Agents access RAG/API data only through typed tools:

- `resolveConditionQuery`
- `retrieveMedicalEvidence`
- `searchClinicalTrials`
- `createMedicalBriefing`
- `submitBriefingFeedback`

The current MVP uses seeded document metadata/snippets as the document-grounded
layer and ClinicalTrials.gov as the live structured API. The next retrieval layer
is full PDF chunk indexing plus Valyu, openFDA/DailyMed, and UMLS/RxNorm tools.

## Verify

```bash
npm run typecheck
npm run build
```
