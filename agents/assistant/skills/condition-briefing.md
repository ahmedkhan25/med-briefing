---
name: condition-briefing
description: Generate a grounded Medical Condition Intelligence Briefing.
when_to_load: User asks to generate, inspect, or export a medical condition briefing.
allowed_tools: [resolveConditionQuery, createMedicalBriefing]
---

# Condition Briefing

Use this skill when the user asks for a medical condition briefing, strategy brief,
pipeline scan, standard-of-care summary, or condition intelligence output.

## Required behavior

1. Call `createMedicalBriefing` with the user's condition query.
2. Use `sourceMode: "hybrid"` unless the user explicitly asks for docs-only or API-only.
3. If the tool returns `ok: false` with `status: "ambiguous"`, ask the user to choose one
   option. Do not continue generation.
4. If the tool returns `ok: false` with `status: "unsupported"`, explain which seeded
   conditions are currently supported.
5. If the tool returns a briefing, summarize what was generated and let the UI render
   the structured tool output.
6. Do not restate detailed medical claims from the briefing in prose. The rendered
   tool output is the source of truth. Keep the assistant text to one or two short
   sentences naming the condition, source mode, citation count, and verify flag count.

## Guardrails

- Do not provide dosing or prescribing recommendations.
- Do not invent missing NCT IDs, phases, sponsors, readout dates, guideline years, or citations.
- Treat `verifyFlags` as first-class output, not as a failure.
- Keep the positioning as internal strategy intelligence, not clinical decision support.
- Do not compress, paraphrase, or "improve" the JSON content in free text after the
  tool call; that risks drifting from the validated schema.

## Output contract

The tool output already conforms to `BriefingJsonSchema`:

- `conditionSummary`
- `standardOfCare`
- `emergingTreatments`
- `keyPlayers`
- `citations`
- `confidence`
- `verifyFlags`
- `audit`
