# Skill Index

When a skill applies, call `loadSkill({ name })` to read its full body.

| Skill | When to load | Tools it uses |
| --- | --- | --- |
| condition-briefing | User asks to generate, inspect, or export a medical condition briefing. | resolveConditionQuery, createMedicalBriefing |
| source-retrieval | User asks how RAG, sample PDFs, Valyu, ClinicalTrials.gov, openFDA, UMLS, or source grounding works. | retrieveMedicalEvidence, searchClinicalTrials |
| vercel-deploy | User asks how to deploy, configure environment variables, or test after deployment. | createMedicalBriefing |
| frontend-ux | User asks to test frontend behavior, change the visible UI mode, or demonstrate AI-driven UI. | setFrontendMode |
| parallel-agents | User asks to run multiple agents, two agents at once, parallel workers, or Planner plus Frontend UX review. | runParallelAgents |

Routing rule: load at most one skill per turn. If two apply, choose the one closest to the user's immediate request.
