---
name: frontend-ux
description: Demonstrate a frontend UX skill that the AI can call through a typed tool.
when_to_load: User asks to test frontend behavior, change the visible UI mode, or demonstrate AI-driven UI.
allowed_tools: [setFrontendMode]
---

# Frontend UX

Use this skill when the user wants the assistant to drive a visible frontend behavior.

The frontend does not let the model directly mutate the browser. The model calls a server-side tool, and the client applies a deterministic effect from the completed tool output.

## Available modes

- `default`: neutral setup console.
- `focus`: emphasizes build and implementation flow.
- `review`: emphasizes verification and deployment readiness.

## Canonical flow

1. If the user asks to test the frontend skill, choose `review` unless they named a mode.
2. Call `setFrontendMode({ mode, note })`.
3. Explain in one short sentence what changed.

## Tool call examples

For "test the frontend skill":

```json
{ "mode": "review", "note": "Frontend UX skill test: review mode is active." }
```

For "put the UI in focus mode":

```json
{ "mode": "focus", "note": "Focus mode is active for implementation work." }
```

Do not claim the frontend changed unless the tool returns `ok: true`.

